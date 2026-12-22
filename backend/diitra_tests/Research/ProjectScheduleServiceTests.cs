using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.Research;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public class ProjectScheduleServiceTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static ClaimsPrincipal BuildUser(int id, params string[] roles)
    {
        var claims = new List<Claim> { new(ClaimTypes.NameIdentifier, id.ToString()) };
        foreach (var r in roles) claims.Add(new(ClaimTypes.Role, r));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    [Fact]
    public async Task GetCronogramaResumen_ControlaRolesYDobleCiego()
    {
        await using var ctx = CreateContext(nameof(GetCronogramaResumen_ControlaRolesYDobleCiego));
        var projUuid = Guid.NewGuid().ToString();

        ctx.Users.AddRange(
            new User { IdUsuario = 10, Nombre = "Director Test", IdSigafi = "1700000010" },
            new User { IdUsuario = 20, Nombre = "Estudiante Test", IdSigafi = "1700000020" },
            new User { IdUsuario = 30, Nombre = "Revisor Test", IdSigafi = "1700000030" }
        );
        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 1,
            Uuid = projUuid,
            Titulo = "Proyecto Robótica",
            Estado = "En Ejecución",
            Modalidad = "INNOVACION"
        });
        ctx.InvProyectoParticipantes.AddRange(
            new InvProyectoParticipante { IdProyecto = 1, IdUsuario = 10, EsDirector = true, TipoParticipante = "Docente", Activo = true },
            new InvProyectoParticipante { IdProyecto = 1, IdUsuario = 20, EsDirector = false, TipoParticipante = "Estudiante", Activo = true }
        );
        ctx.InvRevisionesPares.Add(new InvRevisionesPares { IdProyecto = 1, IdRevisor = 30, Estado = "Pendiente", EsDobleCiego = true });
        ctx.InvCronogramas.Add(new InvCronograma
        {
            IdActividad = 1,
            Uuid = Guid.NewGuid(),
            IdProyecto = 1,
            NumeroActividad = 1,
            Descripcion = "Diseño de prototipo",
            Responsable = "Director Test",
            Progreso = 50,
            Ponderacion = 1,
            EsEntregableCaces = true
        });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "10")).ReturnsAsync(true);
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "20")).ReturnsAsync(false);
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "30")).ReturnsAsync(false);
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "99")).ReturnsAsync(false);

        var service = new ProjectScheduleService(ctx, orchMock.Object, NullLogger<ProjectScheduleService>.Instance);

        var dirRes = await service.GetCronogramaResumenAsync(projUuid, BuildUser(10, "diitra_docente"));
        Assert.True(dirRes.Success);
        Assert.Equal("DIRECTOR", dirRes.Data!.RolAcceso);
        Assert.True(dirRes.Data.PuedeEditar);
        Assert.Single(dirRes.Data.Actividades);
        Assert.Equal("Director Test", dirRes.Data.Actividades[0].Responsable);

        var estRes = await service.GetCronogramaResumenAsync(projUuid, BuildUser(20, "diitra_estudiante"));
        Assert.True(estRes.Success);
        Assert.Equal("ESTUDIANTE", estRes.Data!.RolAcceso);
        Assert.False(estRes.Data.PuedeEditar);

        var revRes = await service.GetCronogramaResumenAsync(projUuid, BuildUser(30, "diitra_revisor_externo"));
        Assert.True(revRes.Success);
        Assert.Equal("REVISOR", revRes.Data!.RolAcceso);
        Assert.False(revRes.Data.PuedeEditar);
        Assert.Empty(revRes.Data.ParticipantesEquipo);
        Assert.Equal("Investigador (Doble Ciego)", revRes.Data.Actividades[0].Responsable);

        var deniedRes = await service.GetCronogramaResumenAsync(projUuid, BuildUser(99, "diitra_docente"));
        Assert.False(deniedRes.Success);
        Assert.Equal(403, deniedRes.StatusCode);
    }

    [Fact]
    public async Task GuardarYActualizarActividad_ValidaFechasYEditaCorrectamente()
    {
        await using var ctx = CreateContext(nameof(GuardarYActualizarActividad_ValidaFechasYEditaCorrectamente));
        var projUuid = Guid.NewGuid().ToString();

        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 2,
            Uuid = projUuid,
            Titulo = "Proyecto IA",
            Estado = "En Ejecución"
        });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "10")).ReturnsAsync(true);
        var service = new ProjectScheduleService(ctx, orchMock.Object, NullLogger<ProjectScheduleService>.Instance);
        var director = BuildUser(10, "diitra_docente");

        var invalidDate = await service.GuardarActividadAsync(projUuid, new GuardarActividadRequest
        {
            Descripcion = "Prueba fechas",
            FechaInicioPrevista = "2026-06-10",
            FechaFinPrevista = "2026-06-01"
        }, director);
        Assert.False(invalidDate.Success);
        Assert.Equal(400, invalidDate.StatusCode);

        var created = await service.GuardarActividadAsync(projUuid, new GuardarActividadRequest
        {
            Descripcion = "Recolección de datos",
            FechaInicioPrevista = "2026-06-01",
            FechaFinPrevista = "2026-06-15",
            Ponderacion = 2,
            EsEntregableCaces = true
        }, director);
        Assert.True(created.Success);
        Assert.Equal(1, created.Data!.NumeroActividad);

        var updated = await service.ActualizarProgresoActividadAsync(projUuid, created.Data.IdActividad, new ActualizarProgresoActividadRequest
        {
            Progreso = 100,
            Entregable = "Dataset validado"
        }, director);
        Assert.True(updated.Success);
        Assert.Equal("COMPLETADA", updated.Data!.Estado);
        Assert.Equal("Dataset validado", updated.Data.Entregable);
    }

    [Fact]
    public async Task ObtenerCronogramaGlobal_SoloAdminYConsolidaHitos()
    {
        await using var ctx = CreateContext(nameof(ObtenerCronogramaGlobal_SoloAdminYConsolidaHitos));
        ctx.InvProyectos.AddRange(
            new InvProyecto { IdProyecto = 1, Uuid = Guid.NewGuid().ToString(), Titulo = "Inv 1", Modalidad = "INVESTIGACION", Estado = "En Ejecución" },
            new InvProyecto { IdProyecto = 2, Uuid = Guid.NewGuid().ToString(), Titulo = "Innov 1", Modalidad = "INNOVACION", Estado = "En Ejecución" }
        );
        ctx.InvCronogramas.AddRange(
            new InvCronograma { IdActividad = 1, Uuid = Guid.NewGuid(), IdProyecto = 1, NumeroActividad = 1, Descripcion = "A1", Progreso = 100, Ponderacion = 1, EsEntregableCaces = true },
            new InvCronograma { IdActividad = 2, Uuid = Guid.NewGuid(), IdProyecto = 2, NumeroActividad = 1, Descripcion = "A2", Progreso = 20, Ponderacion = 1, EsEntregableCaces = true, FechaFinPrevista = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-5)) }
        );
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        var service = new ProjectScheduleService(ctx, orchMock.Object, NullLogger<ProjectScheduleService>.Instance);

        var denied = await service.ObtenerCronogramaGlobalAsync(null, null, null, null, BuildUser(20, "diitra_docente"));
        Assert.False(denied.Success);
        Assert.Equal(403, denied.StatusCode);

        var ok = await service.ObtenerCronogramaGlobalAsync(null, null, null, null, BuildUser(1, "diitra_admin"));
        Assert.True(ok.Success);
        Assert.Equal(2, ok.Data!.TotalProyectos);
        Assert.Equal(2, ok.Data.HitosCacesTotales);
        Assert.Equal(1, ok.Data.HitosCacesCumplidos);
        Assert.Equal(1, ok.Data.ActividadesAtrasadas);
    }
}
