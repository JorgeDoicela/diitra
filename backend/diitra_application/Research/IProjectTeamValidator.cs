using System.Collections.Generic;
using System.Threading.Tasks;
using Diitra.Application.Research.Dtos;

namespace Diitra.Application.Research
{
    /// <summary>
    /// Validador centralizado de invariantes de dominio para Equipos de Proyecto
    /// (Individual, Equipo Informal y Grupo Formal).
    /// </summary>
    public interface IProjectTeamValidator
    {
        /// <summary>
        /// Resuelve y valida la modalidad de equipo contra la whitelist oficial (INDIVIDUAL | EQUIPO | GRUPO).
        /// </summary>
        string? ResolveAndValidateModalidad(
            string? modalidadProyecto,
            bool? tieneGrupoInvestigacion,
            string? grupoInvestigacion,
            int activeInvestigadoresCount,
            out string? errorMessage);

        /// <summary>
        /// Valida las reglas institucionales del equipo: modalidad, prohibición de estudiante Director,
        /// matrícula vigente de estudiantes y límite de horas de distributivo SIGAFI para TODOS los docentes
        /// (tanto en equipos informales como en grupos formales).
        /// </summary>
        Task<SyncResult?> ValidateTeamAsync(
            int projectId,
            string resolvedModalidad,
            List<InvestigadorDto> investigadores);
    }
}
