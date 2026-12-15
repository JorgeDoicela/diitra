using System;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Xunit;

namespace diitra_tests.Common.Academic;

public class SigafiAcademicServiceTests
{
    private static readonly string[] TestTeacherCedulas = ["1700000001", "1700000002"];
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiAcademic")]
    public async Task GetResearchSubcategoryIdAsync_EncuentraSubcategoriaYUsaFallbackCuandoNoExiste()
    {
        await using var ctxWithData = CreateInMemoryContext(nameof(GetResearchSubcategoryIdAsync_EncuentraSubcategoriaYUsaFallbackCuandoNoExiste) + "_1");
        ctxWithData.SubcategoriasActividades.AddRange(
            new SubcategoriasActividade { IdSubcategoria = 3, Subcategoria = "Docencia" },
            new SubcategoriasActividade { IdSubcategoria = 12, Subcategoria = "Investigación y Desarrollo I+D" }
        );
        await ctxWithData.SaveChangesAsync();

        var sut1 = new SigafiAcademicService(ctxWithData);
        Assert.Equal(12, await sut1.GetResearchSubcategoryIdAsync());

        await using var ctxEmpty = CreateInMemoryContext(nameof(GetResearchSubcategoryIdAsync_EncuentraSubcategoriaYUsaFallbackCuandoNoExiste) + "_2");
        var sut2 = new SigafiAcademicService(ctxEmpty);
        Assert.Equal(ISigafiAcademicService.DefaultResearchSubcategoryId, await sut2.GetResearchSubcategoryIdAsync());
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiAcademic")]
    public async Task GetTeacherCareersAsync_FiltraPorPeriodoActivoYEsActivo()
    {
        await using var context = CreateInMemoryContext(nameof(GetTeacherCareersAsync_FiltraPorPeriodoActivoYEsActivo));

        context.Periodos.Add(new Periodo
        {
            IdPeriodo = "2026-I",
            Detalle = "Abril - Septiembre 2026",
            EsInstituto = 1,
            Periodoactivoinstituto = 1
        });
        context.Carreras.Add(new Carrera
        {
            IdCarrera = 10,
            Carrera1 = "Desarrollo de Software",
            EsInstituto = 1
        });
        context.ProfesoresCarrerasPeriodos.AddRange(
            new ProfesoresCarrerasPeriodo
            {
                IdProfesoresCarrerasPeriodos = 1,
                IdProfesor = "1700000001",
                IdPeriodo = "2026-I",
                IdCarrera = 10,
                EsActivo = 1
            },
            new ProfesoresCarrerasPeriodo
            {
                IdProfesoresCarrerasPeriodos = 2,
                IdProfesor = "1700000001",
                IdPeriodo = "2025-I",
                IdCarrera = 10,
                EsActivo = 1
            },
            new ProfesoresCarrerasPeriodo
            {
                IdProfesoresCarrerasPeriodos = 3,
                IdProfesor = "1700000002",
                IdPeriodo = "2026-I",
                IdCarrera = 10,
                EsActivo = 0
            }
        );
        await context.SaveChangesAsync();

        var sut = new SigafiAcademicService(context);
        var careers = await sut.GetTeacherCareersAsync(TestTeacherCedulas);

        Assert.Single(careers);
        Assert.Equal("1700000001", careers[0].IdProfesor);
        Assert.Equal(10, careers[0].IdCarrera);
        Assert.Equal("Desarrollo de Software", careers[0].NombreCarrera);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiAcademic")]
    public async Task GetTeacherResearchHoursAsync_AgrupaHorasPorCedulaEnPeriodoActivo()
    {
        await using var context = CreateInMemoryContext(nameof(GetTeacherResearchHoursAsync_AgrupaHorasPorCedulaEnPeriodoActivo));

        context.Periodos.Add(new Periodo
        {
            IdPeriodo = "2026-I",
            Detalle = "2026-I",
            EsInstituto = 1,
            Periodoactivoinstituto = 1
        });
        context.SubcategoriasActividades.Add(new SubcategoriasActividade
        {
            IdSubcategoria = 7,
            Subcategoria = "Investigación"
        });
        context.ProfesoresActividades.AddRange(
            new ProfesoresActividade { IdProfesor = "1700000001", IdPeriodo = "2026-I", IdSubcategoria = 7, HorasSemana = 6 },
            new ProfesoresActividade { IdProfesor = "1700000002", IdPeriodo = "2026-I", IdSubcategoria = 7, HorasSemana = 4 },
            new ProfesoresActividade { IdProfesor = "1700000001", IdPeriodo = "2026-I", IdSubcategoria = 3, HorasSemana = 20 }
        );
        await context.SaveChangesAsync();

        using var cache = new MemoryCache(new MemoryCacheOptions());
        var sut = new SigafiAcademicService(context, cache: cache);

        var hours = await sut.GetTeacherResearchHoursAsync(TestTeacherCedulas);

        Assert.Equal(6m, hours["1700000001"]);
        Assert.Equal(4m, hours["1700000002"]);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiAcademic")]
    public async Task GetTeachersWithResearchHoursAsync_ExcluyeHorasCero_OtrosPeriodos_YOtrasSubcategorias()
    {
        await using var context = CreateInMemoryContext(nameof(GetTeachersWithResearchHoursAsync_ExcluyeHorasCero_OtrosPeriodos_YOtrasSubcategorias));

        context.Periodos.Add(new Periodo
        {
            IdPeriodo = "OCT2026",
            Detalle = "OCTUBRE 2026 - MARZO 2027",
            EsInstituto = 1,
            Periodoactivoinstituto = 1
        });
        context.SubcategoriasActividades.Add(new SubcategoriasActividade
        {
            IdSubcategoria = 7,
            Subcategoria = "INVESTIGACION/INNOVACIÓN"
        });
        context.ProfesoresActividades.AddRange(
            new ProfesoresActividade { IdProfesor = " 1700000001 ", IdPeriodo = "OCT2026", IdSubcategoria = 7, HorasSemana = 8 },
            new ProfesoresActividade { IdProfesor = "1700000002", IdPeriodo = "OCT2026", IdSubcategoria = 7, HorasSemana = 0 },
            new ProfesoresActividade { IdProfesor = "1700000003", IdPeriodo = "OCT2026", IdSubcategoria = 7, HorasSemana = null },
            new ProfesoresActividade { IdProfesor = "1700000004", IdPeriodo = "ABR2026", IdSubcategoria = 7, HorasSemana = 10 },
            new ProfesoresActividade { IdProfesor = "1700000005", IdPeriodo = "OCT2026", IdSubcategoria = 1, HorasSemana = 12 }
        );
        await context.SaveChangesAsync();

        using var cache = new MemoryCache(new MemoryCacheOptions());
        var sut = new SigafiAcademicService(context, cache: cache);

        var allActive = await sut.GetTeachersWithResearchHoursAsync();

        Assert.Single(allActive);
        Assert.Equal(8m, allActive["1700000001"]);
        Assert.False(allActive.ContainsKey("1700000002"));
        Assert.False(allActive.ContainsKey("1700000003"));
        Assert.False(allActive.ContainsKey("1700000004"));
        Assert.False(allActive.ContainsKey("1700000005"));

        var abr2026 = await sut.GetTeachersWithResearchHoursAsync("ABR2026");
        Assert.Single(abr2026);
        Assert.Equal(10m, abr2026["1700000004"]);
    }
}
