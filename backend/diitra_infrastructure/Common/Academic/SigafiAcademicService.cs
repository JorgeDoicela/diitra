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
/// Implementación centralizada y de solo lectura sobre tablas académicas de SIGAFI
/// (`subcategorias_actividades`, `profesores_carreras_periodos`, `profesores_actividades`).
/// </summary>
public sealed class SigafiAcademicService : ISigafiAcademicService
{
    private const string CacheKeyResearchSubcat = "diitra:sigafi:research_subcat_id";
    private static readonly TimeSpan SubcatCacheDuration = TimeSpan.FromMinutes(10);

    private readonly DiitraContext _context;
    private readonly IAcademicPeriodService _academicPeriodService;
    private readonly IMemoryCache? _cache;

    public SigafiAcademicService(
        DiitraContext context,
        IAcademicPeriodService? academicPeriodService = null,
        IMemoryCache? cache = null)
    {
        _context = context;
        _academicPeriodService = academicPeriodService ?? new AcademicPeriodService(context, cache);
        _cache = cache;
    }

    public async Task<int> GetResearchSubcategoryIdAsync(CancellationToken ct = default)
    {
        if (_cache != null && _cache.TryGetValue(CacheKeyResearchSubcat, out int cachedId) && cachedId > 0)
        {
            return cachedId;
        }

        var subcategorias = await _context.SubcategoriasActividades
            .AsNoTracking()
            .Where(s => s.Subcategoria != null)
            .Select(s => new { s.IdSubcategoria, s.Subcategoria })
            .ToListAsync(ct);

        var foundId = subcategorias
            .Where(s => s.Subcategoria!.Contains("investiga", StringComparison.OrdinalIgnoreCase)
                        || s.Subcategoria!.Contains("i+d", StringComparison.OrdinalIgnoreCase))
            .Select(s => s.IdSubcategoria)
            .FirstOrDefault();

        var resolvedId = foundId > 0 ? foundId : ISigafiAcademicService.DefaultResearchSubcategoryId;

        if (_cache != null)
        {
            _cache.Set(CacheKeyResearchSubcat, resolvedId, SubcatCacheDuration);
        }

        return resolvedId;
    }

    public async Task<IReadOnlyList<TeacherCareerLinkDto>> GetTeacherCareersAsync(
        IEnumerable<string> teacherCedulas,
        string? periodId = null,
        CancellationToken ct = default)
    {
        var normalizedCedulas = teacherCedulas
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (normalizedCedulas.Count == 0)
            return Array.Empty<TeacherCareerLinkDto>();

        var effectivePeriodId = string.IsNullOrWhiteSpace(periodId)
            ? await _academicPeriodService.GetActivePeriodIdAsync(ct)
            : periodId.Trim();

        if (string.IsNullOrEmpty(effectivePeriodId))
            return Array.Empty<TeacherCareerLinkDto>();

        var rows = await _context.ProfesoresCarrerasPeriodos
            .AsNoTracking()
            .Where(pc => pc.IdPeriodo == effectivePeriodId
                         && pc.EsActivo == 1
                         && pc.IdCarrera != null
                         && pc.IdProfesor != null
                         && normalizedCedulas.Contains(pc.IdProfesor.Trim()))
            .Select(pc => new TeacherCareerLinkDto
            {
                IdProfesor = pc.IdProfesor!.Trim(),
                IdCarrera = pc.IdCarrera!.Value,
                NombreCarrera = pc.IdCarreraNavigation != null && !string.IsNullOrWhiteSpace(pc.IdCarreraNavigation.Carrera1)
                    ? pc.IdCarreraNavigation.Carrera1
                    : string.Empty
            })
            .ToListAsync(ct);

        return rows;
    }

    public async Task<IReadOnlyDictionary<string, decimal>> GetTeachersWithResearchHoursAsync(
        string? periodId = null,
        CancellationToken ct = default)
    {
        var result = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);

        var effectivePeriodId = string.IsNullOrWhiteSpace(periodId)
            ? await _academicPeriodService.GetActivePeriodIdAsync(ct)
            : periodId.Trim();

        if (string.IsNullOrEmpty(effectivePeriodId))
            return result;

        var researchSubcatId = await GetResearchSubcategoryIdAsync(ct);

        var rows = await _context.ProfesoresActividades
            .AsNoTracking()
            .Where(pa => pa.IdPeriodo == effectivePeriodId
                         && pa.IdSubcategoria == researchSubcatId
                         && pa.IdProfesor != null
                         && (pa.HorasSemana ?? 0) > 0)
            .Select(pa => new { pa.IdProfesor, Horas = (decimal?)pa.HorasSemana ?? 0m })
            .ToListAsync(ct);

        foreach (var row in rows)
        {
            var cedula = row.IdProfesor!.Trim();
            if (string.IsNullOrEmpty(cedula) || row.Horas <= 0m) continue;
            result[cedula] = result.GetValueOrDefault(cedula, 0m) + row.Horas;
        }

        return result;
    }

    public async Task<IReadOnlyDictionary<string, decimal>> GetTeacherResearchHoursAsync(
        IEnumerable<string> teacherCedulas,
        string? periodId = null,
        CancellationToken ct = default)
    {
        var normalizedCedulas = new HashSet<string>(
            teacherCedulas
                .Where(c => !string.IsNullOrWhiteSpace(c))
                .Select(c => c.Trim()),
            StringComparer.OrdinalIgnoreCase);

        var result = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        if (normalizedCedulas.Count == 0)
            return result;

        var allWithHours = await GetTeachersWithResearchHoursAsync(periodId, ct);
        foreach (var kv in allWithHours)
        {
            if (normalizedCedulas.Contains(kv.Key))
            {
                result[kv.Key] = kv.Value;
            }
        }

        return result;
    }
}
