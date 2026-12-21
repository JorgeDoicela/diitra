using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using diitra_infrastructure.data.models;
using Diitra.Domain.Common.Documents;
using Diitra.Application.Research;
using Diitra.Application.Common.Certificates;
using diitra_application.Security;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_application.Research;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.Research;
using Microsoft.Extensions.DependencyInjection;

namespace Diitra.Infrastructure.Research
{
    public class WorkflowEngineService : IWorkflowEngineService
    {
        private readonly DiitraContext _context;
        private readonly IAuditService _auditService;
        private readonly INotificationService _notificationService;
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly IAcademicPeriodService _academicPeriodService;
        private readonly ISigafiAcademicService _sigafiAcademicService;
        private readonly IInstitutionalCodeService _institutionalCodeService;

        public WorkflowEngineService(
            DiitraContext context,
            IAuditService auditService,
            INotificationService notificationService,
            IServiceScopeFactory scopeFactory,
            IAcademicPeriodService? academicPeriodService = null,
            ISigafiAcademicService? sigafiAcademicService = null,
            IInstitutionalCodeService? institutionalCodeService = null)
        {
            _context = context;
            _auditService = auditService;
            _notificationService = notificationService;
            _scopeFactory = scopeFactory;
            _academicPeriodService = academicPeriodService ?? new AcademicPeriodService(context);
            _sigafiAcademicService = sigafiAcademicService ?? new SigafiAcademicService(context, _academicPeriodService);
            _institutionalCodeService = institutionalCodeService ?? new InstitutionalCodeService(context, _academicPeriodService);
        }

        public async Task<bool> TransicionarEstadoAsync(string proyectoUuid, string nuevoEstado, int idUsuario, string observacion, DateOnly? fechaLimite = null)
        {
            var proyecto = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == proyectoUuid);
            if (proyecto == null) return false;

            string estadoAnterior = proyecto.Estado;

            bool isReversion = !string.IsNullOrEmpty(observacion) && 
                (observacion.StartsWith("Reversión", StringComparison.OrdinalIgnoreCase) || 
                 observacion.StartsWith("Reversion", StringComparison.OrdinalIgnoreCase) || 
                 observacion.StartsWith("Deshacer", StringComparison.OrdinalIgnoreCase));

            // 0. Validación de Casos Extremos de Reversión (Undo Timeout & Concurrencia de Datos)
            if (isReversion)
            {
                var ultimaTransicionReciente = await _context.InvTrazabilidadProyectos
                    .Where(t => t.IdProyecto == proyecto.IdProyecto)
                    .OrderByDescending(t => t.FechaTransicion)
                    .FirstOrDefaultAsync();

                if (ultimaTransicionReciente != null)
                {
                    var fechaTrans = ultimaTransicionReciente.FechaTransicion;
                    if (fechaTrans.HasValue)
                    {
                        var diferencia = DateTime.Now - fechaTrans.Value;
                        if (diferencia.TotalSeconds > 25) // Margen de seguridad de 25 segundos para la sincronización de red
                        {
                            throw new InvalidOperationException("El tiempo límite para deshacer la última acción ha expirado.");
                        }
                    }
                }
            }

            var beforeState = new
            {
                Titulo = proyecto.Titulo,
                CodigoInstitucional = proyecto.CodigoInstitucional,
                Estado = proyecto.Estado,
                FechaModificacion = proyecto.FechaModificacion
            };
            string beforeJson = System.Text.Json.JsonSerializer.Serialize(beforeState);

            // 1. Validación Dinámica vía Base de Datos (Configurable)
            bool esValida = false;
            if (isReversion)
            {
                esValida = true;
            }
            else if (estadoAnterior == "Prepropuesta" || nuevoEstado == "Prepropuesta" || nuevoEstado == "Prepropuesta Rechazada" || estadoAnterior == "Prepropuesta Rechazada")
            {
                esValida = (estadoAnterior == "Prepropuesta" && nuevoEstado == "Borrador") ||
                           (estadoAnterior == "Prepropuesta" && nuevoEstado == "Prepropuesta Rechazada") ||
                           (estadoAnterior == "Borrador" && nuevoEstado == "Prepropuesta") ||
                           (estadoAnterior == "Prepropuesta Rechazada" && nuevoEstado == "Prepropuesta");
            }
            else
            {
                esValida = await _context.InvConfigWorkflows
                    .AnyAsync(w => w.Activo && 
                                   w.EstadoOrigen == estadoAnterior && 
                                   w.EstadoDestino == nuevoEstado &&
                                   (w.IdTipoProyecto == null || w.IdTipoProyecto == proyecto.IdTipo));
            }

