using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_application.Common.Academic;
using diitra_application.Security;
using diitra_domain.Research;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;

namespace diitra_infrastructure.Research
{
    public class ProjectTeamValidator : IProjectTeamValidator
    {
        private static readonly HashSet<string> ValidModalidades = new(StringComparer.OrdinalIgnoreCase)
        {
            "INDIVIDUAL",
            "EQUIPO",
            "GRUPO"
        };

        private readonly DiitraContext _context;
        private readonly IAuthService _authService;
        private readonly IAcademicPeriodService _academicPeriodService;
        private readonly ISigafiAcademicService _sigafiAcademicService;
        private readonly IProjectTeamSyncService _teamSyncService;

        public ProjectTeamValidator(
            DiitraContext context,
            IAuthService authService,
            IAcademicPeriodService academicPeriodService,
            ISigafiAcademicService sigafiAcademicService,
            IProjectTeamSyncService teamSyncService)
        {
            _context = context;
            _authService = authService;
            _academicPeriodService = academicPeriodService;
            _sigafiAcademicService = sigafiAcademicService;
            _teamSyncService = teamSyncService;
        }

        public string? ResolveAndValidateModalidad(
            string? modalidadProyecto,
            bool? tieneGrupoInvestigacion,
            string? grupoInvestigacion,
            int activeInvestigadoresCount,
            out string? errorMessage)
        {
            errorMessage = null;

            if (!string.IsNullOrWhiteSpace(modalidadProyecto))
            {
                var normalized = modalidadProyecto.Trim().ToUpperInvariant();
                if (!ValidModalidades.Contains(normalized))
                {
                    errorMessage = $"Modalidad de equipo inválida: \"{modalidadProyecto}\". Valores permitidos: INDIVIDUAL, EQUIPO o GRUPO.";
                    return null;
                }
                return normalized;
            }

            if (tieneGrupoInvestigacion == true || (!string.IsNullOrWhiteSpace(grupoInvestigacion) && tieneGrupoInvestigacion != false))
            {
                return "GRUPO";
            }

            return activeInvestigadoresCount > 1 ? "EQUIPO" : "INDIVIDUAL";
        }

