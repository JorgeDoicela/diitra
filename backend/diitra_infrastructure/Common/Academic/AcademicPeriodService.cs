using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace diitra_infrastructure.Common.Academic;

/// <summary>
/// Implementación centralizada y de solo lectura sobre la tabla SIGAFI `periodos`.
/// Garantiza filtrado estricto (`EsInstituto == 1`), `AsNoTracking()` y caché corta en memoria.
/// </summary>
public sealed class AcademicPeriodService : IAcademicPeriodService
{
    private const string CacheKeyAllPeriods = "diitra:academic_periods:instituto:all";
    private static readonly TimeSpan CacheDuration = TimeSpan.FromMinutes(5);

    private readonly DiitraContext _context;
    private readonly IMemoryCache? _cache;

    public AcademicPeriodService(DiitraContext context, IMemoryCache? cache = null)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<AcademicPeriodDto?> GetActivePeriodAsync(CancellationToken ct = default)
    {
        var ordered = await GetAllInstitutoPeriodsOrderedAsync(ct);
        return ordered.Count > 0 ? ordered[0] : null;
    }

    public async Task<string?> GetActivePeriodIdAsync(CancellationToken ct = default)
    {
        var active = await GetActivePeriodAsync(ct);
        return active?.IdPeriodo;
    }

    public async Task<IReadOnlyList<AcademicPeriodDto>> GetVisiblePeriodsAsync(
        int? limit = null,
        bool includeAll = false,
        CancellationToken ct = default)
    {
        var all = await GetAllInstitutoPeriodsOrderedAsync(ct);

        if (includeAll)
            return all;

        var take = limit.HasValue && limit.Value > 0
            ? limit.Value
            : IAcademicPeriodService.DefaultVisibleLimit;

        return all.Take(take).ToList();
    }

    public async Task<AcademicPeriodDto?> GetByIdAsync(string idPeriodo, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(idPeriodo))
            return null;

        var normalized = idPeriodo.Trim();
        var all = await GetAllInstitutoPeriodsOrderedAsync(ct);
        return all.FirstOrDefault(p =>
            string.Equals(p.IdPeriodo, normalized, StringComparison.OrdinalIgnoreCase));
    }

    private async Task<IReadOnlyList<AcademicPeriodDto>> GetAllInstitutoPeriodsOrderedAsync(CancellationToken ct)
    {
        if (_cache != null && _cache.TryGetValue(CacheKeyAllPeriods, out IReadOnlyList<AcademicPeriodDto>? cached) && cached != null)
        {
            return cached;
        }

        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        var periods = await _context.Periodos
            .AsNoTracking()
            .Where(p => p.EsInstituto == 1)
            .OrderByDescending(p => p.Periodoactivoinstituto == 1)
            .ThenByDescending(p => p.Activo == true)
            .ThenByDescending(p => p.FechaInicial <= today && p.FechaFinal >= today)
            .ThenByDescending(p => p.FechaInicial)
            .ThenByDescending(p => p.IdPeriodo)
            .Select(p => new AcademicPeriodDto
            {
                IdPeriodo = p.IdPeriodo,
                Detalle = string.IsNullOrWhiteSpace(p.Detalle) ? p.IdPeriodo : p.Detalle!,
                FechaInicial = p.FechaInicial,
                FechaFinal = p.FechaFinal,
                Activo = p.Activo == true || p.Periodoactivoinstituto == 1,
                Cerrado = p.Cerrado == true,
                EsPeriodoActivoInstituto = p.Periodoactivoinstituto == 1
            })
            .ToListAsync(ct);

        if (_cache != null)
        {
            _cache.Set(CacheKeyAllPeriods, (IReadOnlyList<AcademicPeriodDto>)periods, CacheDuration);
        }

        return periods;
    }
}
