using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Microsoft.EntityFrameworkCore;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
[Trait("Feature", "GroupCareerResolver")]
public class GroupCareerResolverServiceTests
{
    private static readonly string[] CedulasMixtas = { "1700000001", "1700000002", "1700000003", "   " };
    private static readonly string[] CedulaDocente = { "1700000001" };
    private static readonly string[] CedulaAlumnoUnico = { "1700000010" };
    private static readonly string[] CedulasAlumnos = { "1700000010", "1700000011", "1700000099" };

    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    public async Task ResolveCareerIdsForCedulasAsync_CombinaDocentesMatriculasYNivelDirecto()
    {
        await using var ctx = CreateContext(nameof(ResolveCareerIdsForCedulasAsync_CombinaDocentesMatriculasYNivelDirecto));
        ctx.Matriculas.Add(new Matricula { IdMatricula = 1, IdAlumno = "1700000002", IdPeriodo = "2026-I", IdNivel = 10, Valida = 1 });
        ctx.Alumnos.Add(new Alumno { IdAlumno = "1700000003", IdNivel = 20 });
        ctx.Cursos.AddRange(
            new Curso { IdNivel = 10, IdCarrera = 100 },
            new Curso { IdNivel = 20, IdCarrera = 200 }
        );
        await ctx.SaveChangesAsync();

        var periodMock = new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AcademicPeriodDto { IdPeriodo = "2026-I", Detalle = "2026-I" });

        var sigafiMock = new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeacherCareersAsync(It.IsAny<IEnumerable<string>>(), "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TeacherCareerLinkDto> { new() { IdProfesor = "1700000001", IdCarrera = 300, NombreCarrera = "Software" } });

        var sut = new GroupCareerResolverService(ctx, periodMock.Object, sigafiMock.Object);

        // Lista vacía
        Assert.Empty(await sut.ResolveCareerIdsForCedulasAsync(Array.Empty<string>()));

        // Combinación docentes + alumnos matrícula + alumno nivel directo
        var ids = await sut.ResolveCareerIdsForCedulasAsync(CedulasMixtas);
        Assert.Contains(100, ids);
        Assert.Contains(200, ids);
        Assert.Contains(300, ids);

        // Sin periodo activo
        periodMock.Setup(p => p.GetActivePeriodAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync((AcademicPeriodDto?)null);
        Assert.Empty(await sut.ResolveCareerIdsForCedulasAsync(CedulaDocente));
    }

    [Fact]
    public async Task ResolveStudentCareerNamesByCedulaAsync_ResuelveNombresDesdeMatriculaYDirecto()
    {
        await using var ctx = CreateContext(nameof(ResolveStudentCareerNamesByCedulaAsync_ResuelveNombresDesdeMatriculaYDirecto));
        ctx.Matriculas.Add(new Matricula { IdMatricula = 1, IdAlumno = "1700000010", IdPeriodo = "2026-I", IdNivel = 5, Valida = 1 });
        ctx.Alumnos.Add(new Alumno { IdAlumno = "1700000011", IdNivel = 6 });
        ctx.Cursos.AddRange(
            new Curso { IdNivel = 5, IdCarrera = 1 },
            new Curso { IdNivel = 6, IdCarrera = 2 }
        );
        ctx.Carreras.AddRange(
            new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software" },
            new Carrera { IdCarrera = 2, Carrera1 = "Redes y Telecomunicaciones" }
        );
        await ctx.SaveChangesAsync();

        var sut = new GroupCareerResolverService(ctx);

        // Entradas vacías
        Assert.Empty(await sut.ResolveStudentCareerNamesByCedulaAsync(Array.Empty<string>(), "2026-I"));
        Assert.Empty(await sut.ResolveStudentCareerNamesByCedulaAsync(CedulaAlumnoUnico, ""));

        var map = await sut.ResolveStudentCareerNamesByCedulaAsync(CedulasAlumnos, "2026-I");
        Assert.Equal(2, map.Count);
        Assert.Equal("Desarrollo de Software", map["1700000010"]);
        Assert.Equal("Redes y Telecomunicaciones", map["1700000011"]);
    }
}