        public async Task<SyncResult?> ValidateTeamAsync(
            int projectId,
            string resolvedModalidad,
            List<InvestigadorDto> investigadores)
        {
            var activeInvestigadores = (investigadores ?? new List<InvestigadorDto>())
                .Where(i => i.Activo != false && !string.IsNullOrWhiteSpace(i.Cedula))
                .ToList();

            if (string.Equals(resolvedModalidad, "INDIVIDUAL", StringComparison.OrdinalIgnoreCase) && activeInvestigadores.Count > 1)
            {
                return new SyncResult
                {
                    Success = false,
                    Message = "La modalidad Individual es unipersonal y admite únicamente un (1) docente como Director de Proyecto."
                };
            }

            var currentPeriod = await _academicPeriodService.GetActivePeriodAsync();
            if (currentPeriod == null)
            {
                return new SyncResult
                {
                    Success = false,
                    Message = "No se ha configurado un período académico activo en el sistema."
                };
            }

            var researchHoursByCedula = await _sigafiAcademicService.GetTeachersWithResearchHoursAsync(currentPeriod.IdPeriodo);
            var estadosConCarga = await _teamSyncService.GetEstadosConCargaHorariaAsync();

            int activeDocentesCount = 0;

            foreach (var inv in activeInvestigadores)
            {
                var cedulaTrim = inv.Cedula!.Trim();
                var persona = await _authService.GetOrProvisionUserByCedulaAsync(cedulaTrim);
                if (persona == null) continue;

                var sigafiIdNormalizado = (persona.IdSigafi ?? string.Empty).Trim();
                bool isStudent = persona.TablaSigafi == "alumno" ||
                                 ResearchRoles.IsStudentRole(inv.Rol);

                if (isStudent)
                {
                    if (inv.EsDirector == true || ResearchRoles.IsProjectDirector(inv.Rol))
                    {
                        return new SyncResult
                        {
                            Success = false,
                            Message = $"El estudiante {persona.Nombre} (C.I. {persona.IdSigafi}) no puede ser asignado como Director de Proyecto. La dirección de proyectos está reservada exclusivamente a docentes investigadores."
                        };
                    }

                    if (string.Equals(resolvedModalidad, "INDIVIDUAL", StringComparison.OrdinalIgnoreCase))
                    {
                        return new SyncResult
                        {
                            Success = false,
                            Message = $"Un proyecto en modalidad Individual no puede ser liderado únicamente por un estudiante ({persona.Nombre}). Debe estar dirigido por un docente investigador."
                        };
                    }

                    var isEnrolled = await _context.Matriculas.AsNoTracking()
                        .AnyAsync(m => m.IdAlumno == sigafiIdNormalizado &&
                                       m.IdPeriodo == currentPeriod.IdPeriodo &&
                                       m.Valida == 1 &&
                                       (m.Retirado == null || m.Retirado == false));

                    if (!isEnrolled)
                    {
                        return new SyncResult
                        {
                            Success = false,
                            Message = $"El estudiante {persona.Nombre} (C.I. {persona.IdSigafi}) no registra matrícula activa en el período académico vigente ({currentPeriod.Detalle ?? currentPeriod.IdPeriodo}). Solo pueden participar estudiantes matriculados."
                        };
                    }

                    continue;
                }

                activeDocentesCount++;

                // Docente: sujeto al límite de horas del distributivo SIGAFI tanto en equipos informales como en Grupos Formales.
                decimal proposedHours = inv.HorasSemanales ?? 0;
                if (proposedHours < 0)
                {
                    return new SyncResult
                    {
                        Success = false,
                        Message = $"Las horas semanales asignadas al docente {persona.Nombre} (C.I. {persona.IdSigafi}) no pueden ser negativas."
                    };
                }

                var availableHours = researchHoursByCedula.GetValueOrDefault(sigafiIdNormalizado, 0m);
                if (availableHours <= 0)
                {
                    return new SyncResult
                    {
                        Success = false,
                        Message = $"El docente {persona.Nombre} (C.I. {persona.IdSigafi}) no tiene horas de investigación asignadas en su distributivo académico para el período activo ({currentPeriod.Detalle ?? currentPeriod.IdPeriodo})."
                    };
                }

                var otherProjectsHours = await _context.InvProyectoParticipantes
                    .AsNoTracking()
                    .Where(pp => pp.TipoParticipante == "Docente" &&
                                 pp.IdUsuario == persona.IdUsuario &&
                                 pp.IdProyecto != projectId &&
                                 pp.Activo != false &&
                                 pp.IdProyectoNavigation!.Activo != false &&
                                 estadosConCarga.Contains(pp.IdProyectoNavigation.Estado))
                    .SumAsync(pp => (decimal?)pp.HorasSemanales ?? 0);

                var totalProposedHours = otherProjectsHours + proposedHours;
                if (totalProposedHours > availableHours)
                {
                    return new SyncResult
                    {
                        Success = false,
                        Message = $"El docente {persona.Nombre} (C.I. {persona.IdSigafi}) excede el límite de carga horaria de investigación para el período académico activo. Horas disponibles en distributivo: {availableHours}h. Horas asignadas en otros proyectos: {otherProjectsHours}h. Horas propuestas en este proyecto: {proposedHours}h. Total: {totalProposedHours}h."
                    };
                }
            }

            if (activeInvestigadores.Count > 0 && activeDocentesCount == 0)
            {
                return new SyncResult
                {
                    Success = false,
                    Message = "El equipo del proyecto debe incluir al menos un docente investigador elegible como Director de Proyecto."
                };
            }

            return null;
        }
    }
}
