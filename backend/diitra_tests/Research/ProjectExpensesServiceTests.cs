using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using Diitra.Infrastructure.Common.Storage;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.Research;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public class ProjectExpensesServiceTests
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
    public async Task GetPresupuestoResumen_PermiteLecturaAEstudianteYRevisorSinEdicion()
    {
        await using var ctx = CreateContext(nameof(GetPresupuestoResumen_PermiteLecturaAEstudianteYRevisorSinEdicion));
        var projUuid = Guid.NewGuid().ToString();

        ctx.Users.AddRange(
            new User { IdUsuario = 10, Nombre = "Director Test", IdSigafi = "1700000001" },
            new User { IdUsuario = 20, Nombre = "Estudiante Test", IdSigafi = "1700000002" },
            new User { IdUsuario = 30, Nombre = "Revisor Test", IdSigafi = "1700000003" }
        );
        var project = new InvProyecto
        {
            IdProyecto = 1,
            Uuid = projUuid,
            Titulo = "Proyecto IA",
            Estado = "En Ejecución",
            Modalidad = "INNOVACION"
        };
        ctx.InvProyectos.Add(project);
        ctx.InvProyectoParticipantes.AddRange(
            new InvProyectoParticipante { IdProyecto = 1, IdUsuario = 10, EsDirector = true, TipoParticipante = "Docente", Activo = true },
            new InvProyectoParticipante { IdProyecto = 1, IdUsuario = 20, EsDirector = false, TipoParticipante = "Estudiante", Activo = true }
        );
        ctx.InvRevisionesPares.Add(new InvRevisionesPares { IdProyecto = 1, IdRevisor = 30, Estado = "Pendiente", EsDobleCiego = true });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "10")).ReturnsAsync(true);
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "20")).ReturnsAsync(false);
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "30")).ReturnsAsync(false);
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "99")).ReturnsAsync(false);

        var storageMock = new Mock<IFileStorageService>();
        storageMock.Setup(s => s.ListFiles(It.IsAny<string>())).Returns(Array.Empty<string>());

        var service = new ProjectExpensesService(ctx, orchMock.Object, storageMock.Object, NullLogger<ProjectExpensesService>.Instance);

        var dirRes = await service.GetPresupuestoResumenAsync(projUuid, BuildUser(10, "diitra_docente"));
        Assert.True(dirRes.Success);
        Assert.Equal("DIRECTOR", dirRes.Data!.RolAcceso);
        Assert.True(dirRes.Data.PuedeEditarPlanificacion);
        Assert.True(dirRes.Data.PuedeRegistrarGastos);

        var estRes = await service.GetPresupuestoResumenAsync(projUuid, BuildUser(20, "diitra_estudiante"));
        Assert.True(estRes.Success);
        Assert.Equal("ESTUDIANTE", estRes.Data!.RolAcceso);
        Assert.False(estRes.Data.PuedeEditarPlanificacion);
        Assert.False(estRes.Data.PuedeRegistrarGastos);

        var revRes = await service.GetPresupuestoResumenAsync(projUuid, BuildUser(30, "diitra_revisor_externo"));
        Assert.True(revRes.Success);
        Assert.Equal("REVISOR", revRes.Data!.RolAcceso);
        Assert.False(revRes.Data.PuedeEditarPlanificacion);
        Assert.False(revRes.Data.PuedeRegistrarGastos);
        Assert.Empty(revRes.Data.ParticipantesEquipo);

        var outsiderRes = await service.GetPresupuestoResumenAsync(projUuid, BuildUser(99, "diitra_docente"));
        Assert.False(outsiderRes.Success);
        Assert.Equal(403, outsiderRes.StatusCode);
    }

    [Fact]
    public async Task RegistrarYEditarGasto_RespetaControlAntiSobregiroYRecalculaEjecucion()
    {
        await using var ctx = CreateContext(nameof(RegistrarYEditarGasto_RespetaControlAntiSobregiroYRecalculaEjecucion));
        var projUuid = Guid.NewGuid().ToString();

        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 2,
            Uuid = projUuid,
            Titulo = "Proyecto Sensor IoT",
            Estado = "En Ejecución"
        });
        ctx.InvPresupuestoItems.Add(new InvPresupuestoItem
        {
            IdItem = 5,
            IdProyecto = 2,
            Categoria = "Componentes Electrónicos e IoT",
            Detalle = "Sensores",
            Cantidad = 2,
            ValorUnitario = 100,
            ValorTotal = 200,
            EsGastoCapital = true
        });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "10")).ReturnsAsync(true);
        var storageMock = new Mock<IFileStorageService>();
        storageMock.Setup(s => s.ListFiles(It.IsAny<string>())).Returns(Array.Empty<string>());

        var service = new ProjectExpensesService(ctx, orchMock.Object, storageMock.Object, NullLogger<ProjectExpensesService>.Instance);
        var user = BuildUser(10, "diitra_docente");

        var failOver = await service.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest
        {
            IdItem = 5,
            Monto = 250,
            Descripcion = "Exceso"
        }, user);
        Assert.False(failOver.Success);
        Assert.Equal(400, failOver.StatusCode);

        var okCreate = await service.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest
        {
            IdItem = 5,
            Monto = 120,
            Descripcion = "Compra parcial",
            RucProveedor = "1790011223001"
        }, user);
        Assert.True(okCreate.Success);
        Assert.Equal(120, okCreate.Data!.Monto);

        var okEdit = await service.EditarGastoAsync(projUuid, okCreate.Data.Uuid, new RegistrarGastoRequest
        {
            IdItem = 5,
            Monto = 180,
            Descripcion = "Compra ajustada",
            RucProveedor = "1790011223001"
        }, user);
        Assert.True(okEdit.Success);
        Assert.Equal(180, okEdit.Data!.Monto);

        var proj = await ctx.InvProyectos.FirstAsync(p => p.IdProyecto == 2);
        Assert.Equal(180, proj.ValorEjecucion);
    }

    [Fact]
    public async Task ObtenerPresupuestoGlobal_SoloAdminYConsolidaProyectos()
    {
        await using var ctx = CreateContext(nameof(ObtenerPresupuestoGlobal_SoloAdminYConsolidaProyectos));
        ctx.InvProyectos.AddRange(
            new InvProyecto { IdProyecto = 1, Uuid = Guid.NewGuid().ToString(), Titulo = "Inv 1", Modalidad = "INVESTIGACION", Estado = "En Ejecución" },
            new InvProyecto { IdProyecto = 2, Uuid = Guid.NewGuid().ToString(), Titulo = "Innov 1", Modalidad = "INNOVACION", Estado = "Borrador" }
        );
        ctx.InvPresupuestoItems.AddRange(
            new InvPresupuestoItem { IdItem = 1, IdProyecto = 1, Categoria = "Equipos", Detalle = "Eq 1", Cantidad = 1, ValorUnitario = 500, ValorTotal = 500, EsGastoCapital = true },
            new InvPresupuestoItem { IdItem = 2, IdProyecto = 2, Categoria = "Prototipo", Detalle = "Prot 1", Cantidad = 1, ValorUnitario = 300, ValorTotal = 300, EsGastoCapital = false }
        );
        ctx.InvGastos.Add(new InvGasto { IdGasto = 1, Uuid = Guid.NewGuid(), IdProyecto = 1, IdItem = 1, Monto = 400, FechaGasto = DateOnly.FromDateTime(DateTime.UtcNow) });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        var storageMock = new Mock<IFileStorageService>();
        var service = new ProjectExpensesService(ctx, orchMock.Object, storageMock.Object, NullLogger<ProjectExpensesService>.Instance);

        var denied = await service.ObtenerPresupuestoGlobalAsync(null, null, null, null, BuildUser(20, "diitra_docente"));
        Assert.False(denied.Success);
        Assert.Equal(403, denied.StatusCode);

        var ok = await service.ObtenerPresupuestoGlobalAsync(null, null, null, null, BuildUser(1, "diitra_admin"));
        Assert.True(ok.Success);
        Assert.Equal(2, ok.Data!.TotalProyectos);
        Assert.Equal(800, ok.Data.TotalPlanificado);
        Assert.Equal(400, ok.Data.TotalEjecutado);
        Assert.Equal(500, ok.Data.TotalGastoCapital);
        Assert.Equal(300, ok.Data.TotalGastoCorriente);
    }

    [Fact]
    public async Task EliminarGastoYComprobante_BloqueaEstadoFinalizadoYExtensionNoPermitida()
    {
        await using var ctx = CreateContext(nameof(EliminarGastoYComprobante_BloqueaEstadoFinalizadoYExtensionNoPermitida));
        var projUuid = Guid.NewGuid().ToString();
        var gastoUuid = Guid.NewGuid();

        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 3,
            Uuid = projUuid,
            Titulo = "Proyecto Cerrado",
            Estado = "Finalizado"
        });
        ctx.InvPresupuestoItems.Add(new InvPresupuestoItem
        {
            IdItem = 9,
            IdProyecto = 3,
            Categoria = "Equipos",
            Detalle = "Osciloscopio",
            Cantidad = 1,
            ValorUnitario = 400,
            ValorTotal = 400
        });
        ctx.InvGastos.Add(new InvGasto
        {
            IdGasto = 9,
            Uuid = gastoUuid,
            IdProyecto = 3,
            IdItem = 9,
            Monto = 400,
            FechaGasto = DateOnly.FromDateTime(DateTime.UtcNow)
        });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "10")).ReturnsAsync(true);
        var storageMock = new Mock<IFileStorageService>();
        storageMock.Setup(s => s.ListFiles(It.IsAny<string>())).Returns(Array.Empty<string>());

        var service = new ProjectExpensesService(ctx, orchMock.Object, storageMock.Object, NullLogger<ProjectExpensesService>.Instance);
        var director = BuildUser(10, "diitra_docente");

        var delRes = await service.EliminarGastoAsync(projUuid, gastoUuid.ToString(), director);
        Assert.False(delRes.Success);
        Assert.Equal(400, delRes.StatusCode);

        var badExtRes = await service.SubirComprobanteGastoAsync(projUuid, gastoUuid.ToString(), "virus.exe", new byte[] { 1, 2, 3 }, director);
        Assert.False(badExtRes.Success);
        Assert.Equal(400, badExtRes.StatusCode);

        var closedUploadRes = await service.SubirComprobanteGastoAsync(projUuid, gastoUuid.ToString(), "factura.pdf", new byte[] { 1, 2, 3 }, director);
        Assert.False(closedUploadRes.Success);
        Assert.Equal(400, closedUploadRes.StatusCode);
    }
}
