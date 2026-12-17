using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_infrastructure.data.models;

namespace diitra_infrastructure.Research
{
    public class ProjectScheduleService : IProjectScheduleService
    {
        private readonly DiitraContext _context;
        private readonly IProjectOrchestrator _projectOrchestrator;
        private readonly ILogger<ProjectScheduleService> _logger;

        private static readonly HashSet<string> EstadosEditables = new(StringComparer.OrdinalIgnoreCase)
        {
            "Borrador",
            "En Corrección",
            "Prepropuesta",
            "Prepropuesta Rechazada",
            "En Ejecución"
        };

        public ProjectScheduleService(
            DiitraContext context,
            IProjectOrchestrator projectOrchestrator,
            ILogger<ProjectScheduleService> logger)
        {
            _context = context;
            _projectOrchestrator = projectOrchestrator;
            _logger = logger;
        }

        public async Task<ExpenseOperationResult<CronogramaResumenDto>> GetCronogramaResumenAsync(string projectUuid, ClaimsPrincipal user)
        {
            var project = await _context.InvProyectos
                .AsNoTracking()
                .AsSplitQuery()
                .Include(p => p.InvCronogramas)
                .Include(p => p.InvObjetivosProyecto)
                .Include(p => p.InvProyectoParticipantes)
                    .ThenInclude(pp => pp.IdUsuarioNavigation)
                .FirstOrDefaultAsync(p => p.Uuid == projectUuid);

            if (project == null)
            {
                return new ExpenseOperationResult<CronogramaResumenDto>
                {
                    Success = false,
                    StatusCode = 404,
                    Message = "Proyecto no encontrado."
                };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.HasReadAccess)
            {
                return new ExpenseOperationResult<CronogramaResumenDto>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "No tiene permisos para consultar el cronograma de este proyecto."
                };
            }

            bool puedeEditar = access.IsAdmin ||
                (access.CanEditSchedule && EstadosEditables.Contains(project.Estado));

            var today = DateOnly.FromDateTime(DateTime.UtcNow);

            var specificObjetivos = project.InvObjetivosProyecto
                .Where(o => !o.EsGeneral)
                .OrderBy(o => o.Orden)
                .ToList();

            var actividadesDto = project.InvCronogramas
                .OrderBy(c => c.NumeroActividad)
                .ThenBy(c => c.IdActividad)
                .Select(c =>
                {
                    string estado = CalcularEstadoActividad(c, today);
                    var obj = specificObjetivos.FirstOrDefault(o => o.IdObjetivo == c.IdObjetivo);
                    string? objetivoDesc = obj != null
                        ? $"Objetivo {specificObjetivos.IndexOf(obj) + 1}: {obj.Descripcion}"
                        : null;

                    var semanas = ProjectHelper.GetSemanasCalculadas(
                        project.FechaInicio,
                        project.FechaFin,
                        c.FechaInicioPrevista,
                        c.FechaFinPrevista);

                    return new ActividadCronogramaItemDto
                    {
                        IdActividad = c.IdActividad,
                        Uuid = c.Uuid.ToString(),
                        IdProyecto = c.IdProyecto,
                        IdObjetivo = c.IdObjetivo,
                        ObjetivoDescripcion = objetivoDesc,
                        NumeroActividad = c.NumeroActividad,
                        Descripcion = c.Descripcion,
                        RecursosNecesarios = c.RecursosNecesarios,
                        Responsable = access.IsBlindReview ? "Investigador (Doble Ciego)" : c.Responsable,
                        Entregable = c.Entregable,
                        FechaInicioPrevista = c.FechaInicioPrevista?.ToString("yyyy-MM-dd"),
                        FechaFinPrevista = c.FechaFinPrevista?.ToString("yyyy-MM-dd"),
                        Progreso = c.Progreso,
                        Ponderacion = c.Ponderacion,
                        EsEntregableCaces = c.EsEntregableCaces,
                        ColorHex = string.IsNullOrWhiteSpace(c.ColorHex) ? "#0070f3" : c.ColorHex,
                        Estado = estado,
                        Semanas = semanas
                    };
                }).ToList();

            int total = actividadesDto.Count;
            int completadas = actividadesDto.Count(a => a.Estado == "COMPLETADA");
            int enCurso = actividadesDto.Count(a => a.Estado == "EN_CURSO");
            int atrasadas = actividadesDto.Count(a => a.Estado == "ATRASADA");
            decimal pctAvanceGlobal = CalcularAvanceGlobal(actividadesDto);
            string semaforo = CalcularSemaforoPlazos(atrasadas);