            if (!esValida)
            {
                throw new InvalidOperationException($"La transición {estadoAnterior} -> {nuevoEstado} no está permitida por la normativa vigente para este tipo de proyecto.");
            }

            if (!isReversion)
            {
                // 1.05 Validaciones de Prepropuesta (Idea de Investigación)
            if (estadoAnterior == "Prepropuesta" && nuevoEstado == "Borrador")
            {
                if (string.IsNullOrWhiteSpace(proyecto.Titulo))
                {
                    throw new InvalidOperationException("No se puede aprobar la prepropuesta porque el título del proyecto está vacío.");
                }

                string desc = "";
                if (!string.IsNullOrEmpty(proyecto.MetadataCacesJson))
                {
                    try
                    {
                        using var doc = System.Text.Json.JsonDocument.Parse(proyecto.MetadataCacesJson);
                        if (doc.RootElement.TryGetProperty("descripcionProyecto", out var el) || doc.RootElement.TryGetProperty("DescripcionProyecto", out el))
                        {
                            desc = el.GetString() ?? "";
                        }
                    }
                    catch { }
                }

                if (string.IsNullOrWhiteSpace(desc))
                {
                    throw new InvalidOperationException("No se puede aprobar la prepropuesta porque la descripción/justificación del proyecto está vacía.");
                }
            }

            if (nuevoEstado == "Prepropuesta Rechazada")
            {
                if (string.IsNullOrWhiteSpace(observacion) || observacion.Trim().Length < 10)
                {
                    throw new InvalidOperationException("Debe ingresar una observación detallada de al menos 10 caracteres para justificar la devolución al docente.");
                }
            }

            // 1.1 Validación de Reglas de Convocatoria (CACES & SENESCYT Compliance)
            if (nuevoEstado == "Enviado" && proyecto.IdConvocatoria.HasValue)
            {
                var convocatoria = await _context.InvConvocatorias
                    .FirstOrDefaultAsync(c => c.IdConvocatoria == proyecto.IdConvocatoria.Value);

                if (convocatoria != null)
                {
                    // A. Validación de Fechas de Cierre
                    var hoy = DateOnly.FromDateTime(DateTime.Today);
                    if (hoy > convocatoria.FechaCierre)
                    {
                        throw new InvalidOperationException($"No es posible enviar la postulación. La convocatoria '{convocatoria.Titulo}' cerró el {convocatoria.FechaCierre:dd/MM/yyyy}.");
                    }
                    if (hoy < convocatoria.FechaApertura)
                    {
                        throw new InvalidOperationException($"No es posible enviar la postulación. La convocatoria '{convocatoria.Titulo}' abre el {convocatoria.FechaApertura:dd/MM/yyyy}.");
                    }

                    // B. Validación de Presupuesto Máximo (Simplificada: Sin tope de convocatoria en BD)

                    // C. Validación de al menos un Investigador
                    var totalInvestigadores = await _context.InvProyectoParticipantes.CountAsync(p => p.IdProyecto == proyecto.IdProyecto && p.Activo != false);
                    if (totalInvestigadores == 0)
                    {
                        throw new InvalidOperationException("No es posible enviar la propuesta. Debe registrar al menos un investigador en el equipo humano.");
                    }
                }
            }

            // 1.1.b Validación de Instrumentos Obligatorios (Protocolo; Plan de Aprendizaje solo aplica a Investigación)
            if (nuevoEstado == "Enviado")
            {
                bool isInnovacion = string.Equals(proyecto.Modalidad, "INNOVACION", StringComparison.OrdinalIgnoreCase);

                var hasSignedProtocol = await _context.DocumentInstances.AnyAsync(d =>
                    d.EntityUuid == proyecto.Uuid &&
                    (d.TemplateCode == "PROTOCOLO_INVESTIGACION" || d.TemplateCode == "PROTOCOLO_INNOVACION") &&
                    (d.State == DocumentState.Signed || !string.IsNullOrEmpty(d.FinalPdfPath)));

                var hasSignedPlan = isInnovacion || await _context.DocumentInstances.AnyAsync(d =>
                    d.EntityUuid == proyecto.Uuid &&
                    d.TemplateCode == "PLAN_APRENDIZAJE" &&
                    (d.State == DocumentState.Signed || !string.IsNullOrEmpty(d.FinalPdfPath)));

                if (!hasSignedProtocol || !hasSignedPlan)
                {
                    var pendientes = new List<string>();
                    if (!hasSignedProtocol) pendientes.Add(isInnovacion ? "Protocolo de Innovación" : "Protocolo de Investigación");
                    if (!hasSignedPlan) pendientes.Add("Plan de Aprendizaje");

                    throw new InvalidOperationException($"No es posible habilitar la revisión del administrador. El director del proyecto debe firmar y enviar: {string.Join(" y ", pendientes)}.");
                }
            }

            // 1.2 Validación de Carga Horaria para Docentes (CACES Compliance)
            if (nuevoEstado == "Enviado")
            {
                var currentPeriod = await _academicPeriodService.GetActivePeriodAsync();

                if (currentPeriod == null)
                {
                    throw new InvalidOperationException("No se ha configurado un período académico activo en el sistema.");
                }

                var researchHoursByCedula = await _sigafiAcademicService.GetTeachersWithResearchHoursAsync(currentPeriod.IdPeriodo);

                // ⚙️ CACES-READY: Estados activos leídos desde BD, no hardcodeados
                var estadosConCargaHoraria = await _context.InvConfigWorkflows
                    .Where(w => w.Activo && w.ContabilizaCargaHoraria)
                    .Select(w => w.EstadoDestino)
                    .Distinct()
                    .ToListAsync();

                if (estadosConCargaHoraria == null || !estadosConCargaHoraria.Any())
                {
                    estadosConCargaHoraria = new List<string> { "Enviado", "En Revisión", "Aprobado", "En Ejecución" };
                }

                var activeProfs = await _context.InvProyectoParticipantes
                    .Include(pp => pp.IdUsuarioNavigation)
                    .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false && pp.TipoParticipante == "Docente")
                    .ToListAsync();
 
                foreach (var prof in activeProfs)
                {
                    var persona = prof.IdUsuarioNavigation;
                    if (persona == null || persona.TablaSigafi == "alumno") continue;
 
                    decimal proposedHours = prof.HorasSemanales ?? 0;
                    
                    // NOTA DE NOMENCLATURA & SISTEMA: Se normaliza con Trim() en memoria antes de la consulta SQL para evitar Table Scan en MariaDB.
                    var sigafiIdNormalizado = (persona.IdSigafi ?? "").Trim();
                    var availableHours = researchHoursByCedula.GetValueOrDefault(sigafiIdNormalizado, 0m);
 
                    var otherProjectsHours = await _context.InvProyectoParticipantes
                        .Where(pp => pp.TipoParticipante == "Docente" &&
                                     pp.IdUsuario == persona.IdUsuario && 
                                     pp.IdProyecto != proyecto.IdProyecto && 
                                     pp.Activo != false && 
                                     pp.IdProyectoNavigation!.Activo != false &&
                                     estadosConCargaHoraria.Contains(pp.IdProyectoNavigation.Estado))
                        .SumAsync(pp => (decimal?)pp.HorasSemanales ?? 0);

                    var totalProposedHours = otherProjectsHours + proposedHours;
                    if (totalProposedHours > availableHours)
                    {
                        throw new InvalidOperationException($"El docente {persona.Nombre} (C.I. {persona.IdSigafi}) excede el límite de carga horaria de investigación para el período académico activo. Horas disponibles en distributivo: {availableHours}h. Horas asignadas en otros proyectos: {otherProjectsHours}h. Horas propuestas en este proyecto: {proposedHours}h. Total: {totalProposedHours}h.");
                    }
                }
            }
            } // Fin if (!isReversion)

