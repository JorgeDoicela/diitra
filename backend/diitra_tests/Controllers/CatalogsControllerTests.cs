using System;
using System.Linq;
using System.Threading.Tasks;
using System.Collections.Generic;
using Xunit;
using Microsoft.EntityFrameworkCore;
using diitra_infrastructure.data.models;

namespace diitra_tests.Controllers;

/// <summary>
/// Tests unitarios para catalogos e indicadores del sistema.
/// Valida la consulta de catalogos institucionales:
///  - Catalogos de periodos academicos activos (Activo = true, Cerrado = false)
///  - Proyectos e indicadores por periodo
/// </summary>
public class CatalogsControllerTests
{
    private static readonly string[] ExpectedTopThreePeriods = ["2026-1", "2025-1", "2024-1"];
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Catalogos")]
    public async Task PeriodosAcademicos_SoloRetornaPeriodosActivos()
    {
        var dbName = nameof(PeriodosAcademicos_SoloRetornaPeriodosActivos);
        await using var context = CreateInMemoryContext(dbName);

        context.Periodos.AddRange(
            new Periodo { IdPeriodo = "2026-1", Detalle = "Mayo - Octubre 2026", Activo = true,  Cerrado = false },
            new Periodo { IdPeriodo = "2026-2", Detalle = "Noviembre - Abril 2026", Activo = true, Cerrado = false },
            new Periodo { IdPeriodo = "2024-1", Detalle = "2024-I Cerrado",          Activo = false, Cerrado = true }
        );
        await context.SaveChangesAsync();

        var periodosActivos = await context.Periodos
            .Where(p => p.Activo == true && p.Cerrado != true)
            .ToListAsync();

        Assert.Equal(2, periodosActivos.Count);
        Assert.All(periodosActivos, p => Assert.True(p.Activo));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Catalogos")]
    public async Task PeriodoAcademico_BúsquedaPorId_RetornaPeriodoCorrecto()
    {
        var dbName = nameof(PeriodoAcademico_BúsquedaPorId_RetornaPeriodoCorrecto);
        await using var context = CreateInMemoryContext(dbName);

        context.Periodos.Add(new Periodo { IdPeriodo = "2026-REGULAR", Detalle = "Periodo Ordinario", Activo = true });
        await context.SaveChangesAsync();

        var periodo = await context.Periodos.FirstOrDefaultAsync(p => p.IdPeriodo == "2026-REGULAR");
        Assert.NotNull(periodo);
        Assert.Equal("Periodo Ordinario", periodo!.Detalle);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Catalogos")]
    public async Task PeriodosAcademicos_LimitaAMaximoTresPeriodosRecientes()
    {
        var dbName = nameof(PeriodosAcademicos_LimitaAMaximoTresPeriodosRecientes);
        await using var context = CreateInMemoryContext(dbName);

        context.Periodos.AddRange(
            new Periodo { IdPeriodo = "2023-1", Detalle = "2023-I", EsInstituto = 1 },
            new Periodo { IdPeriodo = "2024-1", Detalle = "2024-I", EsInstituto = 1 },
            new Periodo { IdPeriodo = "2025-1", Detalle = "2025-I", EsInstituto = 1 },
            new Periodo { IdPeriodo = "2026-1", Detalle = "2026-I", EsInstituto = 1 }
        );
        await context.SaveChangesAsync();

        var periodService = new diitra_infrastructure.Common.Academic.AcademicPeriodService(context);
        var controller = new diitra_api.Controllers.CatalogsController(context, periodService);
        var result = await controller.GetPeriodos() as Microsoft.AspNetCore.Mvc.OkObjectResult;

        Assert.NotNull(result);
        var periodos = Assert.IsType<IEnumerable<diitra_application.Common.Academic.AcademicPeriodDto>>(result!.Value, exactMatch: false).ToList();
        Assert.Equal(3, periodos.Count);
        Assert.Equal(ExpectedTopThreePeriods, periodos.Select(p => p.IdPeriodo).ToArray());
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Catalogs")]
    public async Task GetPeriodoActivo_RetornaOkONotFound()
    {
        var emptyDb = nameof(GetPeriodoActivo_RetornaOkONotFound) + "_empty";
        await using var emptyCtx = CreateInMemoryContext(emptyDb);
        var emptyController = new diitra_api.Controllers.CatalogsController(
            emptyCtx,
            new diitra_infrastructure.Common.Academic.AcademicPeriodService(emptyCtx));
        Assert.IsType<Microsoft.AspNetCore.Mvc.NotFoundObjectResult>(await emptyController.GetPeriodoActivo());

        var activeDb = nameof(GetPeriodoActivo_RetornaOkONotFound) + "_active";
        await using var activeCtx = CreateInMemoryContext(activeDb);
        activeCtx.Periodos.Add(new Periodo
        {
            IdPeriodo = "2026-1",
            Detalle = "2026-I",
            EsInstituto = 1,
            Periodoactivoinstituto = 1
        });
        await activeCtx.SaveChangesAsync();

        var activeController = new diitra_api.Controllers.CatalogsController(
            activeCtx,
            new diitra_infrastructure.Common.Academic.AcademicPeriodService(activeCtx));
        var ok = Assert.IsType<Microsoft.AspNetCore.Mvc.OkObjectResult>(await activeController.GetPeriodoActivo());
        var dto = Assert.IsType<diitra_application.Common.Academic.AcademicPeriodDto>(ok.Value);
        Assert.Equal("2026-1", dto.IdPeriodo);
    }
}
