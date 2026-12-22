using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace diitra_application.Research
{
    /// <summary>
    /// Servicio centralizado para resolver carreras institucionales SIGAFI
    /// de docentes y estudiantes pertenecientes a grupos de investigación.
    /// </summary>
    public interface IGroupCareerResolverService
    {
        /// <summary>
        /// Resuelve en lote todos los IDs de carrera vinculados a un conjunto de cédulas
        /// (docentes y estudiantes) en el período académico activo.
        /// </summary>
        Task<HashSet<int>> ResolveCareerIdsForCedulasAsync(
            IEnumerable<string> cedulas,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Resuelve en lote los nombres de carrera para un conjunto de cédulas de estudiantes
        /// en el período académico especificado (sin cargar tablas completas en memoria).
        /// </summary>
        Task<Dictionary<string, string>> ResolveStudentCareerNamesByCedulaAsync(
            IEnumerable<string> cedulas,
            string periodId,
            CancellationToken cancellationToken = default);
    }
}
