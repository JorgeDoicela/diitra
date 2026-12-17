using System;
using System.Linq;
using System.Threading.Tasks;
using System.Collections.Generic;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;

namespace diitra_infrastructure.Research.Subservices
{
    public class ProjectWizardClassificationSubservice : IProjectWizardClassificationSubservice
    {
        private readonly DiitraContext _context;
        private readonly IProjectTeamService _teamService;
        private readonly IProjectTeamValidator? _teamValidator;

        public ProjectWizardClassificationSubservice(
            DiitraContext context,
            IProjectTeamService teamService,
            IProjectTeamValidator? teamValidator = null)
        {
            _context = context;
            _teamService = teamService;
            _teamValidator = teamValidator;
        }

        public async Task<SyncResult?> SyncResearchGroupAndAssociativeAsync(InvProyecto project, ProyectoDto dto)
        {
            bool isAssociative = dto.TieneGrupoInvestigacion == true ||
                                 dto.GrupoInvestigacionTipo == "SI" ||
                                 dto.GrupoInvestigacionTipo == "si";

            if (isAssociative)
            {
                var groupUuid = dto.GrupoInvestigacionUuid ?? dto.GrupoInvestigacion ?? dto.GrupoInvestigacionNombre;
                if (string.IsNullOrWhiteSpace(groupUuid))
                {
                    return new SyncResult
                    {
                        Success = false,
                        Message = "Para proyectos asociativos debe seleccionar un grupo de investigación aprobado."
                    };
                }

                var approvedGroup = await ProjectHelper.ResolveApprovedGroupAsync(_context, groupUuid);
                if (approvedGroup == null)
                {
                    return new SyncResult
                    {
                        Success = false,
                        Message = "El grupo seleccionado no existe o no está aprobado/activo."
                    };
                }

                project.TieneGrupo = true;
                project.IdGrupo = approvedGroup.IdGrupo;
                project.ModalidadEquipo = "GRUPO";
                dto.GrupoInvestigacion = approvedGroup.Nombre;
                dto.GrupoInvestigacionUuid = approvedGroup.Uuid;
                dto.TieneGrupoInvestigacion = true;
                dto.GrupoInvestigacionTipo = "SI";
                dto.GrupoInvestigacionNombre = approvedGroup.Nombre;
                dto.ModalidadEquipo = "GRUPO";
                dto.ModalidadProyecto = "GRUPO";

                dto.Investigadores = await _teamService.BuildProjectInvestigadoresFromGroupAsync(approvedGroup.IdGrupo, project.IdProyecto, dto.Investigadores);
            }
            else
            {
                project.TieneGrupo = false;
                project.IdGrupo = null;
                dto.GrupoInvestigacion = null;
                dto.GrupoInvestigacionUuid = null;
                dto.TieneGrupoInvestigacion = false;
                dto.GrupoInvestigacionTipo = "NO";
                dto.GrupoInvestigacionNombre = null;
                var activeCount = (dto.Investigadores ?? new List<InvestigadorDto>())
                    .Count(i => i.Activo != false && !string.IsNullOrWhiteSpace(i.Cedula));
                var requestedMod = !string.IsNullOrWhiteSpace(dto.ModalidadEquipo) ? dto.ModalidadEquipo : dto.ModalidadProyecto;
                var resolvedMod = (string.IsNullOrWhiteSpace(requestedMod) || requestedMod.Equals("GRUPO", StringComparison.OrdinalIgnoreCase))
                    ? (activeCount > 1 ? "EQUIPO" : "INDIVIDUAL")
                    : requestedMod.Trim().ToUpperInvariant();
                project.ModalidadEquipo = resolvedMod;
                dto.ModalidadEquipo = resolvedMod;
                dto.ModalidadProyecto = resolvedMod;
            }

            if (_teamValidator != null && dto.Investigadores != null && dto.Investigadores.Any(i => i.Activo != false && !string.IsNullOrWhiteSpace(i.Cedula)))
            {
                var validationError = await _teamValidator.ValidateTeamAsync(
                    project.IdProyecto,
                    dto.ModalidadProyecto ?? (project.TieneGrupo == true ? "GRUPO" : "EQUIPO"),
                    dto.Investigadores);
                if (validationError != null)
                {
                    return validationError;
                }
            }

            return null;
        }

