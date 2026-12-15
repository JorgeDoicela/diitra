using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace diitra_application.Common.Academic;

/// <summary>
/// Vinculación de solo lectura entre un docente (cédula SIGAFI) y una carrera en un periodo académico.
/// </summary>
public sealed class TeacherCareerLinkDto
{
    public string IdProfesor { get; init; } = string.Empty;
    public int IdCarrera { get; init; }
    public string NombreCarrera { get; init; } = string.Empty;
}

/// <summary>
/// Fuente única de verdad (solo lectura sobre SIGAFI) para resolver la subcategoría de investigación,
/// vinculaciones docente-carrera y carga horaria de investigación del distributivo.
/// </summary>
public interface ISigafiAcademicService
{
    /// <summary>ID de respaldo histórico para la subcategoría de Investigación en SIGAFI.</summary>
    const int DefaultResearchSubcategoryId = 7;

    /// <summary>Obtiene (con caché en memoria) el ID de la subcategoría de Investigación / I+D.</summary>
    Task<int> GetResearchSubcategoryIdAsync(CancellationToken ct = default);

    /// <summary>
    /// Obtiene las carreras activas vinculadas a las cédulas indicadas en el periodo especificado
    /// (o en el periodo académico activo si <paramref name="periodId"/> es nulo o vacío).
    /// </summary>
    Task<IReadOnlyList<TeacherCareerLinkDto>> GetTeacherCareersAsync(
        IEnumerable<string> teacherCedulas,
        string? periodId = null,
        CancellationToken ct = default);

    /// <summary>
    /// Obtiene todos los docentes (cédula SIGAFI normalizada -> horas semanales > 0)
    /// que registran carga horaria efectiva de investigación en el distributivo SIGAFI
    /// para el periodo especificado (o el periodo académico activo si <paramref name="periodId"/> es nulo o vacío).
    /// </summary>
    Task<IReadOnlyDictionary<string, decimal>> GetTeachersWithResearchHoursAsync(
        string? periodId = null,
        CancellationToken ct = default);

    /// <summary>
    /// Obtiene las horas semanales de investigación en el distributivo SIGAFI agrupadas por cédula (OrdinalIgnoreCase)
    /// para el subconjunto de cédulas indicado.
    /// </summary>
    Task<IReadOnlyDictionary<string, decimal>> GetTeacherResearchHoursAsync(
        IEnumerable<string> teacherCedulas,
        string? periodId = null,
        CancellationToken ct = default);
}
