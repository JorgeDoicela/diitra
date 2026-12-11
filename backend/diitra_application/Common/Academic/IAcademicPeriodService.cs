using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace diitra_application.Common.Academic;

/// <summary>
/// Representación normalizada y de solo lectura de un periodo académico de SIGAFI.
/// </summary>
public sealed class AcademicPeriodDto
{
    public string IdPeriodo { get; init; } = string.Empty;
    public string Detalle { get; init; } = string.Empty;
    public DateOnly? FechaInicial { get; init; }
    public DateOnly? FechaFinal { get; init; }
    public bool Activo { get; init; }
    public bool Cerrado { get; init; }
    public bool EsPeriodoActivoInstituto { get; init; }
}

/// <summary>
/// Fuente única de verdad (solo lectura sobre SIGAFI) para resolver el periodo académico activo
/// y listar periodos vigentes del instituto en todo el backend de DIITRA.
/// </summary>
public interface IAcademicPeriodService
{
    /// <summary>Límite por defecto de periodos recientes expuestos en selectores y listados.</summary>
    const int DefaultVisibleLimit = 3;

    /// <summary>Obtiene el periodo académico activo del instituto aplicando criterios de prioridad resilientes.</summary>
    Task<AcademicPeriodDto?> GetActivePeriodAsync(CancellationToken ct = default);

    /// <summary>Obtiene únicamente el identificador (IdPeriodo) del periodo académico activo.</summary>
    Task<string?> GetActivePeriodIdAsync(CancellationToken ct = default);

    /// <summary>
    /// Lista los periodos académicos del instituto ordenados del más relevante/reciente al más antiguo.
    /// Si <paramref name="includeAll"/> es false, aplica <paramref name="limit"/> (por defecto 3).
    /// </summary>
    Task<IReadOnlyList<AcademicPeriodDto>> GetVisiblePeriodsAsync(
        int? limit = null,
        bool includeAll = false,
        CancellationToken ct = default);

    /// <summary>Obtiene un periodo específico del instituto por su identificador.</summary>
    Task<AcademicPeriodDto?> GetByIdAsync(string idPeriodo, CancellationToken ct = default);
}