            // 1.3 Restauración de Instrumentos en Reversión de Devolución Técnica
            if (isReversion && estadoAnterior == "En Corrección" && nuevoEstado == "Enviado")
            {
                var protocolInstances = await _context.DocumentInstances
                    .Where(d => d.EntityUuid == proyecto.Uuid && 
                               (d.TemplateCode == "PROTOCOLO_INVESTIGACION" || d.TemplateCode == "PROTOCOLO_INNOVACION"))
                    .ToListAsync();

                var protocolUuids = protocolInstances.Select(d => d.Uuid).ToList();

                var existingFirmas = await _context.InvDocumentoFirmas
                    .Where(f => protocolUuids.Contains(f.DocumentoUuid))
                    .ToListAsync();

                foreach (var firma in existingFirmas)
                {
                    firma.EsValida = true;
                }

                foreach (var docInst in protocolInstances)
                {
                    docInst.TransitionTo(DocumentState.Signed);
                }

                await _context.SaveChangesAsync();
            }

            // 2. Ejecutar Transición
            proyecto.Estado = nuevoEstado;
            proyecto.FechaModificacion = DateTime.Now;

            if (!isReversion && nuevoEstado == "En Corrección" && fechaLimite.HasValue)
            {
                proyecto.FechaLimiteSubsanacion = fechaLimite.Value;
            }
            else if (nuevoEstado == "Enviado" || nuevoEstado == "En Revisión" || nuevoEstado == "Aprobado")
            {
                // Generación automática del Código Institucional al aprobar el proyecto (si aún no tiene uno manual/previo)
                if (!isReversion && nuevoEstado == "Aprobado" && string.IsNullOrWhiteSpace(proyecto.CodigoInstitucional))
                {
                    string? idPeriodo = null;
                    string? periodoDetalle = null;

                    if (proyecto.IdConvocatoria.HasValue)
                    {
                        var convInfo = await _context.InvConvocatorias
                            .AsNoTracking()
                            .Include(c => c.IdPeriodoNavigation)
                            .Where(c => c.IdConvocatoria == proyecto.IdConvocatoria.Value)
                            .Select(c => new
                            {
                                c.IdPeriodo,
                                Detalle = c.IdPeriodoNavigation != null ? c.IdPeriodoNavigation.Detalle : null
                            })
                            .FirstOrDefaultAsync();

                        idPeriodo = convInfo?.IdPeriodo;
                        periodoDetalle = convInfo?.Detalle;
                    }

                    if (string.IsNullOrWhiteSpace(idPeriodo))
                    {
                        var activePeriod = await _academicPeriodService.GetActivePeriodAsync();
                        idPeriodo = activePeriod?.IdPeriodo;
                        periodoDetalle = activePeriod?.Detalle;
                    }

                    bool isInnovacion = string.Equals(proyecto.Modalidad, "INNOVACION", StringComparison.OrdinalIgnoreCase);
                    string tplCode = isInnovacion ? "PROTOCOLO_INNOVACION" : "PROTOCOLO_INVESTIGACION";

                    proyecto.CodigoInstitucional = await _institutionalCodeService.GenerateNextProjectCodeAsync(
                        proyecto.Modalidad,
                        tplCode,
                        idPeriodo,
                        periodoDetalle);

                    // Sincronizar también en el DataSnapshotJson de la instancia de protocolo si existe
                    var protocolInstance = await _context.DocumentInstances
                        .FirstOrDefaultAsync(d =>
                            d.EntityUuid == proyecto.Uuid &&
                            (d.TemplateCode == "PROTOCOLO_INVESTIGACION" || d.TemplateCode == "PROTOCOLO_INNOVACION"));

                    if (protocolInstance != null && !string.IsNullOrWhiteSpace(protocolInstance.DataSnapshotJson))
                    {
                        try
                        {
                            var node = System.Text.Json.Nodes.JsonNode.Parse(protocolInstance.DataSnapshotJson) as System.Text.Json.Nodes.JsonObject;
                            if (node != null)
                            {
                                node["CodigoInstitucional"] = proyecto.CodigoInstitucional;
                                node["CodigoProyecto"] = proyecto.CodigoInstitucional;
                                protocolInstance.UpdateDataSnapshot(node.ToJsonString());
                            }
                        }
                        catch
                        {
                            // Si el snapshot no es un objeto JSON válido, no bloquear la aprobación
                        }
                    }
                }
            }

