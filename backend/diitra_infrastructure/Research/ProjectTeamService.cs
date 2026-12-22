using System;
using System.Linq;
using System.Threading.Tasks;
using System.Collections.Generic;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_application.Security;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace diitra_infrastructure.Research
{
    public class ProjectTeamService : IProjectTeamService
    {
        private static readonly System.Text.Json.JsonSerializerOptions CaseInsensitiveJsonOptions = new() { PropertyNameCaseInsensitive = true };
        private readonly DiitraContext _context;
        private readonly IAuthService _authService;
        private readonly IAuditService _auditService;
        private readonly INotificationService _notificationService;
        private readonly ILogger<ProjectTeamService> _logger;
        private readonly IProjectTeamChangeService _teamChangeService;
        private readonly IProjectTeamSyncService _teamSyncService;
        private readonly IAcademicPeriodService _academicPeriodService;
        private readonly ISigafiAcademicService _sigafiAcademicService;
        private readonly IProjectTeamValidator _teamValidator;

        public ProjectTeamService(
            DiitraContext context,
            IAuthService authService,
            IAuditService auditService,
            INotificationService notificationService,
            IProjectTeamChangeService teamChangeService,
            IProjectTeamSyncService teamSyncService,
            ILogger<ProjectTeamService> logger,
            IAcademicPeriodService? academicPeriodService = null,
            ISigafiAcademicService? sigafiAcademicService = null,
            IProjectTeamValidator? teamValidator = null)
        {
            _context = context;
            _authService = authService;
            _auditService = auditService;
            _notificationService = notificationService;
            _teamChangeService = teamChangeService;
            _teamSyncService = teamSyncService;
            _logger = logger;
            _academicPeriodService = academicPeriodService ?? new AcademicPeriodService(context);
            _sigafiAcademicService = sigafiAcademicService ?? new SigafiAcademicService(context, _academicPeriodService);
            _teamValidator = teamValidator ?? new ProjectTeamValidator(context, authService, _academicPeriodService, _sigafiAcademicService, teamSyncService);
        }

        public Task<SyncResult> UpdateProjectTeamAsync(string uuid, List<InvestigadorDto> investigadores, string? grupoInvestigacion, bool? tieneGrupoInvestigacion)
            => UpdateProjectTeamAsync(uuid, investigadores, grupoInvestigacion, tieneGrupoInvestigacion, null);

        public async Task<SyncResult> UpdateProjectTeamAsync(string uuid, List<InvestigadorDto> investigadores, string? grupoInvestigacion, bool? tieneGrupoInvestigacion, string? modalidadProyecto)
        {
            var project = await _context.InvProyectos
                .Include(p => p.InvProyectosCarreras)
                .FirstOrDefaultAsync(p => p.Uuid == uuid);
            if (project == null)
            {
                return new SyncResult { Success = false, Message = "Proyecto no encontrado." };
            }

            string beforeJson = project.MetadataCacesJson ?? "{}";

            var activeCount = investigadores.Count(i => i.Activo != false && !string.IsNullOrWhiteSpace(i.Cedula));
            var resolvedModalidad = _teamValidator.ResolveAndValidateModalidad(
                modalidadProyecto,
                tieneGrupoInvestigacion,
                grupoInvestigacion,
                activeCount,
                out var modalidadError);

            if (resolvedModalidad == null)
            {
                return new SyncResult { Success = false, Message = modalidadError ?? "Modalidad de equipo inválida." };
            }

            var isAssociativeRequested = resolvedModalidad == "GRUPO";
            InvGrupoInvestigacion? approvedGroup = null;
            var effectiveInvestigadores = investigadores;

            if (isAssociativeRequested)
            {
                if (string.IsNullOrWhiteSpace(grupoInvestigacion))
                {
                    return new SyncResult
                    {
                        Success = false,
                        Message = "Para guardar un proyecto asociativo, debe seleccionar un grupo de investigación aprobado."
                    };
                }

                approvedGroup = await ProjectHelper.ResolveApprovedGroupAsync(_context, grupoInvestigacion);
                if (approvedGroup == null)
                {
                    return new SyncResult
                    {
                        Success = false,
                        Message = "El grupo seleccionado no existe o no está aprobado/activo."
                    };
                }

                effectiveInvestigadores = await BuildProjectInvestigadoresFromGroupAsync(approvedGroup.IdGrupo, project.IdProyecto, investigadores);

                var activeDirector = await _context.InvProyectoParticipantes
                    .Include(pp => pp.IdUsuarioNavigation)
                    .FirstOrDefaultAsync(pp => pp.IdProyecto == project.IdProyecto && pp.EsDirector == true && pp.Activo != false && pp.TipoParticipante == "Docente");

                if (activeDirector != null && activeDirector.IdUsuarioNavigation != null && !string.IsNullOrEmpty(activeDirector.IdUsuarioNavigation.IdSigafi))
                {
                    var directorCedula = activeDirector.IdUsuarioNavigation.IdSigafi.Trim();
                    var alreadyAdded = effectiveInvestigadores.Any(i => !string.IsNullOrEmpty(i.Cedula) && i.Cedula.Trim() == directorCedula);
                    if (!alreadyAdded)
                    {
                        decimal? directorHours = activeDirector.HorasSemanales;
                        var incomingDirector = investigadores?.FirstOrDefault(i => !string.IsNullOrEmpty(i.Cedula) && i.Cedula.Trim() == directorCedula);
                        if (incomingDirector != null)
                        {
                            directorHours = incomingDirector.HorasSemanales;
                        }

                        effectiveInvestigadores.Add(new InvestigadorDto
                        {
                            Nombre = activeDirector.IdUsuarioNavigation.Nombre,
                            Cedula = directorCedula,
                            Email = activeDirector.IdUsuarioNavigation.EmailInstitucional ?? activeDirector.IdUsuarioNavigation.IdSigafi ?? "",
                            Rol = "Director de Proyecto",
                            NivelAcademico = activeDirector.NivelAcademico,
                            Telefono = activeDirector.Telefono ?? string.Empty,
                            Activo = true,
                            HorasSemanales = directorHours,
                            FechaInicio = activeDirector.FechaInicio ?? DateTime.Now,
                            EsDirector = true
                        });
                    }
                }
            }

            var validationError = await _teamValidator.ValidateTeamAsync(project.IdProyecto, resolvedModalidad, effectiveInvestigadores);
            if (validationError != null)
            {
                return validationError;
            }

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                ProyectoDto? dto = null;
                if (!string.IsNullOrEmpty(project.MetadataCacesJson))
                {
                    try
                    {
                        var cleanedJson = Diitra.Infrastructure.Common.Documents.Engine.HandlebarsTemplateEngine.CleanAndNormalizeJson(project.MetadataCacesJson);
                        dto = System.Text.Json.JsonSerializer.Deserialize<ProyectoDto>(cleanedJson, ProyectoDto.DefaultDeserializerOptions);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Error al deserializar MetadataCacesJson en UpdateProjectTeamAsync para proyecto UUID: {Uuid}", uuid);
                        await transaction.RollbackAsync();
                        return new SyncResult
                        {
                            Success = false,
                            Message = "La metadata del proyecto presenta un formato JSON inválido y no puede actualizarse sin riesgo de pérdida de datos."
                        };
                    }
                }

                if (dto == null)
                {
                    dto = new ProyectoDto
                    {
                        Uuid = project.Uuid,
                        Titulo = project.Titulo,
                        Estado = project.Estado,
                        CodigoInstitucional = project.CodigoInstitucional
                    };
                }

                if (isAssociativeRequested)
                {
                    if (approvedGroup == null)
                    {
                        return new SyncResult { Success = false, Message = "No se pudo resolver el grupo aprobado." };
                    }

                    project.TieneGrupo = true;
                    project.IdGrupo = approvedGroup.IdGrupo;
                    project.ModalidadEquipo = "GRUPO";
                    dto.TieneGrupoInvestigacion = true;
                    dto.GrupoInvestigacion = approvedGroup.Nombre;
                    dto.GrupoInvestigacionUuid = approvedGroup.Uuid;
                    dto.GrupoInvestigacionNombre = approvedGroup.Nombre;
                    dto.GrupoInvestigacionTipo = "SI";
                    dto.ModalidadEquipo = "GRUPO";
                    dto.ModalidadProyecto = "GRUPO";
                    dto.Investigadores = effectiveInvestigadores;
                }
                else
                {
                    var nonGroupMod = resolvedModalidad == "INDIVIDUAL" ? "INDIVIDUAL" : "EQUIPO";
                    project.TieneGrupo = false;
                    project.IdGrupo = null;
                    project.ModalidadEquipo = nonGroupMod;
                    dto.TieneGrupoInvestigacion = false;
                    dto.GrupoInvestigacion = null;
                    dto.GrupoInvestigacionUuid = null;
                    dto.GrupoInvestigacionNombre = null;
                    dto.GrupoInvestigacionTipo = "NO";
                    dto.ModalidadEquipo = nonGroupMod;
                    dto.ModalidadProyecto = nonGroupMod;
                    dto.Investigadores = investigadores;
                }

                await SyncInvestigadoresAsync(project.IdProyecto, dto.Investigadores ?? new List<InvestigadorDto>(), isFromWizard: false);

                var principalCarrera = project.InvProyectosCarreras.FirstOrDefault(pc => pc.Modalidad == "PRINCIPAL")?.IdCarrera
                                       ?? project.InvProyectosCarreras.FirstOrDefault()?.IdCarrera;
                await SyncProjectCarrerasAsync(project.IdProyecto, principalCarrera, dto.Investigadores);

                var directorMember = dto.Investigadores?.FirstOrDefault(i => diitra_domain.Research.ResearchRoles.IsProjectDirector(i.Rol) || i.EsDirector == true);
                if (directorMember != null && !string.IsNullOrEmpty(directorMember.Nombre))
                {
                    dto.DirectorProyecto = directorMember.Nombre;
                }

                project.MetadataCacesJson = System.Text.Json.JsonSerializer.Serialize(dto);
                project.FechaModificacion = DateTime.Now;

                var docInstances = await _context.DocumentInstances
                    .Where(di => di.EntityUuid == project.Uuid)
                    .ToListAsync();

                foreach (var docInstance in docInstances)
                {
                    if (!string.IsNullOrEmpty(docInstance.DataSnapshotJson))
                    {
                        try
                        {
                            var options = new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true };
                            var snapshot = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, System.Text.Json.JsonElement>>(docInstance.DataSnapshotJson, options);
                            if (snapshot != null)
                            {
                                var merged = new Dictionary<string, object>();
                                foreach (var kvp in snapshot)
                                {
                                    merged[kvp.Key] = kvp.Value;
                                }
                                merged["Investigadores"] = dto.Investigadores ?? new List<InvestigadorDto>();
                                if (directorMember != null && !string.IsNullOrEmpty(directorMember.Nombre))
                                {
                                    merged["DirectorProyecto"] = directorMember.Nombre;
                                    merged["DirectorNombre"] = directorMember.Nombre;
                                }
                                merged["ModalidadEquipo"] = dto.ModalidadEquipo ?? (project.TieneGrupo == true ? "GRUPO" : "EQUIPO");
                                merged["ModalidadProyecto"] = dto.ModalidadEquipo ?? (project.TieneGrupo == true ? "GRUPO" : "EQUIPO");
                                merged["GrupoInvestigacionTipo"] = project.TieneGrupo == true ? "SI" : "NO";
                                merged["GrupoInvestigacionNombre"] = dto.GrupoInvestigacion ?? "";
                                merged["GrupoInvestigacionUuid"] = dto.GrupoInvestigacionUuid ?? "";
                                merged["TieneGrupoInvestigacion"] = project.TieneGrupo == true;

                                var newSnapshot = System.Text.Json.JsonSerializer.Serialize(merged);
                                docInstance.UpdateDataSnapshot(newSnapshot);
                            }
                        }
                        catch (Exception ex)
                        {
                            _logger.LogError(ex, "Error al sincronizar instantánea de documento desde UpdateProjectTeamAsync para proyecto UUID: {Uuid}", uuid);
                        }
                    }
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                string afterJson = System.Text.Json.JsonSerializer.Serialize(new
                {
                    Titulo = project.Titulo,
                    CodigoInstitucional = project.CodigoInstitucional,
                    TieneGrupo = project.TieneGrupo,
                    TotalInvestigadores = dto.Investigadores?.Count ?? 0,
                    FechaModificacion = project.FechaModificacion
                });

                await _auditService.LogActionAsync(null, "ACTUALIZAR_EQUIPO_PROYECTO", $"Equipo actualizado del proyecto \"{project.Titulo}\"", "PROYECTOS", beforeJson, afterJson);

                return new SyncResult { Success = true, Uuid = uuid };
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                _logger.LogError(ex, "Error al actualizar equipo del proyecto UUID: {Uuid}", uuid);
                return new SyncResult { Success = false, Message = $"Error interno al actualizar el equipo: {ex.Message}" };
            }
        }

        public async Task<SyncResult> TransferDirectorAsync(string uuid, TransferDirectorRequest request)
        {
            var project = await _context.InvProyectos
                .Include(p => p.InvProyectoParticipantes).ThenInclude(pp => pp.IdUsuarioNavigation)
                .FirstOrDefaultAsync(p => p.Uuid == uuid);

            if (project == null)
            {
                return new SyncResult { Success = false, Message = "Proyecto no encontrado." };
            }

            var currentDirectorForAudit = project.InvProyectoParticipantes
                .FirstOrDefault(pp => pp.EsDirector == true && pp.Activo != false && pp.TipoParticipante == "Docente");

            var beforeState = new
            {
                Titulo = project.Titulo,
                CodigoInstitucional = project.CodigoInstitucional,
                DirectorActual = currentDirectorForAudit?.IdUsuarioNavigation?.Nombre ?? "Sin director",
                Estado = project.Estado
            };
            string beforeJson = System.Text.Json.JsonSerializer.Serialize(beforeState);

            using var transaction = await _context.Database.BeginTransactionAsync();
            int? previousDirectorUserId = null;
            int? newDirectorUserId = null;
            try
            {
                var nuevoDirectorUser = await _authService.GetOrProvisionUserByCedulaAsync(request.NuevoDirectorCedula.Trim());
                if (nuevoDirectorUser == null)
                {
                    await transaction.RollbackAsync();
                    return new SyncResult { Success = false, Message = "No se pudo encontrar o registrar al nuevo director institucional." };
                }

                if (nuevoDirectorUser.TablaSigafi == "alumno")
                {
                    await transaction.RollbackAsync();
                    return new SyncResult { Success = false, Message = "Un estudiante no puede ser designado como Director de Proyecto. La dirección está reservada exclusivamente a docentes investigadores." };
                }

                var currentDirector = project.InvProyectoParticipantes
                    .FirstOrDefault(pp => pp.EsDirector == true && pp.Activo != false && pp.TipoParticipante == "Docente");

                if (currentDirector != null)
                {
                    previousDirectorUserId = currentDirector.IdUsuario;
                    currentDirector.Activo = false;
                    currentDirector.FechaFin = DateTime.Now;
                    currentDirector.MotivoCambio = $"Relevado por: {request.Motivo}";
                    currentDirector.EsDirector = false;
                }

                newDirectorUserId = nuevoDirectorUser.IdUsuario;

                var existingProf = project.InvProyectoParticipantes
                    .FirstOrDefault(pp => pp.IdUsuario == nuevoDirectorUser.IdUsuario && pp.TipoParticipante == "Docente");

                if (existingProf != null)
                {
                    existingProf.Rol = "Director de Proyecto";
                    existingProf.EsDirector = true;
                    existingProf.Activo = true;
                    existingProf.FechaInicio = DateTime.Now;
                    existingProf.FechaFin = null;
                    existingProf.MotivoCambio = null;
                }
                else
                {
                    var phone = await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, nuevoDirectorUser.IdSigafi, nuevoDirectorUser.TablaSigafi);
                    _context.InvProyectoParticipantes.Add(new InvProyectoParticipante
                    {
                        IdProyecto = project.IdProyecto,
                        IdUsuario = nuevoDirectorUser.IdUsuario,
                        TipoParticipante = "Docente",
                        Rol = "Director de Proyecto",
                        NivelAcademico = "Tercer Nivel",
                        Telefono = phone,
                        EsDirector = true,
                        Activo = true,
                        FechaInicio = DateTime.Now
                    });
                }

                var trazabilidad = new InvTrazabilidadProyecto
                {
                    Uuid = Guid.NewGuid().ToString(),
                    IdProyecto = project.IdProyecto,
                    IdUsuario = nuevoDirectorUser.IdUsuario,
                    EstadoAnterior = project.Estado,
                    EstadoNuevo = project.Estado,
                    Observacion = $"Cambio de Dirección: {request.Motivo}. {request.Descripcion}",
                    FechaTransicion = DateTime.Now
                };

                var ultimaTransicion = await _context.InvTrazabilidadProyectos
                    .Where(t => t.IdProyecto == project.IdProyecto)
                    .OrderByDescending(t => t.FechaTransicion)
                    .FirstOrDefaultAsync();

                trazabilidad.HashAnterior = ultimaTransicion?.HashActual;
                string dataToHash = $"{trazabilidad.Uuid}|{trazabilidad.IdProyecto}|{trazabilidad.EstadoNuevo}|{trazabilidad.HashAnterior}|{trazabilidad.FechaTransicion}";
                using (var sha256 = System.Security.Cryptography.SHA256.Create())
                {
                    byte[] bytes = sha256.ComputeHash(System.Text.Encoding.UTF8.GetBytes(dataToHash));
                    trazabilidad.HashActual = Convert.ToHexString(bytes).ToLower();
                }

                _context.InvTrazabilidadProyectos.Add(trazabilidad);

                await _context.SaveChangesAsync();

                ProyectoDto? dto = null;
                if (!string.IsNullOrEmpty(project.MetadataCacesJson))
                {
                    try
                    {
                        var cleanedJson = Diitra.Infrastructure.Common.Documents.Engine.HandlebarsTemplateEngine.CleanAndNormalizeJson(project.MetadataCacesJson);
                        dto = System.Text.Json.JsonSerializer.Deserialize<ProyectoDto>(cleanedJson, ProyectoDto.DefaultDeserializerOptions);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Error al deserializar MetadataCacesJson en TransferDirectorAsync para proyecto UUID: {Uuid}", uuid);
                        await transaction.RollbackAsync();
                        return new SyncResult
                        {
                            Success = false,
                            Message = "La metadata del proyecto presenta un formato JSON inválido y no puede actualizarse sin riesgo de pérdida de datos."
                        };
                    }
                }

                if (dto == null)
                {
                    dto = new ProyectoDto
                    {
                        Uuid = project.Uuid,
                        Titulo = project.Titulo,
                        Estado = project.Estado,
                        CodigoInstitucional = project.CodigoInstitucional
                    };
                }

                var updatedParticipants = await _context.InvProyectoParticipantes
                    .Include(pp => pp.IdUsuarioNavigation)
                    .Where(pp => pp.IdProyecto == project.IdProyecto)
                    .ToListAsync();

                var updatedProfs = updatedParticipants.Where(pp => pp.TipoParticipante == "Docente").ToList();
                var updatedAlums = updatedParticipants.Where(pp => pp.TipoParticipante == "Alumno").ToList();

                var profCedulas = updatedProfs.Select(pp => pp.IdUsuarioNavigation?.IdSigafi?.Trim() ?? "").Where(c => !string.IsNullOrEmpty(c)).ToList();
                var periodId = await _academicPeriodService.GetActivePeriodIdAsync();

                var estadosConCarga = await _teamSyncService.GetEstadosConCargaHorariaAsync();

                IReadOnlyDictionary<string, decimal> researchHoursByCedula = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
                var otherAssignedHours = new List<InvProyectoParticipante>();
                if (profCedulas.Any() && !string.IsNullOrEmpty(periodId))
                {
                    researchHoursByCedula = await _sigafiAcademicService.GetTeacherResearchHoursAsync(profCedulas, periodId);

                    var profUserIds = updatedProfs.Select(pp => pp.IdUsuario).Distinct().ToList();
                    otherAssignedHours = await _context.InvProyectoParticipantes
                        .Include(pp => pp.IdProyectoNavigation)
                        .Where(pp => pp.TipoParticipante == "Docente" &&
                                     profUserIds.Contains(pp.IdUsuario) &&
                                     pp.IdProyecto != project.IdProyecto &&
                                     pp.Activo != false &&
                                     estadosConCarga.Contains(pp.IdProyectoNavigation!.Estado))
                        .ToListAsync();
                }

                dto.Investigadores = updatedProfs.Select(pp => {
                    var cedula = pp.IdUsuarioNavigation?.IdSigafi?.Trim() ?? "";
                    var availableHours = researchHoursByCedula.GetValueOrDefault(cedula, 0m);
                    var assignedHours = otherAssignedHours.Where(o => o.IdUsuario == pp.IdUsuario).Sum(o => o.HorasSemanales ?? 0);
                    return new InvestigadorDto
                    {
                        Nombre = pp.IdUsuarioNavigation?.Nombre,
                        Cedula = pp.IdUsuarioNavigation?.IdSigafi,
                        Email = pp.IdUsuarioNavigation?.EmailInstitucional ?? pp.IdUsuarioNavigation?.IdSigafi ?? "",
                        Rol = pp.Rol,
                        NivelAcademico = pp.NivelAcademico,
                        Telefono = pp.Telefono,
                        Activo = pp.Activo ?? true,
                        FechaInicio = pp.FechaInicio,
                        FechaFin = pp.FechaFin,
                        MotivoCambio = pp.MotivoCambio,
                        HorasSemanales = pp.HorasSemanales,
                        HorasDisponibles = availableHours,
                        HorasAsignadas = assignedHours,
                        EsDirector = pp.EsDirector
                    };
                }).Concat(updatedAlums.Select(pa => new InvestigadorDto
                {
                    Nombre = pa.IdUsuarioNavigation?.Nombre,
                    Cedula = pa.IdUsuarioNavigation?.IdSigafi,
                    Email = pa.IdUsuarioNavigation?.EmailInstitucional ?? pa.IdUsuarioNavigation?.IdSigafi ?? "",
                    Rol = pa.Rol,
                    NivelAcademico = pa.NivelAcademico,
                    Telefono = pa.Telefono,
                    Activo = pa.Activo ?? true,
                    FechaInicio = pa.FechaInicio,
                    FechaFin = pa.FechaFin,
                    MotivoCambio = pa.MotivoCambio,
                    HorasSemanales = pa.HorasSemanales,
                    EsDirector = false
                })).ToList();

                dto.DirectorProyecto = nuevoDirectorUser.Nombre;
                project.MetadataCacesJson = System.Text.Json.JsonSerializer.Serialize(dto);
                project.FechaModificacion = DateTime.Now;

                var transferDocInstances = await _context.DocumentInstances
                    .Where(di => di.EntityUuid == project.Uuid)
                    .ToListAsync();
                foreach (var docInstance in transferDocInstances)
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
                            merged["DirectorProyecto"] = nuevoDirectorUser.Nombre ?? string.Empty;
                            merged["DirectorNombre"] = nuevoDirectorUser.Nombre ?? string.Empty;
                            docInstance.UpdateDataSnapshot(System.Text.Json.JsonSerializer.Serialize(merged));
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Error al sincronizar instantánea de documento desde TransferDirectorAsync para proyecto UUID: {Uuid}", uuid);
                    }
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                // Notificaciones únicamente después de confirmar la transacción en BD
                if (previousDirectorUserId.HasValue && previousDirectorUserId.Value != newDirectorUserId)
                {
                    await _notificationService.NotifyUserAsync(
                        previousDirectorUserId.Value,
                        "Relevo de Dirección de Proyecto",
                        $"Has sido relevado como director en el proyecto: {project.Titulo}. Motivo: {request.Motivo}",
                        "INVESTIGACION",
                        $"/proyectos/{project.Uuid}",
                        new Dictionary<string, string>
                        {
                            { "Proyecto", project.Titulo ?? "Sin título" },
                            { "Rol Anterior", "Director de Proyecto" },
                            { "Motivo del Relevo", request.Motivo },
                            { "Fecha de Cambio", DateTime.Now.ToString("dd/MM/yyyy HH:mm") }
                        }
                    );
                }

                if (newDirectorUserId.HasValue)
                {
                    await _notificationService.NotifyUserAsync(
                        newDirectorUserId.Value,
                        "Designación como Director de Proyecto",
                        $"Has sido designado como el nuevo Director del proyecto: {project.Titulo}",
                        "INVESTIGACION",
                        $"/proyectos/{project.Uuid}",
                        new Dictionary<string, string>
                        {
                            { "Proyecto", project.Titulo ?? "Sin título" },
                            { "Nuevo Rol", "Director de Proyecto" },
                            { "Motivo de Designación", request.Motivo },
                            { "Fecha de Designación", DateTime.Now.ToString("dd/MM/yyyy HH:mm") }
                        }
                    );
                }

                var afterState = new
                {
                    Titulo = project.Titulo,
                    CodigoInstitucional = project.CodigoInstitucional,
                    NuevoDirector = request.NuevoDirectorCedula,
                    Motivo = request.Motivo,
                    Estado = project.Estado
                };
                string afterJson = System.Text.Json.JsonSerializer.Serialize(afterState);

                await _auditService.LogActionAsync(nuevoDirectorUser.IdUsuario, "TRANSFERIR_DIRECCION", $"Transferencia de dirección del proyecto \"{project.Titulo}\"", "PROYECTOS", beforeJson, afterJson);

                return new SyncResult { Success = true, Uuid = uuid };
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                _logger.LogError(ex, "Error al transferir dirección del proyecto UUID: {Uuid}", uuid);
                return new SyncResult { Success = false, Message = $"Error al transferir dirección: {ex.Message}" };
            }
        }

        // ── DELEGACIÓN DE SUBSERVICIOS (FACHADA) ───────────────────────────────────

        public Task<SyncResult> CreateTeamChangeRequestAsync(string projectUuid, string requesterSigafiId, TeamChangeRequestDto request)
            => _teamChangeService.CreateTeamChangeRequestAsync(projectUuid, requesterSigafiId, request);

        public Task<List<TeamChangeRequestRecordDto>> GetTeamChangeRequestsAsync(string projectUuid)
            => _teamChangeService.GetTeamChangeRequestsAsync(projectUuid);

        public Task<SyncResult> ReviewTeamChangeRequestAsync(string projectUuid, string requestUuid, string reviewerSigafiId, TeamChangeReviewDto review)
            => _teamChangeService.ReviewTeamChangeRequestAsync(projectUuid, requestUuid, reviewerSigafiId, review);

        public Task SyncInvestigadoresAsync(int projectId, List<InvestigadorDto>? investigadores, bool isFromWizard = false)
            => _teamSyncService.SyncInvestigadoresAsync(projectId, investigadores, isFromWizard);

        public Task<List<InvestigadorDto>> BuildProjectInvestigadoresFromGroupAsync(int groupId, int projectId, List<InvestigadorDto>? incomingInvestigadores = null)
            => _teamSyncService.BuildProjectInvestigadoresFromGroupAsync(groupId, projectId, incomingInvestigadores);

        public Task SyncProjectCarrerasAsync(int projectId, int? idCarreraPrincipal, List<InvestigadorDto>? investigadores)
            => _teamSyncService.SyncProjectCarrerasAsync(projectId, idCarreraPrincipal, investigadores);
    }
}
