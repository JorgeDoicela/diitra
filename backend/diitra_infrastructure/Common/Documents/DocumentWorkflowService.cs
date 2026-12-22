using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;

namespace Diitra.Infrastructure.Common.Documents
{
    public sealed class DocumentWorkflowService : IDocumentWorkflowService
    {
        private readonly DiitraContext _context;

        private static readonly JsonSerializerOptions JsonOpts = new()
        {
            PropertyNameCaseInsensitive = true
        };

        public DocumentWorkflowService(DiitraContext context)
        {
            _context = context;
        }

        public async Task<DocumentCapabilitiesDto?> GetCapabilitiesAsync(
            string instanceUuid,
            int? idUsuario,
            IReadOnlyCollection<string> roles,
            CancellationToken ct = default)
        {
            var instance = await _context.DocumentInstances
                .AsNoTracking()
                .FirstOrDefaultAsync(i => i.Uuid == instanceUuid, ct);

            if (instance == null) return null;

            var template = await _context.DocumentTemplates
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Code == instance.TemplateCode && t.IsActive, ct);

            var workflow = ParseWorkflowConfig(template?.WorkflowConfigJson);
            var sigPolicy = ParseSignaturePolicy(template?.SignaturePolicyJson);

            var validSignatures = await _context.InvDocumentoFirmas
                .AsNoTracking()
                .Where(f => (f.DocumentoUuid == instance.Uuid ||
                             (instance.TemplateCode == "PROTOCOLO_INVESTIGACION" && f.DocumentoUuid == instance.EntityUuid))
                            && f.EsValida)
                .ToListAsync(ct);

            var pendingObs = await _context.DocumentoObservaciones
                .AsNoTracking()
                .CountAsync(o => o.InstanceUuid == instance.Uuid && o.Estado == "Pendiente", ct);

            int firmasCompletadas = validSignatures.Count;
            int firmasRequeridas = sigPolicy?.RequiredSlots.Count > 0
                ? sigPolicy.RequiredSlots.Count
                : (template?.RequiresElectronicSignature == true ? 1 : 0);

            var currentState = string.IsNullOrWhiteSpace(instance.WorkflowState) ? "Borrador" : instance.WorkflowState;
            var availableTransitions = workflow.Transitions
                .Where(t => string.Equals(t.From, currentState, StringComparison.OrdinalIgnoreCase) &&
                            RoleMatches(t.AllowedRoles, roles))
                .Select(t => new WorkflowTransitionOptionDto(
                    Action: string.IsNullOrWhiteSpace(t.Action) ? t.To.ToUpperInvariant() : t.Action,
                    Label: string.IsNullOrWhiteSpace(t.Label) ? $"Pasar a {t.To}" : t.Label,
                    TargetState: t.To,
                    RequiresMotivo: t.RequiresMotivo))
                .ToList();

            bool isImmutable = instance.State is DocumentState.Signed or DocumentState.Archived or DocumentState.Annulled;
            bool canEdit = !isImmutable &&
                           (string.Equals(currentState, "Borrador", StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(currentState, "Observado", StringComparison.OrdinalIgnoreCase));

            bool canSign = !isImmutable && (template?.RequiresElectronicSignature ?? true);
            string suggestedSignerRole = ResolveSuggestedSignerRole(sigPolicy, validSignatures, roles, instance.TemplateCode);

            return new DocumentCapabilitiesDto(
                InstanceUuid: instance.Uuid,
                TemplateCode: instance.TemplateCode,
                WorkflowState: currentState,
                DocumentState: (int)instance.State,
                CanEdit: canEdit,
                CanSign: canSign,
                SuggestedSignerRole: suggestedSignerRole,
                FirmasCompletadas: firmasCompletadas,
                FirmasRequeridas: firmasRequeridas,
                PendingObservationsCount: pendingObs,
                AvailableTransitions: availableTransitions);
        }

        public async Task<TransitionWorkflowResult> TransitionStateAsync(
            string instanceUuid,
            TransitionWorkflowRequest request,
            int? idUsuario,
            IReadOnlyCollection<string> roles,
            CancellationToken ct = default)
        {
            if (string.IsNullOrWhiteSpace(request.TargetState))
                return new TransitionWorkflowResult(false, "El estado destino es obligatorio.");

            var instance = await _context.DocumentInstances
                .FirstOrDefaultAsync(i => i.Uuid == instanceUuid, ct);

            if (instance == null)
                return new TransitionWorkflowResult(false, $"Instancia '{instanceUuid}' no encontrada.");

            if (instance.State is DocumentState.Archived or DocumentState.Annulled)
                return new TransitionWorkflowResult(false, "No se puede transicionar un documento archivado o anulado.");

            var template = await _context.DocumentTemplates
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Code == instance.TemplateCode && t.IsActive, ct);

            var workflow = ParseWorkflowConfig(template?.WorkflowConfigJson);
            var currentState = string.IsNullOrWhiteSpace(instance.WorkflowState) ? "Borrador" : instance.WorkflowState;