            // 3. Registrar Trazabilidad Inmutable (Audit Trail para CACES)
            var ultimaTransicion = await _context.InvTrazabilidadProyectos
                .Where(t => t.IdProyecto == proyecto.IdProyecto)
                .OrderByDescending(t => t.FechaTransicion)
                .FirstOrDefaultAsync();

            var trazabilidad = new InvTrazabilidadProyecto
            {
                Uuid = Guid.NewGuid().ToString(),
                IdProyecto = proyecto.IdProyecto,
                IdUsuario = idUsuario,
                EstadoAnterior = estadoAnterior,
                EstadoNuevo = nuevoEstado,
                Observacion = observacion,
                FechaTransicion = DateTime.Now,
                HashAnterior = ultimaTransicion?.HashActual
            };

            // Calcular el hash de esta entrada (Sello de Integridad)
            string dataToHash = $"{trazabilidad.Uuid}|{trazabilidad.IdProyecto}|{trazabilidad.EstadoNuevo}|{trazabilidad.HashAnterior}|{trazabilidad.FechaTransicion}";
            using (var sha256 = System.Security.Cryptography.SHA256.Create())
            {
                byte[] bytes = sha256.ComputeHash(System.Text.Encoding.UTF8.GetBytes(dataToHash));
                trazabilidad.HashActual = Convert.ToHexString(bytes).ToLower();
            }

