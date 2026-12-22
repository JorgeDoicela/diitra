using System;
using System.Linq;
using System.Threading.Tasks;
using System.Collections.Generic;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_application.Security;
using diitra_domain.Research;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace diitra_infrastructure.Research
{
    public class ProjectTeamChangeService : IProjectTeamChangeService
    {
        private static readonly System.Text.Json.JsonSerializerOptions CaseInsensitiveJsonOptions = new() { PropertyNameCaseInsensitive = true };
        private readonly DiitraContext _context;
        private readonly IAuthService _authService;
        private readonly IAuditService _auditService;
        private readonly IProjectQueryService _queryService;
        private readonly IProjectSecurityService _securityService;
        private readonly IProjectTeamSyncService _teamSyncService;
        private readonly ILogger<ProjectTeamChangeService> _logger;
        private readonly IProjectTeamValidator? _teamValidator;

        public ProjectTeamChangeService(
            DiitraContext context,
            IAuthService authService,
            IAuditService auditService,
            IProjectQueryService queryService,
            IProjectSecurityService securityService,
            IProjectTeamSyncService teamSyncService,
            ILogger<ProjectTeamChangeService> logger,
            IProjectTeamValidator? teamValidator = null)
        {
            _context = context;
            _authService = authService;
            _auditService = auditService;
            _queryService = queryService;
            _securityService = securityService;
            _teamSyncService = teamSyncService;
            _logger = logger;
            _teamValidator = teamValidator;
        }

        public async Task<SyncResult> CreateTeamChangeRequestAsync(string projectUuid, string requesterSigafiId, TeamChangeRequestDto request)
        {
            var canonicalUuid = await _queryService.ResolveCanonicalUuidAsync(projectUuid) ?? projectUuid;
            var project = await _context.InvProyectos.AsNoTracking().FirstOrDefaultAsync(p => p.Uuid == canonicalUuid);
            if (project == null)
            {
                return new SyncResult { Success = false, Message = "Proyecto no encontrado." };
            }

            if (request == null || string.IsNullOrWhiteSpace(request.Tipo) || string.IsNullOrWhiteSpace(request.Motivo))
            {
                return new SyncResult { Success = false, Message = "Debe indicar tipo de cambio y motivo de la solicitud." };
            }

            var tipo = request.Tipo.Trim().ToUpperInvariant();
            if (tipo != "ALTA" && tipo != "BAJA" && tipo != "CAMBIO_DIRECTOR" && tipo != "CAMBIO_GRUPO")
            {
                return new SyncResult { Success = false, Message = "Tipo de solicitud inválido. Use: ALTA, BAJA, CAMBIO_DIRECTOR o CAMBIO_GRUPO." };
            }

            if (project.TieneGrupo == true && project.IdGrupo.HasValue && (tipo == "ALTA" || tipo == "BAJA"))
            {
                return new SyncResult
                {
                    Success = false,
                    Message = "En proyectos adscritos a un Grupo Formal, las altas y bajas de integrantes deben gestionarse exclusivamente en el módulo de Grupos (/grupos) para mantener la integridad de todos los proyectos del grupo."
                };
            }

            if (string.IsNullOrWhiteSpace(request.CedulaObjetivo))
            {
                return new SyncResult
                {
                    Success = false,
                    Message = tipo == "CAMBIO_GRUPO"
                        ? "Debe especificar el grupo objetivo para la solicitud."
                        : "Debe especificar la cédula objetivo para la solicitud."
                };
            }

            var requester = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IdSigafi == requesterSigafiId);
            if (requester == null)
            {
                return new SyncResult { Success = false, Message = "No se pudo identificar al solicitante." };
            }

            var requestUuid = Guid.NewGuid().ToString();
            var entity = new InvProyectoCambioEquipo
            {
                Uuid = requestUuid,
                IdProyecto = project.IdProyecto,
                Tipo = tipo,
                Estado = "PENDIENTE",
                CedulaObjetivo = request.CedulaObjetivo.Trim(),
                RolPropuesto = string.IsNullOrWhiteSpace(request.RolPropuesto) ? null : ProjectHelper.NormalizeRole(request.RolPropuesto.Trim()),
                Motivo = request.Motivo.Trim(),
                ResolucionReferencia = string.IsNullOrWhiteSpace(request.ResolucionReferencia) ? null : request.ResolucionReferencia.Trim(),
                Observacion = string.IsNullOrWhiteSpace(request.Observacion) ? null : request.Observacion.Trim(),
                IdSolicitante = requester.IdUsuario,
                FechaSolicitud = DateTime.Now,
                FechaEfectiva = request.FechaEfectiva
            };

            _context.InvProyectoCambiosEquipo.Add(entity);
            await _context.SaveChangesAsync();

            await _auditService.LogActionAsync(
                requester.IdUsuario,
                "SOLICITUD_CAMBIO_EQUIPO",
                $"Solicitud {tipo} registrada para proyecto {project.Uuid}",
                "INVESTIGACION",
                null,
                System.Text.Json.JsonSerializer.Serialize(new { entity.Uuid, entity.Tipo, entity.CedulaObjetivo, entity.Estado }));

            return new SyncResult
            {
                Success = true,
                Uuid = requestUuid,
                Message = "Solicitud de cambio de equipo registrada."
            };
        }

        public async Task<List<TeamChangeRequestRecordDto>> GetTeamChangeRequestsAsync(string projectUuid)
        {
            var canonicalUuid = await _queryService.ResolveCanonicalUuidAsync(projectUuid) ?? projectUuid;
            var project = await _context.InvProyectos.AsNoTracking().FirstOrDefaultAsync(p => p.Uuid == canonicalUuid);
            if (project == null)
            {
                return new List<TeamChangeRequestRecordDto>();
            }

            var records = await _context.InvProyectoCambiosEquipo
                .AsNoTracking()
                .Include(c => c.IdSolicitanteNavigation)
                .Include(c => c.IdRevisorNavigation)
                .Where(c => c.IdProyecto == project.IdProyecto)
                .OrderByDescending(c => c.FechaSolicitud)
                .ToListAsync();

            return records.Select(c => new TeamChangeRequestRecordDto
            {
                RequestUuid = c.Uuid,
                Estado = c.Estado,
                Tipo = c.Tipo,
                CedulaObjetivo = c.CedulaObjetivo,
                RolPropuesto = c.RolPropuesto,
                Motivo = c.Motivo,
                ResolucionReferencia = c.ResolucionReferencia,
                ResolucionAprobacion = c.ResolucionAprobacion,
                Observacion = c.ObservacionRevision ?? c.Observacion,
                SolicitadoPor = c.IdSolicitanteNavigation?.Nombre,
                RevisadoPor = c.IdRevisorNavigation?.Nombre,
                FechaSolicitud = c.FechaSolicitud,
                FechaRevision = c.FechaRevision,
                FechaEfectiva = c.FechaEfectiva
            }).ToList();
        }

        public async Task<SyncResult> ReviewTeamChangeRequestAsync(string projectUuid, string requestUuid, string reviewerSigafiId, TeamChangeReviewDto review)
        {
            if (!await _securityService.IsSystemAdminAsync(reviewerSigafiId))
            {
                return new SyncResult
                {
                    Success = false,
                    Message = "Solo el administrador del sistema puede aprobar o rechazar solicitudes de cambio de equipo."
                };
            }

            var canonicalUuid = await _queryService.ResolveCanonicalUuidAsync(projectUuid) ?? projectUuid;
            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == canonicalUuid);
            if (project == null)
            {
                return new SyncResult { Success = false, Message = "Proyecto no encontrado." };
            }

            var changeRequest = await _context.InvProyectoCambiosEquipo
                .FirstOrDefaultAsync(c => c.IdProyecto == project.IdProyecto && c.Uuid == requestUuid);
            if (changeRequest == null)
            {
                return new SyncResult { Success = false, Message = "Solicitud de cambio no encontrada." };
            }

            if (!string.Equals(changeRequest.Estado, "PENDIENTE", StringComparison.OrdinalIgnoreCase))
            {
                return new SyncResult { Success = false, Message = $"La solicitud ya fue procesada ({changeRequest.Estado})." };
            }

            var reviewer = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IdSigafi == reviewerSigafiId);
            if (reviewer == null)
            {
                return new SyncResult { Success = false, Message = "No se pudo identificar al revisor." };
            }

            using var tx = await _context.Database.BeginTransactionAsync();
            try
            {
                changeRequest.IdRevisor = reviewer.IdUsuario;
                changeRequest.FechaRevision = DateTime.Now;
                changeRequest.ObservacionRevision = string.IsNullOrWhiteSpace(review.ObservacionRevision) ? null : review.ObservacionRevision.Trim();

                if (!review.Aprobar)
                {
                    changeRequest.Estado = "RECHAZADA";
                }
                else
                {
                    changeRequest.ResolucionAprobacion = string.IsNullOrWhiteSpace(review.ResolucionAprobacion) ? null : review.ResolucionAprobacion.Trim();
                    changeRequest.Estado = review.Ejecutar ? "EJECUTADA" : "APROBADA";

                    if (review.Ejecutar)
                    {
                        var executeResult = await ExecuteTeamChangeRequestAsync(project, changeRequest);
                        if (!executeResult.Success)
                        {
                            await tx.RollbackAsync();
                            return executeResult;
                        }
                    }
                }

                await _context.SaveChangesAsync();

                await _auditService.LogActionAsync(
                    reviewer.IdUsuario,
                    review.Aprobar ? "REVISAR_CAMBIO_EQUIPO_APROBAR" : "REVISAR_CAMBIO_EQUIPO_RECHAZAR",
                    $"Solicitud de cambio de equipo {requestUuid} procesada para proyecto {project.Uuid}",
                    "INVESTIGACION",
                    null,
                    System.Text.Json.JsonSerializer.Serialize(new { changeRequest.Uuid, changeRequest.Tipo, changeRequest.Estado, changeRequest.ResolucionAprobacion }));

                await tx.CommitAsync();

                return new SyncResult
                {
                    Success = true,
                    Uuid = requestUuid,
                    Message = review.Aprobar
                        ? (review.Ejecutar ? "Solicitud aprobada y ejecutada." : "Solicitud aprobada.")
                        : "Solicitud de cambio de equipo rechazada."
                };
            }
            catch (Exception ex)
            {
                await tx.RollbackAsync();
                _logger.LogError(ex, "Error al revisar solicitud de cambio de equipo {RequestUuid}", requestUuid);
                return new SyncResult { Success = false, Message = $"No se pudo procesar la solicitud: {ex.Message}" };
            }
        }

        private async Task<SyncResult> ExecuteTeamChangeRequestAsync(InvProyecto project, InvProyectoCambioEquipo request)
        {
            if (string.IsNullOrWhiteSpace(request.CedulaObjetivo))
            {
                return new SyncResult { Success = false, Message = "La solicitud no tiene objetivo definido para ejecutar." };
            }

            var targetCedula = request.CedulaObjetivo.Trim();
            var tipo = (request.Tipo ?? string.Empty).Trim().ToUpperInvariant();
            var dto = DeserializeProyectoMetadata(project.MetadataCacesJson);

            if (tipo == "CAMBIO_GRUPO")
            {
                var approvedGroup = await _context.InvGruposInvestigacion
                    .FirstOrDefaultAsync(g => g.Uuid == targetCedula && g.Estado == "Aprobado" && g.Activo == true);
                if (approvedGroup == null)
                {
                    return new SyncResult { Success = false, Message = "No se pudo encontrar un grupo de investigación aprobado y activo con el UUID especificado." };
                }

                var effectiveInvestigadores = await _teamSyncService.BuildProjectInvestigadoresFromGroupAsync(
                    approvedGroup.IdGrupo,
                    project.IdProyecto,
                    dto.Investigadores);

                if (_teamValidator != null)
                {
                    var validationError = await _teamValidator.ValidateTeamAsync(project.IdProyecto, "GRUPO", effectiveInvestigadores);
                    if (validationError != null) return validationError;
                }

                project.TieneGrupo = true;
                project.IdGrupo = approvedGroup.IdGrupo;
                project.ModalidadEquipo = "GRUPO";

                await _teamSyncService.SyncInvestigadoresAsync(project.IdProyecto, effectiveInvestigadores, isFromWizard: false);

                dto.TieneGrupoInvestigacion = true;
                dto.GrupoInvestigacion = approvedGroup.Nombre;
                dto.GrupoInvestigacionNombre = approvedGroup.Nombre;
                dto.GrupoInvestigacionUuid = approvedGroup.Uuid;
                dto.GrupoInvestigacionTipo = "SI";
                dto.ModalidadEquipo = "GRUPO";
                dto.ModalidadProyecto = "GRUPO";
                dto.Investigadores = effectiveInvestigadores;
                dto.Uuid = project.Uuid;

                project.MetadataCacesJson = System.Text.Json.JsonSerializer.Serialize(dto);
                project.FechaModificacion = DateTime.Now;

                await SyncDocumentInstancesAsync(project, dto);
                return new SyncResult { Success = true, Uuid = project.Uuid };
            }

            // Proteger la integridad del Grupo Formal: nunca mutar InvGruposMiembros desde un proyecto individual.
            if (project.TieneGrupo == true && project.IdGrupo.HasValue && (tipo == "ALTA" || tipo == "BAJA"))
            {
                return new SyncResult
                {
                    Success = false,
                    Message = "En proyectos adscritos a un Grupo Formal, las altas y bajas de integrantes deben gestionarse exclusivamente en el módulo de Grupos (/grupos)."
                };
            }

            var targetUser = await _authService.GetOrProvisionUserByCedulaAsync(targetCedula);
            if (targetUser == null)
            {
                return new SyncResult { Success = false, Message = "No se pudo resolver el usuario objetivo por cédula." };
            }

            var currentTeam = dto.Investigadores ?? new List<InvestigadorDto>();

            switch (tipo)
            {
                case "ALTA":
                    var exists = currentTeam.Any(i => i.Cedula?.Trim() == targetCedula);
                    if (!exists)
                    {
                        var phone = await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, targetUser.IdSigafi, targetUser.TablaSigafi);
                        currentTeam.Add(new InvestigadorDto
                        {
                            Nombre = targetUser.Nombre,
                            Cedula = targetCedula,
                            Email = targetUser.EmailInstitucional ?? targetUser.IdSigafi ?? "",
                            Rol = string.IsNullOrWhiteSpace(request.RolPropuesto)
                                ? (targetUser.TablaSigafi == "alumno" ? ResearchRoles.Project.Semillerista : ResearchRoles.Project.CoInvestigador)
                                : ProjectHelper.NormalizeRole(request.RolPropuesto, targetUser.TablaSigafi == "alumno" ? "ESTUDIANTE" : "DOCENTE"),
                            NivelAcademico = targetUser.TablaSigafi == "alumno" ? "Pregrado" : "Tercer Nivel",
                            Telefono = phone,
                            Activo = true,
                            HorasSemanales = 0,
                            EsDirector = false
                        });
                    }
                    else
                    {
                        var existing = currentTeam.First(i => i.Cedula?.Trim() == targetCedula);
                        existing.Activo = true;
                        existing.Rol = string.IsNullOrWhiteSpace(request.RolPropuesto)
                            ? existing.Rol
                            : ProjectHelper.NormalizeRole(request.RolPropuesto, targetUser.TablaSigafi == "alumno" ? "ESTUDIANTE" : "DOCENTE");
                        existing.EsDirector = false;
                    }
                    break;

                case "BAJA":
                    var memberToRemove = currentTeam.FirstOrDefault(i => i.Cedula?.Trim() == targetCedula);
                    if (memberToRemove == null)
                    {
                        return new SyncResult { Success = false, Message = "El integrante no pertenece al equipo del proyecto." };
                    }
                    memberToRemove.Activo = false;
                    memberToRemove.EsDirector = false;
                    memberToRemove.FechaFin = request.FechaEfectiva ?? DateTime.Now;
                    memberToRemove.MotivoCambio = request.Motivo;
                    break;

                case "CAMBIO_DIRECTOR":
                    if (targetUser.TablaSigafi == "alumno")
                    {
                        return new SyncResult
                        {
                            Success = false,
                            Message = "Un estudiante no puede ser designado como Director de Proyecto. La dirección está reservada exclusivamente a docentes investigadores."
                        };
                    }

                    foreach (var member in currentTeam)
                    {
                        if (ResearchRoles.IsProjectDirector(member.Rol) || member.EsDirector == true)
                        {
                            member.Rol = ResearchRoles.Project.CoInvestigador;
                            member.EsDirector = false;
                        }
                    }

                    var existingDir = currentTeam.FirstOrDefault(i => i.Cedula?.Trim() == targetCedula);
                    if (existingDir != null)
                    {
                        existingDir.Activo = true;
                        existingDir.Rol = ResearchRoles.Project.Director;
                        existingDir.EsDirector = true;
                    }
                    else
                    {
                        var phone = await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, targetUser.IdSigafi, targetUser.TablaSigafi);
                        currentTeam.Add(new InvestigadorDto
                        {
                            Nombre = targetUser.Nombre,
                            Cedula = targetCedula,
                            Email = targetUser.EmailInstitucional ?? targetUser.IdSigafi ?? "",
                            Rol = ResearchRoles.Project.Director,
                            NivelAcademico = "Tercer Nivel",
                            Telefono = phone,
                            Activo = true,
                            HorasSemanales = 0,
                            EsDirector = true
                        });
                    }
                    break;

                default:
                    return new SyncResult { Success = false, Message = "Tipo de cambio no soportado para ejecución." };
            }

            var activeCount = currentTeam.Count(i => i.Activo != false && !string.IsNullOrWhiteSpace(i.Cedula));
            var resolvedModalidad = project.TieneGrupo == true
                ? "GRUPO"
                : (activeCount > 1 ? "EQUIPO" : "INDIVIDUAL");

            if (_teamValidator != null)
            {
                var validationError = await _teamValidator.ValidateTeamAsync(project.IdProyecto, resolvedModalidad, currentTeam);
                if (validationError != null) return validationError;
            }

            project.ModalidadEquipo = resolvedModalidad;
            dto.ModalidadEquipo = resolvedModalidad;
            dto.ModalidadProyecto = resolvedModalidad;
            dto.Investigadores = currentTeam;
            dto.Uuid = project.Uuid;

            var directorMember = currentTeam.FirstOrDefault(i => i.Activo != false && (ResearchRoles.IsProjectDirector(i.Rol) || i.EsDirector == true));
            if (directorMember != null && !string.IsNullOrEmpty(directorMember.Nombre))
            {
                dto.DirectorProyecto = directorMember.Nombre;
            }

            project.MetadataCacesJson = System.Text.Json.JsonSerializer.Serialize(dto);
            project.FechaModificacion = DateTime.Now;

            await _teamSyncService.SyncInvestigadoresAsync(project.IdProyecto, currentTeam, isFromWizard: false);
            await SyncDocumentInstancesAsync(project, dto);

            return new SyncResult { Success = true, Uuid = project.Uuid };
        }

        private async Task SyncDocumentInstancesAsync(InvProyecto project, ProyectoDto dto)
        {
            var directorMember = dto.Investigadores?.FirstOrDefault(i => i.Activo != false && (ResearchRoles.IsProjectDirector(i.Rol) || i.EsDirector == true));
            var docInstances = await _context.DocumentInstances
                .Where(di => di.EntityUuid == project.Uuid)
                .ToListAsync();

            foreach (var docInstance in docInstances)
            {
                if (string.IsNullOrEmpty(docInstance.DataSnapshotJson)) continue;
                try
                {
                    var snapshot = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, System.Text.Json.JsonElement>>(docInstance.DataSnapshotJson, CaseInsensitiveJsonOptions);
                    if (snapshot != null)
                    {
                        var merged = new Dictionary<string, object>();
                        foreach (var kvp in snapshot) merged[kvp.Key] = kvp.Value;
                        merged["Investigadores"] = dto.Investigadores ?? new List<InvestigadorDto>();
                        if (directorMember != null && !string.IsNullOrEmpty(directorMember.Nombre))
                        {
                            merged["DirectorProyecto"] = directorMember.Nombre;
                            merged["DirectorNombre"] = directorMember.Nombre;
                        }
                        merged["ModalidadEquipo"] = dto.ModalidadEquipo ?? project.ModalidadEquipo;
                        merged["ModalidadProyecto"] = dto.ModalidadEquipo ?? project.ModalidadEquipo;
                        merged["GrupoInvestigacionTipo"] = project.TieneGrupo == true ? "SI" : "NO";
                        merged["GrupoInvestigacionNombre"] = dto.GrupoInvestigacion ?? string.Empty;
                        merged["GrupoInvestigacionUuid"] = dto.GrupoInvestigacionUuid ?? string.Empty;
                        merged["TieneGrupoInvestigacion"] = project.TieneGrupo == true;

                        docInstance.UpdateDataSnapshot(System.Text.Json.JsonSerializer.Serialize(merged));
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error al sincronizar instantánea de documento desde ProjectTeamChangeService para proyecto UUID: {Uuid}", project.Uuid);
                }
            }
        }

        private ProyectoDto DeserializeProyectoMetadata(string? metadataJson)
        {
            if (string.IsNullOrWhiteSpace(metadataJson))
            {
                return new ProyectoDto();
            }

            try
            {
                var cleanedJson = Diitra.Infrastructure.Common.Documents.Engine.HandlebarsTemplateEngine.CleanAndNormalizeJson(metadataJson);
                return System.Text.Json.JsonSerializer.Deserialize<ProyectoDto>(cleanedJson, ProyectoDto.DefaultDeserializerOptions)
                    ?? throw new InvalidOperationException("La metadata del proyecto deserializó como nula.");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error al deserializar MetadataCacesJson en ProjectTeamChangeService.");
                throw new InvalidOperationException("La metadata del proyecto presenta un formato JSON inválido y no puede modificarse sin riesgo de pérdida de datos.", ex);
            }
        }
    }
}