            var rule = workflow.Transitions.FirstOrDefault(t =>
                string.Equals(t.From, currentState, StringComparison.OrdinalIgnoreCase) &&
                string.Equals(t.To, request.TargetState, StringComparison.OrdinalIgnoreCase));

            if (rule == null)
                return new TransitionWorkflowResult(false, $"Transición no permitida de '{currentState}' a '{request.TargetState}'.");

            if (!RoleMatches(rule.AllowedRoles, roles))
                return new TransitionWorkflowResult(false, "Tu rol actual no tiene permisos para ejecutar esta transición.");

            if (rule.RequiresMotivo && string.IsNullOrWhiteSpace(request.Motivo))
                return new TransitionWorkflowResult(false, "Esta transición requiere un motivo u observación.");

            DocumentState? mappedState = rule.MappedDocumentState.HasValue
                ? (DocumentState)rule.MappedDocumentState.Value
                : InferDocumentState(rule.To, rule.MarksApproved);

            instance.TransitionWorkflowState(rule.To, mappedState, rule.MarksApproved);

            var primaryRole = roles.FirstOrDefault() ?? "Usuario";
            _context.DocumentoTrazabilidades.Add(DocDocumentoTrazabilidad.Create(
                instanceUuid: instance.Uuid,
                estadoAnterior: currentState,
                estadoNuevo: rule.To,
                etapaWorkflow: request.EtapaWorkflow ?? rule.Action,
                motivo: request.Motivo,
                idUsuario: idUsuario,
                rolUsuario: primaryRole,
                hashIntegridadSha256: instance.FileHash));

            await _context.SaveChangesAsync(ct);

            return new TransitionWorkflowResult(true, null, currentState, rule.To);
        }

        public async Task<IReadOnlyList<DocumentObservacionDto>> GetObservacionesAsync(
            string instanceUuid,
            CancellationToken ct = default)
        {
            return await _context.DocumentoObservaciones
                .AsNoTracking()
                .Where(o => o.InstanceUuid == instanceUuid)
                .OrderByDescending(o => o.FechaCreacion)
                .Select(o => new DocumentObservacionDto(
                    o.IdObservacion,
                    o.Uuid,
                    o.InstanceUuid,
                    o.Seccion,
                    o.Descripcion,
                    o.Estado,
                    o.IdUsuarioAutor,
                    o.RolAutor,
                    o.RespuestaDocente,
                    o.FechaCreacion,
                    o.FechaSubsanacion))
                .ToListAsync(ct);
        }

        public async Task<DocumentObservacionDto?> AddObservacionAsync(
            string instanceUuid,
            CreateObservacionRequest request,
            int? idUsuario,
            IReadOnlyCollection<string> roles,
            CancellationToken ct = default)
        {
            bool exists = await _context.DocumentInstances
                .AsNoTracking()
                .AnyAsync(i => i.Uuid == instanceUuid, ct);

            if (!exists || string.IsNullOrWhiteSpace(request.Descripcion))
                return null;

            var rolAutor = !string.IsNullOrWhiteSpace(request.RolAutor)
                ? request.RolAutor.Trim()
                : (roles.FirstOrDefault() ?? "Revisor");

            var obs = DocDocumentoObservacion.Create(
                instanceUuid,
                request.Seccion,
                request.Descripcion,
                idUsuario,
                rolAutor);

            _context.DocumentoObservaciones.Add(obs);
            await _context.SaveChangesAsync(ct);

            return new DocumentObservacionDto(
                obs.IdObservacion,
                obs.Uuid,
                obs.InstanceUuid,
                obs.Seccion,
                obs.Descripcion,
                obs.Estado,
                obs.IdUsuarioAutor,
                obs.RolAutor,
                obs.RespuestaDocente,
                obs.FechaCreacion,
                obs.FechaSubsanacion);
        }

        public async Task<bool> SubsanarObservacionAsync(
            string instanceUuid,
            string observacionUuid,
            SubsanarObservacionRequest request,
            CancellationToken ct = default)
        {
            var obs = await _context.DocumentoObservaciones
                .FirstOrDefaultAsync(o => o.InstanceUuid == instanceUuid && o.Uuid == observacionUuid, ct);

            if (obs == null) return false;

            obs.Subsanar(request.RespuestaDocente);
            await _context.SaveChangesAsync(ct);
            return true;
        }

        public async Task<bool> AprobarObservacionAsync(
            string instanceUuid,
            string observacionUuid,
            CancellationToken ct = default)
        {
            var obs = await _context.DocumentoObservaciones
                .FirstOrDefaultAsync(o => o.InstanceUuid == instanceUuid && o.Uuid == observacionUuid, ct);

            if (obs == null) return false;

            obs.Aprobar();
            await _context.SaveChangesAsync(ct);
            return true;
        }