        public async Task<SyncResult?> SyncConvocatoriaAndObjectivesPndAsync(InvProyecto project, ProyectoDto dto)
        {
            if (dto.IdConvocatoria.HasValue && dto.IdConvocatoria.Value > 0)
            {
                if (project.IdConvocatoria != dto.IdConvocatoria.Value)
                {
                    var conv = await _context.InvConvocatorias.FirstOrDefaultAsync(c => c.IdConvocatoria == dto.IdConvocatoria.Value);
                    if (conv != null)
                    {
                        var today = DateOnly.FromDateTime(DateTime.Today);
                        if (conv.FechaCierre < today)
                        {
                            return new SyncResult
                            {
                                Success = false,
                                Message = $"La convocatoria \"{conv.Titulo}\" cerró el {conv.FechaCierre:dd/MM/yyyy} y no acepta nuevas postulaciones."
                            };
                        }
                    }
                }
                project.IdConvocatoria = dto.IdConvocatoria.Value;
            }
            else
            {
                project.IdConvocatoria = null;
            }

            project.IdObjetivoPnd = (dto.IdObjetivoPnd.HasValue && dto.IdObjetivoPnd.Value > 0) ? dto.IdObjetivoPnd.Value : null;
            return null;
        }

        public async Task SyncProgramAndTypesAsync(InvProyecto project, ProyectoDto dto)
        {
            // Sincronización de Programa
            if (!string.IsNullOrEmpty(dto.Programa))
            {
                var prog = await _context.InvProgramas.FirstOrDefaultAsync(pr => pr.Nombre == dto.Programa && pr.Activo == true);
                if (prog != null)
                {
                    project.IdPrograma = prog.IdPrograma;
                }
            }
            else
            {
                project.IdPrograma = null;
            }

            // Sincronización de Tipo de Investigación
            if (!string.IsNullOrEmpty(dto.TipoInvestigacion))
            {
                var searchName = dto.TipoInvestigacion.Trim().ToUpper()
                    .Replace("Á", "A")
                    .Replace("É", "E")
                    .Replace("Í", "I")
                    .Replace("Ó", "O")
                    .Replace("Ú", "U");

                var tip = await _context.InvTiposInvestigacion.FirstOrDefaultAsync(t => 
                    (t.Nombre.ToUpper() == searchName || 
                     t.Nombre.ToUpper().Replace("Á", "A").Replace("É", "E").Replace("Í", "I").Replace("Ó", "O").Replace("Ú", "U") == searchName) && 
                    t.Activo == true);

                if (tip == null)
                {
                    if (searchName.Contains("BASICA"))
                    {
                        tip = await _context.InvTiposInvestigacion.FirstOrDefaultAsync(t => 
                            (t.Nombre.ToUpper().Contains("BASICA") || t.Nombre.ToUpper().Contains("BÁSICA")) && t.Activo == true);
                    }
                    else if (searchName.Contains("EXPERIMENTAL"))
                    {
                        tip = await _context.InvTiposInvestigacion.FirstOrDefaultAsync(t => 
                            t.Nombre.ToUpper().Contains("EXPERIMENTAL") && t.Activo == true);
                    }
                }

                if (tip != null)
                {
                    project.IdTipo = tip.IdTipo;
                }
            }
            else
            {
                project.IdTipo = null;
            }

            // Sincronización de Sublínea
            if (!string.IsNullOrEmpty(dto.SublineaInvestigacion))
            {
                var sub = await _context.InvSublineas.FirstOrDefaultAsync(s => s.Nombre == dto.SublineaInvestigacion && s.Activo == true);
                if (sub != null)
                {
                    project.IdSublinea = sub.IdSublinea;
                }
            }
            else
            {
                project.IdSublinea = null;
            }

            // Entidad Aliada & TRL
            project.IdEntidadAliada = (dto.IdEntidadAliada.HasValue && dto.IdEntidadAliada.Value > 0) ? dto.IdEntidadAliada.Value : null;
            project.TrlInicial = (sbyte?)(dto.TrlInicial ?? 1);
            project.TrlActual = (sbyte?)(dto.TrlActual ?? 1);
            project.TrlMeta = (sbyte?)(dto.TrlMeta ?? 1);

            project.MetadataCacesJson = System.Text.Json.JsonSerializer.Serialize(dto);
            project.FechaModificacion = DateTime.Now;
        }

