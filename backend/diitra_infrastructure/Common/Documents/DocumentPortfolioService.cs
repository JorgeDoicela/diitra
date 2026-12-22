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
    public sealed class DocumentPortfolioService : IDocumentPortfolioService
    {
        private readonly DiitraContext _context;
        private readonly IDocumentInstanceService _instanceService;

        private static readonly JsonSerializerOptions JsonOpts = new()
        {
            PropertyNameCaseInsensitive = true
        };

        public DocumentPortfolioService(
            DiitraContext context,
            IDocumentInstanceService instanceService)
        {
            _context = context;
            _instanceService = instanceService;
        }

        public async Task<EntityPortfolioDto> GetPortfolioAsync(
            string entityUuid,
            string? scopeType = null,
            string entityType = "Proyecto",
            CancellationToken ct = default)
        {
            var normalizedScope = string.IsNullOrWhiteSpace(scopeType) ? "PROYECTO" : scopeType.Trim().ToUpperInvariant();

            var templatesQuery = _context.DocumentTemplates
                .AsNoTracking()
                .Where(t => t.IsActive);

            if (!string.IsNullOrWhiteSpace(scopeType))
            {
                templatesQuery = normalizedScope == "PROYECTO"
                    ? templatesQuery.Where(t => t.ScopeType == "PROYECTO" || t.ScopeType == "ASIGNATURA")
                    : templatesQuery.Where(t => t.ScopeType == normalizedScope);
            }

            var templates = await templatesQuery
                .OrderBy(t => t.Category)
                .ThenBy(t => t.Name)
                .ToListAsync(ct);

            var templateMap = templates.ToDictionary(t => t.Code, StringComparer.OrdinalIgnoreCase);

            var instances = await _context.DocumentInstances
                .AsNoTracking()
                .Where(i => i.EntityUuid == entityUuid)
                .OrderBy(i => i.TemplateCode)
                .ThenBy(i => i.SequenceNumber)
                .ThenByDescending(i => i.UpdatedAt)
                .ToListAsync(ct);

            var instanceUuids = instances.Select(i => i.Uuid).ToList();
            var docUuidsForSignatures = new HashSet<string>(instanceUuids, StringComparer.OrdinalIgnoreCase) { entityUuid };

            var validSignatures = instanceUuids.Count > 0
                ? await _context.InvDocumentoFirmas
                    .AsNoTracking()
                    .Where(f => docUuidsForSignatures.Contains(f.DocumentoUuid) && f.EsValida)
                    .Select(f => f.DocumentoUuid)
                    .ToListAsync(ct)
                : new List<string>();

            var sigCountByDoc = validSignatures
                .GroupBy(u => u, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.Count(), StringComparer.OrdinalIgnoreCase);

            var relations = instanceUuids.Count > 0
                ? await _context.DocumentoRelaciones
                    .AsNoTracking()
                    .Where(r => instanceUuids.Contains(r.TargetInstanceUuid) && r.RelationType == "DERIVED_FROM")
                    .ToListAsync(ct)
                : new List<DocDocumentoRelacion>();

            var relationByTarget = relations
                .GroupBy(r => r.TargetInstanceUuid, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.OrderByDescending(r => r.SyncedAt).First(), StringComparer.OrdinalIgnoreCase);

            var instanceByUuid = instances.ToDictionary(i => i.Uuid, StringComparer.OrdinalIgnoreCase);

            var catalog = templates.Select(t =>
            {
                var inheritance = ParseInheritance(t.InheritanceConfigJson);
                return new TemplateCatalogItemDto(
                    Code: t.Code,
                    Name: t.Name,
                    Description: t.Description,
                    ScopeType: t.ScopeType,
                    Cardinality: t.Cardinality,
                    Version: t.Version,
                    RequiresSignature: t.RequiresElectronicSignature,
                    HasInheritance: inheritance != null && !string.IsNullOrWhiteSpace(inheritance.SourceTemplateCode),
                    SourceTemplateCode: inheritance?.SourceTemplateCode);
            }).ToList();

            var summaries = instances.Select(inst =>
            {
                templateMap.TryGetValue(inst.TemplateCode, out var tpl);
                int firmasCompletadas = sigCountByDoc.TryGetValue(inst.Uuid, out var c1) ? c1 : 0;
                if (firmasCompletadas == 0 && inst.TemplateCode == "PROTOCOLO_INVESTIGACION")
                {
                    firmasCompletadas = sigCountByDoc.TryGetValue(inst.EntityUuid, out var c2) ? c2 : 0;
                }

                int firmasRequeridas = ResolveRequiredSignatures(tpl);

                bool hasParentUpdate = false;
                string? parentTemplateCode = null;
                string? parentInstanceUuid = null;

                if (relationByTarget.TryGetValue(inst.Uuid, out var rel))
                {
                    parentInstanceUuid = rel.SourceInstanceUuid;
                    if (instanceByUuid.TryGetValue(rel.SourceInstanceUuid, out var parentInst))
                    {
                        parentTemplateCode = parentInst.TemplateCode;
                        hasParentUpdate = parentInst.ContentVersion > rel.SourceContentVersion;
                    }
                }

                return new PortfolioDocumentSummaryDto(
                    Uuid: inst.Uuid,
                    TemplateCode: inst.TemplateCode,
                    TemplateName: tpl?.Name ?? inst.TemplateCode,
                    ScopeType: inst.ScopeType,
                    Cardinality: tpl?.Cardinality ?? "SINGLE",
                    SequenceNumber: inst.SequenceNumber,
                    Title: inst.Title,
                    WorkflowState: inst.WorkflowState,
                    State: (int)inst.State,
                    ContentVersion: inst.ContentVersion,
                    FirmasCompletadas: firmasCompletadas,
                    FirmasRequeridas: firmasRequeridas,
                    HasParentUpdate: hasParentUpdate,
                    ParentTemplateCode: parentTemplateCode,
                    ParentInstanceUuid: parentInstanceUuid,
                    UpdatedAt: inst.UpdatedAt,
                    ApprovedAt: inst.ApprovedAt);
            }).ToList();

            return new EntityPortfolioDto(
                EntityUuid: entityUuid,
                EntityType: entityType,
                ScopeType: normalizedScope,
                PlantillasDisponibles: catalog,
                Documentos: summaries);
        }

        public async Task<CreatePortfolioInstanceResult> CreateInstanceAsync(
            CreatePortfolioInstanceRequest request,
            string createdBy,
            CancellationToken ct = default)
        {
            if (string.IsNullOrWhiteSpace(request.TemplateCode) || string.IsNullOrWhiteSpace(request.EntityUuid))
                return new CreatePortfolioInstanceResult(false, "TemplateCode y EntityUuid son obligatorios.");

            var template = await _context.DocumentTemplates
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Code == request.TemplateCode && t.IsActive, ct);

            if (template == null)
                return new CreatePortfolioInstanceResult(false, $"La plantilla '{request.TemplateCode}' no existe o está inactiva.");

            if (!string.Equals(template.Cardinality, "MULTIPLE", StringComparison.OrdinalIgnoreCase))
            {
                bool alreadyExists = await _context.DocumentInstances
                    .AsNoTracking()
                    .AnyAsync(i => i.EntityUuid == request.EntityUuid && i.TemplateCode == request.TemplateCode, ct);

                if (alreadyExists)
                    return new CreatePortfolioInstanceResult(false, $"Ya existe una instancia activa de '{template.Name}' (cardinalidad SINGLE).");
            }

            var created = await _instanceService.CreateAsync(
                request.TemplateCode,
                request.EntityUuid,
                createdBy,
                request.Title ?? template.Name,
                request.EntityType ?? "Proyecto",
                ct);

            var rel = await _context.DocumentoRelaciones
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.TargetInstanceUuid == created.Uuid && r.RelationType == "DERIVED_FROM", ct);

            var summary = new PortfolioDocumentSummaryDto(
                Uuid: created.Uuid,
                TemplateCode: created.TemplateCode,
                TemplateName: template.Name,
                ScopeType: created.ScopeType,
                Cardinality: template.Cardinality,
                SequenceNumber: created.SequenceNumber,
                Title: created.Title,
                WorkflowState: created.WorkflowState,
                State: (int)created.State,
                ContentVersion: created.ContentVersion,
                FirmasCompletadas: 0,
                FirmasRequeridas: ResolveRequiredSignatures(template),
                HasParentUpdate: false,
                ParentTemplateCode: ParseInheritance(template.InheritanceConfigJson)?.SourceTemplateCode,
                ParentInstanceUuid: rel?.SourceInstanceUuid,
                UpdatedAt: created.UpdatedAt,
                ApprovedAt: created.ApprovedAt);

            return new CreatePortfolioInstanceResult(
                Success: true,
                Document: summary,
                InheritedFromParent: rel != null,
                ParentInstanceUuid: rel?.SourceInstanceUuid);
        }

        private static InheritanceConfigModel? ParseInheritance(string? json)
        {
            if (string.IsNullOrWhiteSpace(json)) return null;
            try
            {
                return JsonSerializer.Deserialize<InheritanceConfigModel>(json, JsonOpts);
            }
            catch
            {
                return null;
            }
        }

        private static int ResolveRequiredSignatures(DocumentTemplate? template)
        {
            if (template == null) return 0;
            if (!string.IsNullOrWhiteSpace(template.SignaturePolicyJson))
            {
                try
                {
                    var policy = JsonSerializer.Deserialize<SignaturePolicyModel>(template.SignaturePolicyJson, JsonOpts);
                    if (policy?.RequiredSlots.Count > 0)
                        return policy.RequiredSlots.Count;
                }
                catch { }
            }
            return template.RequiresElectronicSignature ? 1 : 0;
        }
    }
}