            var objetivosDto = specificObjetivos
                .Select((o, idx) => new ObjetivoCronogramaDto
                {
                    IdObjetivo = o.IdObjetivo,
                    Orden = idx + 1,
                    Descripcion = o.Descripcion
                })
                .ToList();

            var participantesDto = access.IsBlindReview
                ? new List<ParticipantePresupuestoDto>()
                : project.InvProyectoParticipantes
                    .Where(pp => pp.Activo != false && pp.IdUsuarioNavigation != null)
                    .Select(pp => new ParticipantePresupuestoDto
                    {
                        IdUsuario = pp.IdUsuario,
                        Nombre = pp.IdUsuarioNavigation!.Nombre ?? "Sin nombre",
                        RolEnProyecto = pp.EsDirector == true
                            ? "Director/a"
                            : (string.Equals(pp.TipoParticipante, "Estudiante", StringComparison.OrdinalIgnoreCase) ? "Estudiante" : "Co-Investigador/a")
                    })
                    .OrderBy(p => p.RolEnProyecto == "Director/a" ? 0 : 1)
                    .ThenBy(p => p.Nombre)
                    .ToList();

            var resumen = new CronogramaResumenDto
            {
                TituloProyecto = project.Titulo,
                CodigoInstitucional = project.CodigoInstitucional,
                Modalidad = project.Modalidad ?? "INVESTIGACION",
                FechaInicioProyecto = project.FechaInicio?.ToString("yyyy-MM-dd"),
                FechaFinProyecto = project.FechaFin?.ToString("yyyy-MM-dd"),
                RolAcceso = access.RolAcceso,
                TotalActividades = total,
                ActividadesCompletadas = completadas,
                ActividadesEnCurso = enCurso,
                ActividadesAtrasadas = atrasadas,
                PorcentajeAvanceGlobal = pctAvanceGlobal,
                SemaforoPlazos = semaforo,
                HitosCacesTotales = actividadesDto.Count(a => a.EsEntregableCaces),
                HitosCacesCumplidos = actividadesDto.Count(a => a.EsEntregableCaces && a.Progreso >= 100),
                PuedeEditar = puedeEditar,
                EstadoProyecto = project.Estado,
                Actividades = actividadesDto,
                ObjetivosEspecificos = objetivosDto,
                ParticipantesEquipo = participantesDto
            };

            return new ExpenseOperationResult<CronogramaResumenDto>
            {
                Success = true,
                StatusCode = 200,
                Data = resumen
            };
        }