        public async Task<IReadOnlyList<DocumentTrazabilidadDto>> GetTrazabilidadAsync(
            string instanceUuid,
            CancellationToken ct = default)
        {
            return await _context.DocumentoTrazabilidades
                .AsNoTracking()
                .Where(t => t.InstanceUuid == instanceUuid)
                .OrderByDescending(t => t.FechaTransicion)
                .Select(t => new DocumentTrazabilidadDto(
                    t.IdTrazabilidad,
                    t.InstanceUuid,
                    t.EstadoAnterior,
                    t.EstadoNuevo,
                    t.EtapaWorkflow,
                    t.Motivo,
                    t.IdUsuario,
                    t.RolUsuario,
                    t.HashIntegridadSha256,
                    t.FechaTransicion))
                .ToListAsync(ct);
        }

        private static WorkflowConfigModel ParseWorkflowConfig(string? json)
        {
            if (!string.IsNullOrWhiteSpace(json))
            {
                try
                {
                    var parsed = JsonSerializer.Deserialize<WorkflowConfigModel>(json, JsonOpts);
                    if (parsed != null && parsed.Transitions.Count > 0)
                        return parsed;
                }
                catch { }
            }

            // Flujo universal por defecto para cualquier plantilla sin workflow_config_json explícito
            return new WorkflowConfigModel
            {
                InitialState = "Borrador",
                Stages = new List<string> { "Borrador", "EnRevision", "Observado", "Aprobado" },
                Transitions = new List<WorkflowTransitionRule>
                {
                    new() { From = "Borrador", To = "EnRevision", Action = "ENVIAR_REVISION", Label = "Enviar a Revisión", MappedDocumentState = (int)DocumentState.Review },
                    new() { From = "Observado", To = "EnRevision", Action = "REENVIAR_REVISION", Label = "Reenviar Subsanado", MappedDocumentState = (int)DocumentState.Review },
                    new() { From = "EnRevision", To = "Observado", Action = "OBSERVAR", Label = "Devolver con Observaciones", RequiresMotivo = true, MappedDocumentState = (int)DocumentState.Draft },
                    new() { From = "EnRevision", To = "Aprobado", Action = "APROBAR", Label = "Aprobar Documento", MarksApproved = true, MappedDocumentState = (int)DocumentState.Signed }
                }
            };
        }

        private static SignaturePolicyModel? ParseSignaturePolicy(string? json)
        {
            if (string.IsNullOrWhiteSpace(json)) return null;
            try
            {
                return JsonSerializer.Deserialize<SignaturePolicyModel>(json, JsonOpts);
            }
            catch
            {
                return null;
            }
        }

        private static bool RoleMatches(List<string> allowedRoles, IReadOnlyCollection<string> userRoles)
        {
            if (allowedRoles == null || allowedRoles.Count == 0) return true;
            if (userRoles.Any(r => r.Contains("ADMIN", StringComparison.OrdinalIgnoreCase))) return true;
            return allowedRoles.Any(allowed =>
                userRoles.Any(u => string.Equals(u, allowed, StringComparison.OrdinalIgnoreCase)));
        }

        private static DocumentState? InferDocumentState(string targetState, bool marksApproved)
        {
            if (marksApproved || string.Equals(targetState, "Aprobado", StringComparison.OrdinalIgnoreCase))
                return DocumentState.Signed;
            if (string.Equals(targetState, "EnRevision", StringComparison.OrdinalIgnoreCase))
                return DocumentState.Review;
            if (string.Equals(targetState, "Borrador", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(targetState, "Observado", StringComparison.OrdinalIgnoreCase))
                return DocumentState.Draft;
            return null;
        }

        private static string ResolveSuggestedSignerRole(
            SignaturePolicyModel? policy,
            List<InvDocumentoFirma> existingSignatures,
            IReadOnlyCollection<string> userRoles,
            string templateCode)
        {
            if (policy?.RequiredSlots.Count > 0)
            {
                var signedRoles = new HashSet<string>(
                    existingSignatures.Select(s => s.FirmanteRol ?? string.Empty),
                    StringComparer.OrdinalIgnoreCase);

                var matchingUnsigned = policy.RequiredSlots
                    .OrderBy(s => s.Order)
                    .FirstOrDefault(slot =>
                        !signedRoles.Contains(slot.Label) &&
                        !signedRoles.Contains(slot.RoleCode) &&
                        RoleMatches(slot.AllowedAppRoles, userRoles));

                if (matchingUnsigned != null)
                    return string.IsNullOrWhiteSpace(matchingUnsigned.Label) ? matchingUnsigned.RoleCode : matchingUnsigned.Label;

                var firstSlot = policy.RequiredSlots.OrderBy(s => s.Order).First();
                return string.IsNullOrWhiteSpace(firstSlot.Label) ? firstSlot.RoleCode : firstSlot.Label;
            }

            // Fallback compatible para plantillas sin signature_policy_json
            if (templateCode is "OFICIO_APROBACION" or "EVALUACION_PLAN_APRENDIZAJE" or "RESOLUCION_DICTAMEN")
                return "Coordinación de Investigación";

            return "Director de Proyecto";
        }
    }
}