        public async Task SyncAcademicDomainAndCareersAsync(InvProyecto project, ProyectoDto dto)
        {
            // Dominio Académico
            var oldDominios = _context.InvProyectosDominios.Where(pd => pd.IdProyecto == project.IdProyecto);
            _context.InvProyectosDominios.RemoveRange(oldDominios);

            if (!string.IsNullOrEmpty(dto.Dominio))
            {
                var dom = await _context.InvDominios.FirstOrDefaultAsync(d => d.Nombre == dto.Dominio && d.Activo == true);
                if (dom != null)
                {
                    _context.InvProyectosDominios.Add(new InvProyectoDominio
                    {
                        IdProyecto = project.IdProyecto,
                        IdDominio = dom.IdDominio
                    });
                }
            }

            // Carreras
            await _teamService.SyncProjectCarrerasAsync(project.IdProyecto, dto.IdCarrera, dto.Investigadores);
        }

        public async Task SyncGroupMembersAndCreatorAsync(InvProyecto project, ProyectoDto dto, string? creatorUserIdRef, bool isOversightUser)
        {
            // Sincronización de Equipo (los miembros de grupo formal ya fueron resueltos y mapeados en SyncResearchGroupAndAssociativeAsync)
            if (dto.Investigadores != null && dto.Investigadores.Count > 0)
            {
                await _teamService.SyncInvestigadoresAsync(project.IdProyecto, dto.Investigadores, isFromWizard: true);
            }

            // Auto-vincular al creador como Director:
            // - Siempre para investigadores regulares (!isOversightUser).
            // - También para Admin/SuperAdmin cuando crea su propio proyecto (CreadoComoInvestigador == true o proyecto recién creado sin participantes),
            //   evitando agregarlo accidentalmente al editar proyectos de terceros en modo gestión.
            if (!string.IsNullOrEmpty(creatorUserIdRef))
            {
                var internalUser = await _context.Users.FirstOrDefaultAsync(u => u.IdSigafi == creatorUserIdRef);
                var hasAnyParticipants = await _context.InvProyectoParticipantes
                    .AnyAsync(pp => pp.IdProyecto == project.IdProyecto && pp.Activo != false);
                var shouldAutoLinkCreator = internalUser != null && (!isOversightUser || dto.CreadoComoInvestigador == true || !hasAnyParticipants);

                if (shouldAutoLinkCreator && internalUser != null)
                {
                    var isLinked = await _context.InvProyectoParticipantes.AnyAsync(pp => pp.IdProyecto == project.IdProyecto && pp.IdUsuario == internalUser.IdUsuario);

                    if (!isLinked)
                    {
                        var phone = await ProjectHelper.GetUserPhoneFromCatalogAsync(_context, internalUser.IdSigafi, internalUser.TablaSigafi);
                        if (internalUser.TablaSigafi == "alumno")
                        {
                            _context.InvProyectoParticipantes.Add(new InvProyectoParticipante
                            {
                                IdProyecto = project.IdProyecto,
                                IdUsuario = internalUser.IdUsuario,
                                TipoParticipante = "Alumno",
                                Rol = "Semillerista",
                                NivelAcademico = "Pregrado",
                                Telefono = phone,
                                EsDirector = false,
                                Activo = true,
                                FechaInicio = DateTime.Now
                            });
                        }
                        else
                        {
                            var alreadyHasDirector = await _context.InvProyectoParticipantes
                                .AnyAsync(pp => pp.IdProyecto == project.IdProyecto && pp.EsDirector == true && pp.Activo != false)
                                || _context.InvProyectoParticipantes.Local.Any(pp => pp.IdProyecto == project.IdProyecto && pp.EsDirector == true && pp.Activo != false);

                            _context.InvProyectoParticipantes.Add(new InvProyectoParticipante
                            {
                                IdProyecto = project.IdProyecto,
                                IdUsuario = internalUser.IdUsuario,
                                TipoParticipante = "Docente",
                                Rol = alreadyHasDirector ? "Co-Investigador" : "Director de Proyecto",
                                NivelAcademico = "Tercer Nivel",
                                Telefono = phone,
                                EsDirector = !alreadyHasDirector,
                                Activo = true,
                                FechaInicio = DateTime.Now
                            });
                        }
                    }
                }
            }
        }
    }
}
