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
    public class ProjectTeamSyncService : IProjectTeamSyncService
    {
        private readonly DiitraContext _context;
        private readonly IAuthService _authService;
        private readonly INotificationService _notificationService;
        private readonly ILogger<ProjectTeamSyncService> _logger;
        private readonly ISigafiAcademicService _sigafiAcademicService;

        public ProjectTeamSyncService(
            DiitraContext context,
            IAuthService authService,
            INotificationService notificationService,
            ILogger<ProjectTeamSyncService> logger,
            ISigafiAcademicService? sigafiAcademicService = null)
        {
            _context = context;
            _authService = authService;
            _notificationService = notificationService;
            _logger = logger;
            _sigafiAcademicService = sigafiAcademicService ?? new SigafiAcademicService(context);
        }

        public async Task<InvGrupoInvestigacion?> ResolveApprovedGroupAsync(string? groupUuid)
        {
            return await ProjectHelper.ResolveApprovedGroupAsync(_context, groupUuid);
        }

        public async Task SyncInvestigadoresAsync(int projectId, List<InvestigadorDto>? investigadores, bool isFromWizard = false)
        {
            if (investigadores == null) return;

            var currentParticipants = await _context.InvProyectoParticipantes
                .Include(pp => pp.IdUsuarioNavigation)
                .Where(p => p.IdProyecto == projectId)
                .ToListAsync();

            var currentProfs = currentParticipants.Where(pp => pp.TipoParticipante == "Docente").ToList();
            var currentAlums = currentParticipants.Where(pp => pp.TipoParticipante == "Alumno").ToList();

            var activeCedulas = investigadores
                .Where(i => !string.IsNullOrEmpty(i.Cedula) && i.Activo != false)
                .Select(i => i.Cedula!.Trim())
                .ToHashSet();

            // Desactivar docentes o alumnos que ya no formen parte de la nómina activa enviada
            if (!isFromWizard || activeCedulas.Count > 0)
            {
                foreach (var prof in currentProfs)
                {
                    var cedula = prof.IdUsuarioNavigation?.IdSigafi?.Trim();
                    if (cedula != null && prof.Activo != false && !activeCedulas.Contains(cedula))
                    {
                        prof.Activo = false;
                        prof.FechaFin = DateTime.Now;
                        prof.MotivoCambio = isFromWizard ? "Retirado del protocolo" : "Retirado del equipo";
                        prof.EsDirector = false;
                    }
                }

                foreach (var alum in currentAlums)
                {
                    var cedula = alum.IdUsuarioNavigation?.IdSigafi?.Trim();
                    if (cedula != null && alum.Activo != false && !activeCedulas.Contains(cedula))
                    {
                        alum.Activo = false;
                        alum.FechaFin = DateTime.Now;
                        alum.MotivoCambio = isFromWizard ? "Retirado del protocolo" : "Retirado del equipo";
                    }
                }
            }

            // Regla Institucional CACES: Si existen integrantes activos pero ninguno tiene asignado el rol de Director,
            // se asigna automáticamente la dirección al primer DOCENTE elegible (nunca a un estudiante).
            var activeInvestigadores = investigadores.Where(i => i.Activo != false && !string.IsNullOrEmpty(i.Cedula)).ToList();
            if (activeInvestigadores.Count > 0 && !activeInvestigadores.Any(i => diitra_domain.Research.ResearchRoles.IsProjectDirector(i.Rol) || i.EsDirector == true))
            {
                var candidate = activeInvestigadores.FirstOrDefault(i =>
                    !string.Equals(i.NivelAcademico, "Pregrado", StringComparison.OrdinalIgnoreCase) &&
                    !diitra_domain.Research.ResearchRoles.IsStudentRole(i.Rol));

                if (candidate != null)
                {
                    candidate.Rol = diitra_domain.Research.ResearchRoles.Project.Director;
                    candidate.EsDirector = true;
                }
            }

            var investigatorsToNotify = new List<InvestigadorDto>();
            bool hasAssignedDirector = false;

            foreach (var inv in investigadores)
            {
                if (string.IsNullOrEmpty(inv.Cedula)) continue;

                var cedulaTrim = inv.Cedula.Trim();
                var persona = await _authService.GetOrProvisionUserByCedulaAsync(cedulaTrim);
                if (persona == null) continue;

                if (persona.TablaSigafi == "alumno")
                {
                    // Regla Institucional: Un estudiante nunca puede ser Director ni consumir el cupo de Director
                    if (inv.EsDirector == true || diitra_domain.Research.ResearchRoles.IsProjectDirector(inv.Rol))
                    {
                        inv.EsDirector = false;
                        inv.Rol = diitra_domain.Research.ResearchRoles.Project.Semillerista;
                    }
                    var existingAlum = currentAlums.FirstOrDefault(pa => pa.IdUsuario == persona.IdUsuario);
                    if (existingAlum != null)
                    {
                        if (isFromWizard)
                        {
                            existingAlum.Telefono = inv.Telefono;
                            existingAlum.HorasSemanales = inv.HorasSemanales;
                            if (!string.IsNullOrWhiteSpace(inv.Rol))
                            {
                                existingAlum.Rol = ProjectHelper.NormalizeRole(inv.Rol, "ESTUDIANTE");
                            }
                            if (!string.IsNullOrWhiteSpace(inv.NivelAcademico))
                            {
                                existingAlum.NivelAcademico = inv.NivelAcademico;
                            }
                            if (existingAlum.Activo == false)
                            {
                                existingAlum.Activo = true;
                                existingAlum.FechaInicio = DateTime.Now;
                                existingAlum.FechaFin = null;
                                existingAlum.MotivoCambio = null;
                            }
                        }
                        else
                        {
                            bool wasActive = existingAlum.Activo != false;
                            string oldRol = existingAlum.Rol ?? "";
                            string newRol = ProjectHelper.NormalizeRole(inv.Rol, "ESTUDIANTE");

                            existingAlum.Rol = newRol;
                            existingAlum.NivelAcademico = inv.NivelAcademico;
                            existingAlum.Telefono = inv.Telefono;
                            existingAlum.HorasSemanales = inv.HorasSemanales;

                            bool nowActive = true;
                            if (inv.Activo == false)
                            {
                                nowActive = false;
                                if (existingAlum.Activo != false)
                                {
                                    existingAlum.Activo = false;
                                    existingAlum.FechaFin = DateTime.Now;
                                    existingAlum.MotivoCambio = "Retirado del equipo";
                                }
                            }
                            else
                            {
                                if (existingAlum.Activo == false)
                                {
                                    existingAlum.Activo = true;
                                    existingAlum.FechaInicio = DateTime.Now;
                                    existingAlum.FechaFin = null;
                                    existingAlum.MotivoCambio = null;
                                }
                            }

                            if (nowActive && (!wasActive || !string.Equals(oldRol, newRol, StringComparison.OrdinalIgnoreCase)))
                            {
                                investigatorsToNotify.Add(inv);
                            }
                        }
                    }
                    else
                    {
                        _context.InvProyectoParticipantes.Add(new InvProyectoParticipante
                        {
                            IdProyecto = projectId,
                            IdUsuario = persona.IdUsuario,
                            TipoParticipante = "Alumno",
                            Rol = ProjectHelper.NormalizeRole(inv.Rol, "ESTUDIANTE"),
                            NivelAcademico = inv.NivelAcademico,
                            Telefono = !string.IsNullOrEmpty(inv.Telefono) ? inv.Telefono : await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, persona.IdSigafi, persona.TablaSigafi),
                            HorasSemanales = inv.HorasSemanales,
                            Activo = inv.Activo ?? true,
                            EsDirector = false,
                            FechaInicio = DateTime.Now,
                            FechaFin = inv.Activo == false ? DateTime.Now : null,
                            MotivoCambio = inv.Activo == false ? "Retirado del equipo" : null
                        });

                        if (inv.Activo != false)
                        {
                            investigatorsToNotify.Add(inv);
                        }
                    }
                }
                else
                {
                    bool esDirector = inv.Activo != false && (inv.EsDirector == true || diitra_domain.Research.ResearchRoles.IsProjectDirector(inv.Rol));
                    if (esDirector)
                    {
                        if (!hasAssignedDirector)
                        {
                            hasAssignedDirector = true;
                        }
                        else
                        {
                            // Regla Institucional CACES: Solo puede existir un único Director de Proyecto en el equipo
                            esDirector = false;
                            inv.Rol = diitra_domain.Research.ResearchRoles.Project.CoInvestigador;
                            inv.EsDirector = false;
                        }
                    }

                    var existingProf = currentProfs.FirstOrDefault(pp => pp.IdUsuario == persona.IdUsuario);
                    if (existingProf != null)
                    {
                        if (isFromWizard)
                        {
                            existingProf.Telefono = inv.Telefono;
                            existingProf.HorasSemanales = inv.HorasSemanales;
                            if (!string.IsNullOrWhiteSpace(inv.Rol))
                            {
                                existingProf.Rol = ProjectHelper.NormalizeRole(inv.Rol, "DOCENTE");
                                existingProf.EsDirector = esDirector;
                            }
                            if (!string.IsNullOrWhiteSpace(inv.NivelAcademico))
                            {
                                existingProf.NivelAcademico = inv.NivelAcademico;
                            }
                            if (existingProf.Activo == false)
                            {
                                existingProf.Activo = true;
                                existingProf.FechaInicio = DateTime.Now;
                                existingProf.FechaFin = null;
                                existingProf.MotivoCambio = null;
                            }
                        }
                        else
                        {
                            bool wasActive = existingProf.Activo != false;
                            string oldRol = existingProf.Rol ?? "";
                            string newRol = ProjectHelper.NormalizeRole(inv.Rol, "DOCENTE");

                            existingProf.Rol = newRol;
                            existingProf.NivelAcademico = inv.NivelAcademico;
                            existingProf.Telefono = inv.Telefono;
                            existingProf.EsDirector = esDirector;
                            existingProf.HorasSemanales = inv.HorasSemanales;

                            bool nowActive = true;
                            if (inv.Activo == false)
                            {
                                nowActive = false;
                                if (existingProf.Activo != false)
                                {
                                    existingProf.Activo = false;
                                    existingProf.FechaFin = DateTime.Now;
                                    existingProf.MotivoCambio = "Retirado del equipo";
                                    existingProf.EsDirector = false;
                                }
                            }
                            else
                            {
                                if (existingProf.Activo == false)
                                {
                                    existingProf.Activo = true;
                                    existingProf.FechaInicio = DateTime.Now;
                                    existingProf.FechaFin = null;
                                    existingProf.MotivoCambio = null;
                                }
                            }

                            if (nowActive && (!wasActive || !string.Equals(oldRol, newRol, StringComparison.OrdinalIgnoreCase)))
                            {
                                investigatorsToNotify.Add(inv);
                            }
                        }
                    }
                    else
                    {
                        _context.InvProyectoParticipantes.Add(new InvProyectoParticipante
                        {
                            IdProyecto = projectId,
                            IdUsuario = persona.IdUsuario,
                            TipoParticipante = "Docente",
                            Rol = ProjectHelper.NormalizeRole(inv.Rol, "DOCENTE"),
                            NivelAcademico = inv.NivelAcademico,
                            Telefono = !string.IsNullOrEmpty(inv.Telefono) ? inv.Telefono : await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, persona.IdSigafi, persona.TablaSigafi),
                            EsDirector = esDirector,
                            HorasSemanales = inv.HorasSemanales,
                            Activo = inv.Activo ?? true,
                            FechaInicio = DateTime.Now,
                            FechaFin = inv.Activo == false ? DateTime.Now : null,
                            MotivoCambio = inv.Activo == false ? "Retirado del equipo" : null
                        });

                        if (inv.Activo != false)
                        {
                            investigatorsToNotify.Add(inv);
                        }
                    }
                }
            }

            if (investigatorsToNotify.Count > 0)
            {
                await NotifyInvestigadoresAsync(projectId, investigatorsToNotify);
            }
        }

        public async Task<List<InvestigadorDto>> BuildProjectInvestigadoresFromGroupAsync(int groupId, int projectId, List<InvestigadorDto>? incomingInvestigadores = null)
        {
            var groupMembers = await _context.InvGruposMiembros
                .Include(m => m.IdUsuarioNavigation)
                .Where(m => m.IdGrupo == groupId && m.Activo != false && m.IdUsuarioNavigation != null && !string.IsNullOrEmpty(m.IdUsuarioNavigation.IdSigafi))
                .ToListAsync();

            var group = await _context.InvGruposInvestigacion
                .Include(g => g.IdCoordinadorNavigation)
                .FirstOrDefaultAsync(g => g.IdGrupo == groupId);

            var participantes = new List<InvestigadorDto>();

            if (group?.IdCoordinadorNavigation != null && !string.IsNullOrEmpty(group.IdCoordinadorNavigation.IdSigafi))
            {
                var coordSigafi = group.IdCoordinadorNavigation.IdSigafi.Trim();
                var phone = await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, coordSigafi, group.IdCoordinadorNavigation.TablaSigafi);
                
                decimal? coordHours = 0;
                var coordIncoming = incomingInvestigadores?.FirstOrDefault(i => !string.IsNullOrEmpty(i.Cedula) && i.Cedula.Trim() == coordSigafi);
                if (coordIncoming != null)
                {
                    coordHours = coordIncoming.HorasSemanales;
                }

                var existingProjectDirector = await _context.InvProyectoParticipantes
                    .AnyAsync(pp => pp.IdProyecto == projectId && pp.EsDirector == true && pp.Activo != false);

                var coordRole = diitra_domain.Research.ResearchRoles.MapGroupRoleToProjectRole(
                    diitra_domain.Research.ResearchRoles.Group.Coordinador,
                    "DOCENTE",
                    existingProjectDirector);

                participantes.Add(new InvestigadorDto
                {
                    Nombre = group.IdCoordinadorNavigation.Nombre,
                    Cedula = coordSigafi,
                    Email = group.IdCoordinadorNavigation.EmailInstitucional ?? group.IdCoordinadorNavigation.IdSigafi ?? "",
                    Rol = coordRole,
                    NivelAcademico = "Tercer Nivel",
                    Telefono = phone,
                    Carrera = coordIncoming?.Carrera,
                    Activo = true,
                    HorasSemanales = coordHours,
                    FechaInicio = DateTime.Now,
                    EsDirector = coordRole == diitra_domain.Research.ResearchRoles.Project.Director
                });
            }

            foreach (var m in groupMembers)
            {
                var user = m.IdUsuarioNavigation!;
                var sigafiId = user.IdSigafi!.Trim();

                if (participantes.Any(p => p.Cedula == sigafiId)) continue;

                var phone = await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, sigafiId, user.TablaSigafi);
                decimal? memberHours = 0;
                var memberIncoming = incomingInvestigadores?.FirstOrDefault(i => !string.IsNullOrEmpty(i.Cedula) && i.Cedula.Trim() == sigafiId);
                if (memberIncoming != null)
                {
                    memberHours = memberIncoming.HorasSemanales;
                }

                var memberTipo = user.TablaSigafi == "alumno" ? "ESTUDIANTE" : "DOCENTE";
                var mappedRole = diitra_domain.Research.ResearchRoles.MapGroupRoleToProjectRole(m.Rol, memberTipo, true);

                participantes.Add(new InvestigadorDto
                {
                    Nombre = user.Nombre,
                    Cedula = sigafiId,
                    Email = user.EmailInstitucional ?? user.IdSigafi ?? "",
                    Rol = mappedRole,
                    NivelAcademico = user.TablaSigafi == "alumno" ? "Pregrado" : "Tercer Nivel",
                    Telefono = phone,
                    Carrera = memberIncoming?.Carrera,
                    Activo = true,
                    HorasSemanales = memberHours,
                    FechaInicio = DateTime.Now,
                    EsDirector = false
                });
            }

            // Resolver carreras en lote para docentes del grupo sin carrera asignada (preservando carreras participantes)
            var activePeriod = await new AcademicPeriodService(_context).GetActivePeriodAsync();
            if (activePeriod != null && participantes.Any(p => string.IsNullOrWhiteSpace(p.Carrera) && !string.IsNullOrWhiteSpace(p.Cedula)))
            {
                var missingCedulas = participantes
                    .Where(p => string.IsNullOrWhiteSpace(p.Carrera) && !string.IsNullOrWhiteSpace(p.Cedula))
                    .Select(p => p.Cedula!.Trim())
                    .Distinct()
                    .ToList();

                var teacherCareers = await _sigafiAcademicService.GetTeacherCareersAsync(missingCedulas, activePeriod.IdPeriodo);
                foreach (var p in participantes.Where(x => string.IsNullOrWhiteSpace(x.Carrera) && !string.IsNullOrWhiteSpace(x.Cedula)))
                {
                    var ced = p.Cedula!.Trim();
                    var careers = teacherCareers
                        .Where(tc => tc.IdProfesor.Equals(ced, StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(tc.NombreCarrera))
                        .Select(tc => tc.NombreCarrera)
                        .Distinct()
                        .ToList();
                    if (careers.Count > 0)
                    {
                        p.Carrera = string.Join(", ", careers);
                    }
                }
            }

            return participantes
                .Where(i => !string.IsNullOrWhiteSpace(i.Cedula))
                .GroupBy(i => i.Cedula!.Trim())
                .ToDictionary(g => g.Key, g => g.First())
                .Values.ToList();
        }

        public async Task SyncProjectCarrerasAsync(int projectId, int? idCarreraPrincipal, List<InvestigadorDto>? investigadores)
        {
            var currentCarreras = await _context.InvProyectosCarreras.Where(pc => pc.IdProyecto == projectId).ToListAsync();
            _context.InvProyectosCarreras.RemoveRange(currentCarreras);

            if (idCarreraPrincipal.HasValue && idCarreraPrincipal.Value > 0)
            {
                _context.InvProyectosCarreras.Add(new InvProyectoCarrera
                {
                    IdProyecto = projectId,
                    IdCarrera = idCarreraPrincipal.Value,
                    Modalidad = "PRINCIPAL"
                });
            }

            if (investigadores != null && investigadores.Any())
            {
                var allCarreras = await _context.Carreras.AsNoTracking().ToListAsync();
                var addedCarrerasIds = new HashSet<int>();
                if (idCarreraPrincipal.HasValue)
                {
                    addedCarrerasIds.Add(idCarreraPrincipal.Value);
                }

                foreach (var inv in investigadores)
                {
                    if (inv.Activo == false) continue;
                    if (string.IsNullOrWhiteSpace(inv.Carrera)) continue;

                    var carreraNombres = inv.Carrera.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries)
                                                   .Select(c => c.Trim().ToLower())
                                                   .ToList();

                    foreach (var cName in carreraNombres)
                    {
                        var matchedCarrera = allCarreras.FirstOrDefault(c =>
                            c.Carrera1 != null && c.Carrera1.Trim().ToLower() == cName);

                        if (matchedCarrera != null && !addedCarrerasIds.Contains(matchedCarrera.IdCarrera))
                        {
                            addedCarrerasIds.Add(matchedCarrera.IdCarrera);
                            _context.InvProyectosCarreras.Add(new InvProyectoCarrera
                            {
                                IdProyecto = projectId,
                                IdCarrera = matchedCarrera.IdCarrera,
                                Modalidad = "PARTICIPANTE"
                            });
                        }
                    }
                }
            }
        }

        public Task<int> GetResearchSubcatIdAsync() =>
            _sigafiAcademicService.GetResearchSubcategoryIdAsync();

        public async Task<List<string>> GetEstadosConCargaHorariaAsync()
        {
            var list = await _context.InvConfigWorkflows
                .Where(w => w.Activo && w.ContabilizaCargaHoraria)
                .Select(w => w.EstadoDestino)
                .Distinct()
                .ToListAsync();
            if (list == null || !list.Any())
            {
                list = new List<string> { "Enviado", "En Revisión", "Aprobado", "En Ejecución" };
            }
            return list;
        }

        private async Task NotifyInvestigadoresAsync(int projectId, List<InvestigadorDto> investigadores)
        {
            var project = await _context.InvProyectos.FindAsync(projectId);
            if (project == null) return;

            var cedulas = investigadores
                .Where(i => !string.IsNullOrEmpty(i.Cedula))
                .Select(i => i.Cedula!.Trim())
                .Distinct()
                .ToList();

            if (cedulas.Count == 0) return;

            var personas = await _context.Users
                .Where(u => u.IdSigafi != null && cedulas.Contains(u.IdSigafi))
                .ToListAsync();

            var personasDict = personas
                .Where(p => p.IdSigafi != null)
                .ToDictionary(p => p.IdSigafi!, p => p);

            foreach (var inv in investigadores)
            {
                if (string.IsNullOrEmpty(inv.Cedula)) continue;
                var cedulaTrim = inv.Cedula.Trim();

                if (personasDict.TryGetValue(cedulaTrim, out var persona))
                {
                    await _notificationService.NotifyUserAsync(
                        persona.IdUsuario,
                        "Actualización de Proyecto",
                        $"Se han sincronizado tus datos en el proyecto: {project.Titulo}",
                        "INVESTIGACION",
                        $"/proyectos/{project.Uuid}",
                        new Dictionary<string, string>
                        {
                            { "Proyecto", project.Titulo ?? "Sin título" },
                            { "Rol Asignado", inv.Rol ?? "Investigador" },
                            { "Fecha Sincronización", DateTime.Now.ToString("dd/MM/yyyy HH:mm") }
                        }
                    );
                }
            }
        }
    }
}