            _context.InvTrazabilidadProyectos.Add(trazabilidad);
            await _context.SaveChangesAsync();

            var afterState = new
            {
                Titulo = proyecto.Titulo,
                CodigoInstitucional = proyecto.CodigoInstitucional,
                Estado = proyecto.Estado,
                FechaModificacion = proyecto.FechaModificacion
            };
            string afterJson = System.Text.Json.JsonSerializer.Serialize(afterState);
 
            await _auditService.LogActionAsync(idUsuario, "TRANSICIONAR_PROYECTO", $"Proyecto \"{proyecto.Titulo}\" transicionó de {estadoAnterior} a {nuevoEstado}", "PROYECTOS", beforeJson, afterJson);
 
            // Notificaciones institucionales (omitidas en reversiones para evitar spam o estados inconsistentes)
            if (!isReversion)
            {
                // Notify admins/directors when a project is submitted
                if (nuevoEstado == "Enviado")
            {
                try
                {
                    var participants = await _context.InvProyectoParticipantes
                        .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false)
                        .Select(pp => $"{pp.IdUsuarioNavigation!.Nombre} ({(pp.TipoParticipante == "Alumno" ? "Estudiante" : (pp.Rol ?? (pp.EsDirector == true ? "Director" : "Docente")))})")
                        .ToListAsync();
                    string participantes = participants.Count > 0 ? string.Join(", ", participants) : "un docente";

                    string actionUrl = await ResolveActionUrlAsync(proyecto, forAdmin: true);

                    await _notificationService.NotifyByRoleCodesAsync(
                        "Proyecto Postulado",
                        $"El proyecto '{proyecto.Titulo}' (Autores: {participantes}) ha sido postulado y requiere revisión.",
                        new[] { diitra_domain.Identity.Enums.RbacRoles.Admin },
                        actionUrl
                    );
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DIITRA] Error al notificar postulación de proyecto: {ex.Message}");
                }
            }
            else if (nuevoEstado == "Prepropuesta")
            {
                try
                {
                    var participants = await _context.InvProyectoParticipantes
                        .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false)
                        .Select(pp => $"{pp.IdUsuarioNavigation!.Nombre} ({(pp.TipoParticipante == "Alumno" ? "Estudiante" : (pp.Rol ?? (pp.EsDirector == true ? "Director" : "Docente")))})")
                        .ToListAsync();
                    string participantes = participants.Count > 0 ? string.Join(", ", participants) : "un docente";

                    string actionUrl = await ResolveActionUrlAsync(proyecto, forAdmin: true);

                    await _notificationService.NotifyByRoleCodesAsync(
                        "Prepropuesta Registrada",
                        $"La prepropuesta del proyecto '{proyecto.Titulo}' (Autores: {participantes}) ha sido registrada/reenviada y está pendiente de aprobación de idea.",
                        new[] { diitra_domain.Identity.Enums.RbacRoles.Admin },
                        actionUrl
                    );
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DIITRA] Error al notificar prepropuesta: {ex.Message}");
                }
            }
            else if (estadoAnterior == "Prepropuesta" && nuevoEstado == "Borrador")
            {
                try
                {
                    var participantUserIds = await _context.InvProyectoParticipantes
                        .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false)
                        .Select(pp => pp.IdUsuario)
                        .Distinct()
                        .ToListAsync();

                    string actionUrl = await ResolveActionUrlAsync(proyecto, forAdmin: false);

                    foreach (var userId in participantUserIds)
                    {
                        await _notificationService.NotifyUserAsync(
                            userId,
                            "Prepropuesta Aprobada",
                            $"Su prepropuesta '{proyecto.Titulo}' ha sido APROBADA. Ya puede iniciar la formulación completa del proyecto.",
                            "INVESTIGACION",
                            actionUrl
                        );
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DIITRA] Error al notificar aprobación de prepropuesta: {ex.Message}");
                }
            }
            else if (estadoAnterior == "Prepropuesta" && nuevoEstado == "Prepropuesta Rechazada")
            {
                try
                {
                    var participantUserIds = await _context.InvProyectoParticipantes
                        .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false)
                        .Select(pp => pp.IdUsuario)
                        .Distinct()
                        .ToListAsync();

                    string actionUrl = await ResolveActionUrlAsync(proyecto, forAdmin: false);

                    foreach (var userId in participantUserIds)
                    {
                        await _notificationService.NotifyUserAsync(
                            userId,
                            "Prepropuesta Devuelta",
                            $"Su prepropuesta '{proyecto.Titulo}' ha sido devuelta con observaciones: {observacion}",
                            "INVESTIGACION",
                            actionUrl
                        );
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DIITRA] Error al notificar devolución de prepropuesta: {ex.Message}");
                }
            }
            else if (estadoAnterior == "Enviado" && nuevoEstado == "En Revisión")
            {
                try
                {
                    var participantUserIds = await _context.InvProyectoParticipantes
                        .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false)
                        .Select(pp => pp.IdUsuario)
                        .Distinct()
                        .ToListAsync();

                    string actionUrl = await ResolveActionUrlAsync(proyecto, forAdmin: false);

                    foreach (var userId in participantUserIds)
                    {
                        await _notificationService.NotifyUserAsync(
                            userId,
                            "Revisión Técnica Aprobada",
                            $"La revisión técnica inicial del proyecto '{proyecto.Titulo}' ha sido Aprobada. Ha avanzado a la fase de Evaluación por Pares.",
                            "INVESTIGACION",
                            actionUrl
                        );
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DIITRA] Error al notificar aprobación técnica: {ex.Message}");
                }
            }
            else if (estadoAnterior == "Enviado" && nuevoEstado == "En Corrección")
            {
                try
                {
                    // 1. Invalidar firmas previas ÚNICAMENTE del protocolo devuelto para permitir re-firma, preservando el Plan de Aprendizaje intacto
                    var protocolInstances = await _context.DocumentInstances
                        .Where(d => d.EntityUuid == proyecto.Uuid && 
                                   (d.TemplateCode == "PROTOCOLO_INVESTIGACION" || d.TemplateCode == "PROTOCOLO_INNOVACION"))
                        .ToListAsync();

                    var protocolUuids = protocolInstances.Select(d => d.Uuid).ToList();

                    var existingFirmas = await _context.InvDocumentoFirmas
                        .Where(f => protocolUuids.Contains(f.DocumentoUuid) && f.EsValida)
                        .ToListAsync();

                    foreach (var firma in existingFirmas)
                    {
                        firma.EsValida = false;
                    }

                    foreach (var docInst in protocolInstances)
                    {
                        docInst.ReopenForRevision();
                    }

                    await _context.SaveChangesAsync();

                    // 2. Notificar a los participantes del proyecto
                    var participantUserIds = await _context.InvProyectoParticipantes
                        .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false)
                        .Select(pp => pp.IdUsuario)
                        .Distinct()
                        .ToListAsync();

                    string obsResumen = string.IsNullOrEmpty(observacion) 
                        ? "Sin observaciones detalladas." 
                        : (observacion.Length > 150 ? observacion.Substring(0, 147) + "..." : observacion);

                    string plazoTexto = fechaLimite.HasValue ? $" Plazo límite de subsanación: {fechaLimite.Value:dd/MM/yyyy}." : "";
                    string actionUrl = await ResolveActionUrlAsync(proyecto, forAdmin: false);

                    foreach (var userId in participantUserIds)
                    {
                        await _notificationService.NotifyUserAsync(
                            userId,
                            "Revisión Técnica Devuelta",
                            $"Su propuesta de proyecto '{proyecto.Titulo}' ha sido devuelta para correcciones.{plazoTexto} Observación: {obsResumen}",
                            "INVESTIGACION",
                            actionUrl
                        );
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DIITRA] Error al procesar devolución técnica: {ex.Message}");
                }
            }
            else if (nuevoEstado == "Finalizado")
            {
                try
                {
                    // 1. Emitir certificados institucionales de completación para todos los participantes
                    try
                    {
                        using var scope = _scopeFactory.CreateScope();
                        var certService = scope.ServiceProvider.GetService<ICertificateIssuanceService>();
                        if (certService != null)
                        {
                            Console.WriteLine($"[DIITRA] Emitiendo certificados de completación para proyecto {proyecto.IdProyecto}...");
                            await certService.IssueProjectCompletionCertificatesAsync(proyecto.IdProyecto, "Coordinación de Investigación");
                        }
                    }
                    catch (Exception exCert)
                    {
                        Console.WriteLine($"[DIITRA] Error al emitir certificados de culminación: {exCert.Message}");
                    }

                    // 2. Notificar a todos los participantes
                    var participantUserIds = await _context.InvProyectoParticipantes
                        .Where(pp => pp.IdProyecto == proyecto.IdProyecto && pp.Activo != false)
                        .Select(pp => pp.IdUsuario)
                        .Distinct()
                        .ToListAsync();

                    string actionUrl = await ResolveActionUrlAsync(proyecto, forAdmin: false);

                    foreach (var userId in participantUserIds)
                    {
                        await _notificationService.NotifyUserAsync(
                            userId,
                            "Proyecto Culminado Oficialmente",
                            $"El proyecto '{proyecto.Titulo}' ha sido aprobado formalmente en su etapa de Cierre Institucional CACES. Sus certificados ya están disponibles en su perfil.",
                            "INVESTIGACION",
                            actionUrl
                        );
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DIITRA] Error en notificación de finalización de proyecto: {ex.Message}");
                }
            }
            } // Fin if (!isReversion)
 
            return true;
        }

        public async Task<System.Collections.Generic.IEnumerable<object>> GetTrazabilidadAsync(string proyectoUuid)
        {
            return await _context.InvTrazabilidadProyectos
                .Where(t => t.IdProyectoNavigation.Uuid == proyectoUuid)
                .OrderByDescending(t => t.FechaTransicion)
                .Select(t => new {
                    t.EstadoNuevo,
                    t.FechaTransicion,
                    t.HashActual,
                    t.Observacion
                })
                .ToListAsync();
        }

        private async Task<string> ResolveActionUrlAsync(InvProyecto proyecto, bool forAdmin = false)
        {
            var docInstance = await _context.DocumentInstances
                .FirstOrDefaultAsync(di => di.EntityUuid == proyecto.Uuid && (di.TemplateCode == "PROTOCOLO_INVESTIGACION" || di.TemplateCode == "PROTOCOLO_INNOVACION"));

            string templateCode = docInstance?.TemplateCode 
                ?? (proyecto.IdTipoNavigation?.Nombre?.ToUpper() == "INNOVACION" ? "PROTOCOLO_INNOVACION" : "PROTOCOLO_INVESTIGACION");

            bool isInnovacion = templateCode.Contains("INNOVACION");
            string slug = isInnovacion ? "protocolo-innovacion" : "protocolo-investigacion";

            if (isInnovacion)
            {
                return $"/innovacion/workspace/{slug}/{proyecto.Uuid}";
            }

            if (forAdmin)
            {
                return $"/investigacion/workspace/{slug}/{proyecto.Uuid}";
            }

            return $"/investigacion/mis-proyectos/workspace/{slug}/{proyecto.Uuid}";
        }
    }
}