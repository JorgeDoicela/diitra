using System;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Xunit;

namespace diitra_tests.Common.Academic;

public class AcademicPeriodServiceTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "AcademicPeriods")]
    public async Task GetActivePeriodAsync_PriorizaPeriodoActivoInstitutoYExcluyeNoInstituto()
    {
        await using var context = CreateInMemoryContext(nameof(GetActivePeriodAsync_PriorizaPeriodoActivoInstitutoYExcluyeNoInstituto));

        context.Periodos.AddRange(
            new Periodo
            {
                IdPeriodo = "2027-EXT",
                Detalle = "Externo",
                EsInstituto = 0,
                Periodoactivoinstituto = 1,
                Activo = true,
                FechaInicial = new DateOnly(2027, 1, 1)
            },
            new Periodo
            {
                IdPeriodo = "2026-I",
                Detalle = "Abril 2026 - Septiembre 2026",
                EsInstituto = 1,
                Periodoactivoinstituto = 0,
                Activo = true,
                FechaInicial = new DateOnly(2026, 4, 1)
            },
            new Periodo
            {
                IdPeriodo = "2026-II",
                Detalle = "Octubre 2026 - Marzo 2027",
                EsInstituto = 1,
                Periodoactivoinstituto = 1,
                Activo = false,
                FechaInicial = new DateOnly(2026, 10, 1)
            }
        );
        await context.SaveChangesAsync();

        var sut = new AcademicPeriodService(context);
        var active = await sut.GetActivePeriodAsync();

        Assert.NotNull(active);
        Assert.Equal("2026-II", active!.IdPeriodo);
        Assert.True(active.EsPeriodoActivoInstituto);
        Assert.True(active.Activo);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "AcademicPeriods")]
    public async Task GetVisiblePeriodsAsync_RespetaLimitePorDefectoYIncludeAll()
    {
        await using var context = CreateInMemoryContext(nameof(GetVisiblePeriodsAsync_RespetaLimitePorDefectoYIncludeAll));

        context.Periodos.AddRange(
            new Periodo { IdPeriodo = "2024-I", Detalle = "2024 I", EsInstituto = 1, FechaInicial = new DateOnly(2024, 4, 1) },
            new Periodo { IdPeriodo = "2024-II", Detalle = "2024 II", EsInstituto = 1, FechaInicial = new DateOnly(2024, 10, 1) },
            new Periodo { IdPeriodo = "2025-I", Detalle = "2025 I", EsInstituto = 1, FechaInicial = new DateOnly(2025, 4, 1) },
            new Periodo { IdPeriodo = "2025-II", Detalle = "2025 II", EsInstituto = 1, FechaInicial = new DateOnly(2025, 10, 1), Periodoactivoinstituto = 1 }
        );
        await context.SaveChangesAsync();

        var sut = new AcademicPeriodService(context);

        var defaultList = await sut.GetVisiblePeriodsAsync();
        Assert.Equal(IAcademicPeriodService.DefaultVisibleLimit, defaultList.Count);
        Assert.Equal("2025-II", defaultList[0].IdPeriodo);

        var allList = await sut.GetVisiblePeriodsAsync(includeAll: true);
        Assert.Equal(4, allList.Count);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "AcademicPeriods")]
    public async Task GetByIdAsync_EncuentraPeriodoInsensibleAMayusculas()
    {
        await using var context = CreateInMemoryContext(nameof(GetByIdAsync_EncuentraPeriodoInsensibleAMayusculas));
        context.Periodos.Add(new Periodo
        {
            IdPeriodo = "2026-A",
            Detalle = "Periodo A",
            EsInstituto = 1
        });
        await context.SaveChangesAsync();

        var sut = new AcademicPeriodService(context);
        var found = await sut.GetByIdAsync("2026-a");

        Assert.NotNull(found);
        Assert.Equal("Periodo A", found!.Detalle);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "AcademicPeriods")]
    public async Task CacheEnMemoria_EvitaConsultasRepetidasDentroDeTTL()
    {
        await using var context = CreateInMemoryContext(nameof(CacheEnMemoria_EvitaConsultasRepetidasDentroDeTTL));
        context.Periodos.Add(new Periodo
        {
            IdPeriodo = "2026-I",
            Detalle = "Original",
            EsInstituto = 1,
            Periodoactivoinstituto = 1
        });
        await context.SaveChangesAsync();

        using var memoryCache = new MemoryCache(new MemoryCacheOptions());
        var sut = new AcademicPeriodService(context, memoryCache);

        var first = await sut.GetActivePeriodIdAsync();
        Assert.Equal("2026-I", first);

        // Mutar BD directamente: mientras el caché esté vigente debe servir el resultado cacheado
        context.Periodos.Add(new Periodo
        {
            IdPeriodo = "2027-I",
            Detalle = "Nuevo",
            EsInstituto = 1,
            Periodoactivoinstituto = 1,
            FechaInicial = new DateOnly(2027, 4, 1)
        });
        await context.SaveChangesAsync();

        var second = await sut.GetActivePeriodIdAsync();
        Assert.Equal("2026-I", second);
    }
}