        public async Task<ExpenseOperationResult<ActividadCronogramaItemDto>> ActualizarProgresoActividadAsync(
            string projectUuid,
            int actividadId,
            ActualizarProgresoActividadRequest request,
            ClaimsPrincipal user)
        {
            if (request == null)
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "Petición nula."
                };
            }

            var project = await _context.InvProyectos
                .Include(p => p.InvCronogramas)
                .FirstOrDefaultAsync(p => p.Uuid == projectUuid);

            if (project == null)
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 404,
                    Message = "Proyecto no encontrado."
                };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditSchedule && EstadosEditables.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "No tiene permisos para actualizar el avance de actividades en este proyecto."
                };
            }

            var actividad = project.InvCronogramas.FirstOrDefault(c => c.IdActividad == actividadId);
            if (actividad == null)
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 404,
                    Message = "Actividad no encontrada en este proyecto."
                };
            }

            actividad.Progreso = Math.Clamp(request.Progreso, 0, 100);
            if (!string.IsNullOrWhiteSpace(request.Entregable))
            {
                actividad.Entregable = request.Entregable.Trim();
            }

            await _context.SaveChangesAsync();

            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            var dto = MapActividadToDto(actividad, project, today);

            return new ExpenseOperationResult<ActividadCronogramaItemDto>
            {
                Success = true,
                StatusCode = 200,
                Data = dto
            };
        }

        public async Task<ExpenseOperationResult<ActividadCronogramaItemDto>> GuardarActividadAsync(
            string projectUuid,
            GuardarActividadRequest request,
            ClaimsPrincipal user)
        {
            if (request == null || string.IsNullOrWhiteSpace(request.Descripcion))
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "La descripción de la actividad es requerida."
                };
            }

            var fechaInicio = ProjectHelper.ParseDateOnly(request.FechaInicioPrevista);
            var fechaFin = ProjectHelper.ParseDateOnly(request.FechaFinPrevista);
            if (fechaInicio.HasValue && fechaFin.HasValue && fechaFin.Value < fechaInicio.Value)
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "La fecha de finalización prevista no puede ser anterior a la fecha de inicio."
                };
            }

            if (request.Ponderacion.HasValue && request.Ponderacion.Value < 0)
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "La ponderación de la actividad no puede ser negativa."
                };
            }

            var project = await _context.InvProyectos
                .Include(p => p.InvCronogramas)
                .Include(p => p.InvObjetivosProyecto)
                .FirstOrDefaultAsync(p => p.Uuid == projectUuid);

            if (project == null)
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 404,
                    Message = "Proyecto no encontrado."
                };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditSchedule && EstadosEditables.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "No tiene permisos para gestionar actividades en este proyecto."
                };
            }

            int idObjetivo = request.IdObjetivo ?? 0;
            if (idObjetivo > 0 && !project.InvObjetivosProyecto.Any(o => o.IdObjetivo == idObjetivo))
            {
                return new ExpenseOperationResult<ActividadCronogramaItemDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "El objetivo específico seleccionado no pertenece a este proyecto."
                };
            }
            if (idObjetivo <= 0)
            {
                var primerObj = project.InvObjetivosProyecto.FirstOrDefault(o => !o.EsGeneral);
                if (primerObj != null) idObjetivo = primerObj.IdObjetivo;
            }

            InvCronograma? actividad;

            if (request.IdActividad.HasValue && request.IdActividad.Value > 0)
            {
                actividad = project.InvCronogramas.FirstOrDefault(c => c.IdActividad == request.IdActividad.Value);
                if (actividad == null)
                {
                    return new ExpenseOperationResult<ActividadCronogramaItemDto>
                    {
                        Success = false,
                        StatusCode = 404,
                        Message = "Actividad a modificar no encontrada."
                    };
                }
                if (request.NumeroActividad > 0)
                {
                    actividad.NumeroActividad = request.NumeroActividad;
                }
            }
            else
            {
                int maxNumero = project.InvCronogramas.Any() ? project.InvCronogramas.Max(c => c.NumeroActividad) : 0;
                actividad = new InvCronograma
                {
                    Uuid = Guid.NewGuid(),
                    IdProyecto = project.IdProyecto,
                    NumeroActividad = request.NumeroActividad > 0 ? request.NumeroActividad : maxNumero + 1
                };
                _context.InvCronogramas.Add(actividad);
            }

            actividad.IdObjetivo = idObjetivo;
            actividad.Descripcion = request.Descripcion.Trim();
            actividad.RecursosNecesarios = request.RecursosNecesarios?.Trim();
            actividad.Responsable = request.Responsable?.Trim();
            actividad.Entregable = request.Entregable?.Trim();
            actividad.EsEntregableCaces = request.EsEntregableCaces;
            if (request.Ponderacion.HasValue) actividad.Ponderacion = request.Ponderacion.Value;
            if (request.Progreso.HasValue) actividad.Progreso = Math.Clamp(request.Progreso.Value, 0, 100);
            if (!string.IsNullOrWhiteSpace(request.ColorHex)) actividad.ColorHex = request.ColorHex.Trim();
            actividad.FechaInicioPrevista = fechaInicio;
            actividad.FechaFinPrevista = fechaFin;

            await _context.SaveChangesAsync();

            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            var dto = MapActividadToDto(actividad, project, today);

            return new ExpenseOperationResult<ActividadCronogramaItemDto>
            {
                Success = true,
                StatusCode = 200,
                Data = dto
            };
        }

        public async Task<ExpenseOperationResult<bool>> EliminarActividadAsync(string projectUuid, int actividadId, ClaimsPrincipal user)
        {
            var project = await _context.InvProyectos
                .Include(p => p.InvCronogramas)
                .FirstOrDefaultAsync(p => p.Uuid == projectUuid);

            if (project == null)
            {
                return new ExpenseOperationResult<bool>
                {
                    Success = false,
                    StatusCode = 404,
                    Message = "Proyecto no encontrado."
                };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditSchedule && EstadosEditables.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<bool>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "No tiene permisos para eliminar actividades en este proyecto."
                };
            }

            var actividad = project.InvCronogramas.FirstOrDefault(c => c.IdActividad == actividadId);
            if (actividad == null)
            {
                return new ExpenseOperationResult<bool>
                {
                    Success = false,
                    StatusCode = 404,
                    Message = "Actividad no encontrada."
                };
            }

            _context.InvCronogramas.Remove(actividad);
            await _context.SaveChangesAsync();

            return new ExpenseOperationResult<bool>
            {
                Success = true,
                StatusCode = 200,
                Data = true
            };
        }

        public async Task<ExpenseOperationResult<CronogramaGlobalResumenDto>> ObtenerCronogramaGlobalAsync(
            string? period,
            string? carrera,
            string? modalidad,
            string? estado,
            ClaimsPrincipal user)
        {
            var userIdRef = user.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!await IsSuperAdminAsync(user, userIdRef))
            {
                return new ExpenseOperationResult<CronogramaGlobalResumenDto>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "Solo la administración DIITRA puede consultar el consolidado global de cronogramas."
                };
            }

            var query = _context.InvProyectos
                .AsNoTracking()
                .AsSplitQuery()
                .Include(p => p.InvCronogramas)
                .Include(p => p.IdConvocatoriaNavigation)
                    .ThenInclude(c => c!.IdPeriodoNavigation)
                .Include(p => p.InvProyectosCarreras)
                    .ThenInclude(pc => pc.IdCarreraNavigation)
                .Include(p => p.InvProyectoParticipantes)
                    .ThenInclude(pp => pp.IdUsuarioNavigation)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(modalidad) && !modalidad.Equals("TODAS", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(p => p.Modalidad == modalidad);
            }

            if (!string.IsNullOrWhiteSpace(estado) && !estado.Equals("TODOS", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(p => p.Estado == estado);
            }

            var proyectos = await query.ToListAsync();
            var filtrados = proyectos.AsEnumerable();

            if (!string.IsNullOrWhiteSpace(period) && !period.Equals("TODOS", StringComparison.OrdinalIgnoreCase))
            {
                filtrados = filtrados.Where(p =>
                    (p.IdConvocatoriaNavigation?.IdPeriodo != null && p.IdConvocatoriaNavigation.IdPeriodo.Equals(period, StringComparison.OrdinalIgnoreCase)) ||
                    (p.IdConvocatoriaNavigation?.IdPeriodoNavigation?.Detalle != null && p.IdConvocatoriaNavigation.IdPeriodoNavigation.Detalle.Contains(period, StringComparison.OrdinalIgnoreCase)));
            }

            if (!string.IsNullOrWhiteSpace(carrera) && !carrera.Equals("TODAS", StringComparison.OrdinalIgnoreCase))
            {
                filtrados = filtrados.Where(p =>
                    p.InvProyectosCarreras.Any(pc => pc.IdCarreraNavigation != null && string.Equals(pc.IdCarreraNavigation.Carrera1, carrera, StringComparison.OrdinalIgnoreCase)));
            }

            var lista = filtrados.ToList();
            var today = DateOnly.FromDateTime(DateTime.UtcNow);

            int totalActGlobal = 0;
            int compGlobal = 0;
            int atrasadasGlobal = 0;
            int hitosTotalesGlobal = 0;
            int hitosCumplidosGlobal = 0;
            int alDia = 0;
            int conRetraso = 0;
            int criticos = 0;

            var filas = new List<CronogramaGlobalProyectoDto>(lista.Count);

            foreach (var p in lista)
            {
                var acts = p.InvCronogramas.Select(c => new ActividadCronogramaItemDto
                {
                    Progreso = c.Progreso,
                    Ponderacion = c.Ponderacion,
                    EsEntregableCaces = c.EsEntregableCaces,
                    Estado = CalcularEstadoActividad(c, today)
                }).ToList();

                int tot = acts.Count;
                int comp = acts.Count(a => a.Estado == "COMPLETADA");
                int enCurso = acts.Count(a => a.Estado == "EN_CURSO");
                int atras = acts.Count(a => a.Estado == "ATRASADA");
                int hitosTot = acts.Count(a => a.EsEntregableCaces);
                int hitosCump = acts.Count(a => a.EsEntregableCaces && a.Progreso >= 100);
                decimal pct = CalcularAvanceGlobal(acts);
                string sem = CalcularSemaforoPlazos(atras);

                if (sem == "ROJO") criticos++;
                else if (sem == "AMARILLO") conRetraso++;
                else alDia++;

                totalActGlobal += tot;
                compGlobal += comp;
                atrasadasGlobal += atras;
                hitosTotalesGlobal += hitosTot;
                hitosCumplidosGlobal += hitosCump;

                var director = p.InvProyectoParticipantes
                    .FirstOrDefault(pp => pp.EsDirector == true && pp.Activo != false)?.IdUsuarioNavigation?.Nombre;
                var carreraNombre = p.InvProyectosCarreras
                    .Select(pc => pc.IdCarreraNavigation?.Carrera1)
                    .FirstOrDefault(n => !string.IsNullOrWhiteSpace(n));

                filas.Add(new CronogramaGlobalProyectoDto
                {
                    Uuid = p.Uuid,
                    CodigoInstitucional = p.CodigoInstitucional ?? $"#{p.Uuid[..Math.Min(8, p.Uuid.Length)].ToUpperInvariant()}",
                    Titulo = p.Titulo,
                    Modalidad = p.Modalidad ?? "INVESTIGACION",
                    Estado = p.Estado,
                    Carrera = carreraNombre,
                    Periodo = p.IdConvocatoriaNavigation?.IdPeriodoNavigation?.Detalle ?? p.IdConvocatoriaNavigation?.IdPeriodo,
                    DirectorNombre = director,
                    FechaInicio = p.FechaInicio?.ToString("yyyy-MM-dd"),
                    FechaFin = p.FechaFin?.ToString("yyyy-MM-dd"),
                    TotalActividades = tot,
                    Completadas = comp,
                    EnCurso = enCurso,
                    Atrasadas = atras,
                    PorcentajeAvance = pct,
                    HitosCacesTotales = hitosTot,
                    HitosCacesCumplidos = hitosCump,
                    SemaforoPlazos = sem
                });
            }

            decimal avanceGlobal = filas.Count > 0 ? Math.Round(filas.Average(f => f.PorcentajeAvance), 2) : 0;
            string semGlobal = criticos > 0 ? "ROJO" : (conRetraso > 0 ? "AMARILLO" : "VERDE");

            return new ExpenseOperationResult<CronogramaGlobalResumenDto>
            {
                Success = true,
                StatusCode = 200,
                Data = new CronogramaGlobalResumenDto
                {
                    TotalProyectos = filas.Count,
                    ProyectosAlDia = alDia,
                    ProyectosConRetraso = conRetraso,
                    ProyectosCriticos = criticos,
                    TotalActividades = totalActGlobal,
                    ActividadesCompletadas = compGlobal,
                    ActividadesAtrasadas = atrasadasGlobal,
                    PorcentajeAvanceGlobal = avanceGlobal,
                    HitosCacesTotales = hitosTotalesGlobal,
                    HitosCacesCumplidos = hitosCumplidosGlobal,
                    SemaforoGlobal = semGlobal,
                    Proyectos = filas.OrderByDescending(f => f.Atrasadas).ThenBy(f => f.PorcentajeAvance).ToList()
                }
            };
        }

        private static string CalcularEstadoActividad(InvCronograma c, DateOnly today)
        {
            if (c.Progreso >= 100) return "COMPLETADA";
            if (c.FechaFinPrevista.HasValue && c.FechaFinPrevista.Value < today) return "ATRASADA";
            if (c.Progreso > 0 || (c.FechaInicioPrevista.HasValue && c.FechaInicioPrevista.Value <= today)) return "EN_CURSO";
            return "PENDIENTE";
        }

        private static decimal CalcularAvanceGlobal(List<ActividadCronogramaItemDto> actividades)
        {
            if (actividades.Count == 0) return 0;
            decimal totalPonderacion = actividades.Sum(a => a.Ponderacion);
            if (totalPonderacion > 0)
            {
                return Math.Round(actividades.Sum(a => (a.Progreso * a.Ponderacion) / totalPonderacion), 2);
            }
            return Math.Round(actividades.Average(a => a.Progreso), 2);
        }

        private static string CalcularSemaforoPlazos(int atrasadas)
        {
            if (atrasadas > 2) return "ROJO";
            if (atrasadas > 0) return "AMARILLO";
            return "VERDE";
        }

        private static ActividadCronogramaItemDto MapActividadToDto(InvCronograma actividad, InvProyecto project, DateOnly today)
        {
            return new ActividadCronogramaItemDto
            {
                IdActividad = actividad.IdActividad,
                Uuid = actividad.Uuid.ToString(),
                IdProyecto = actividad.IdProyecto,
                IdObjetivo = actividad.IdObjetivo,
                NumeroActividad = actividad.NumeroActividad,
                Descripcion = actividad.Descripcion,
                RecursosNecesarios = actividad.RecursosNecesarios,
                Responsable = actividad.Responsable,
                Entregable = actividad.Entregable,
                FechaInicioPrevista = actividad.FechaInicioPrevista?.ToString("yyyy-MM-dd"),
                FechaFinPrevista = actividad.FechaFinPrevista?.ToString("yyyy-MM-dd"),
                Progreso = actividad.Progreso,
                Ponderacion = actividad.Ponderacion,
                EsEntregableCaces = actividad.EsEntregableCaces,
                ColorHex = string.IsNullOrWhiteSpace(actividad.ColorHex) ? "#0070f3" : actividad.ColorHex,
                Estado = CalcularEstadoActividad(actividad, today),
                Semanas = ProjectHelper.GetSemanasCalculadas(project.FechaInicio, project.FechaFin, actividad.FechaInicioPrevista, actividad.FechaFinPrevista)
            };
        }

        private sealed class ScheduleAccessResult
        {
            public bool IsAdmin { get; init; }
            public bool CanEditSchedule { get; init; }
            public bool HasReadAccess { get; init; }
            public bool IsBlindReview { get; init; }
            public string RolAcceso { get; init; } = "LECTURA";
        }

        private async Task<ScheduleAccessResult> ResolveAccessAsync(InvProyecto project, ClaimsPrincipal user)
        {
            var userIdRef = user.FindFirstValue(ClaimTypes.NameIdentifier);
            if (await IsSuperAdminAsync(user, userIdRef))
            {
                return new ScheduleAccessResult
                {
                    IsAdmin = true,
                    CanEditSchedule = true,
                    HasReadAccess = true,
                    RolAcceso = "ADMIN"
                };
            }

            if (string.IsNullOrEmpty(userIdRef) || !int.TryParse(userIdRef, out int idUserInt))
            {
                return new ScheduleAccessResult();
            }

            bool isDirector = await _projectOrchestrator.IsProjectDirectorAsync(project.Uuid, userIdRef);
            if (isDirector)
            {
                return new ScheduleAccessResult
                {
                    CanEditSchedule = true,
                    HasReadAccess = true,
                    RolAcceso = "DIRECTOR"
                };
            }

            var participante = await _context.InvProyectoParticipantes
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.IdProyecto == project.IdProyecto && p.IdUsuario == idUserInt && p.Activo != false);

            if (participante != null)
            {
                bool esEstudiante = string.Equals(participante.TipoParticipante, "Estudiante", StringComparison.OrdinalIgnoreCase);
                return new ScheduleAccessResult
                {
                    CanEditSchedule = !esEstudiante,
                    HasReadAccess = true,
                    RolAcceso = esEstudiante ? "ESTUDIANTE" : "CO_INVESTIGADOR"
                };
            }

            var revision = await _context.InvRevisionesPares
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.IdProyecto == project.IdProyecto && r.IdRevisor == idUserInt);

            if (revision != null)
            {
                return new ScheduleAccessResult
                {
                    CanEditSchedule = false,
                    HasReadAccess = true,
                    IsBlindReview = revision.EsDobleCiego,
                    RolAcceso = "REVISOR"
                };
            }

            return new ScheduleAccessResult();
        }

        private async Task<bool> IsSuperAdminAsync(ClaimsPrincipal user, string? userIdRef)
        {
            if (user?.Identity == null || !user.Identity.IsAuthenticated) return false;

            var roles = user.FindAll(ClaimTypes.Role)
                .Select(c => c.Value)
                .Union(user.FindAll("roles").Select(c => c.Value))
                .Union(user.FindAll("role").Select(c => c.Value))
                .Distinct()
                .ToList();

            if (roles.Any(diitra_domain.Identity.Enums.RbacRoles.IsAdminCode) ||
                user.FindFirst("es_admin")?.Value == "true" ||
                user.FindFirst("es_super_admin")?.Value == "true")
            {
                return true;
            }

            if (!string.IsNullOrEmpty(userIdRef))
            {
                return await _projectOrchestrator.IsSystemAdminAsync(userIdRef);
            }

            return false;
        }
    }
}
