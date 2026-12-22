using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using Diitra.Infrastructure.Common.Storage;
using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public sealed class ProjectExpensesAndScheduleCoverageTests
{
    private static readonly byte[] SamplePdfBytes = { 0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34 };

    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static ClaimsPrincipal BuildUser(int id, string role, bool isAdmin = false)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, id.ToString()),
            new(ClaimTypes.Role, role)
        };
        if (isAdmin) claims.Add(new Claim("es_admin", "true"));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    [Fact]
    public async Task ProjectExpensesService_FullLifecycleAndGlobalSummary_Work()
    {
        await using var ctx = CreateContext(nameof(ProjectExpensesService_FullLifecycleAndGlobalSummary_Work));
        var projUuid = Guid.NewGuid().ToString();

        var carrera = new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS" };
        var conv = new InvConvocatoria
        {
            IdConvocatoria = 1,
            Uuid = "conv-exp-1",
            CodigoConvocatoria = "C-EXP-26",
            Titulo = "Convocatoria 2026",
            Anio = "2026",
            IdPeriodo = "2026-I",
            FechaApertura = new DateOnly(2026, 1, 1),
            FechaCierre = new DateOnly(2026, 12, 31)
        };
        var proj = new InvProyecto
        {
            IdProyecto = 10,
            Uuid = projUuid,
            Titulo = "Proyecto Presupuesto Total",
            CodigoInstitucional = "INV-PROY-26-10",
            Estado = "En Ejecución",
            Modalidad = "INVESTIGACION",
            IdConvocatoria = 1,
            Activo = true,
            PresupuestoEstimado = 1000m
        };

        ctx.Carreras.Add(carrera);
        ctx.InvConvocatorias.Add(conv);
        ctx.InvProyectos.Add(proj);
        ctx.InvProyectosCarreras.Add(new InvProyectoCarrera { IdProyecto = 10, IdCarrera = 1, Modalidad = "PRINCIPAL" });
        ctx.Users.Add(new User { IdUsuario = 1, Nombre = "Director Ejemplo", IdSigafi = "1700000001", Activo = true });
        ctx.InvProyectoParticipantes.Add(new InvProyectoParticipante
        {
            IdProyecto = 10,
            IdUsuario = 1,
            EsDirector = true,
            TipoParticipante = "Docente",
            Activo = true
        });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "1")).ReturnsAsync(true);

        var storageMock = new Mock<IFileStorageService>();
        storageMock.Setup(s => s.ListFiles(It.IsAny<string>())).Returns(Array.Empty<string>());
        storageMock.Setup(s => s.SaveFileAsync(It.IsAny<string>(), It.IsAny<byte[]>(), It.IsAny<string>())).ReturnsAsync("uploads/comp.pdf");

        var svc = new ProjectExpensesService(ctx, orchMock.Object, storageMock.Object, NullLogger<ProjectExpensesService>.Instance);
        var director = BuildUser(1, RbacRoles.Docente);
        var admin = BuildUser(99, RbacRoles.Admin, isAdmin: true);

        // 1. GuardarPresupuestoItemAsync (crear + editar)
        var createdItem = await svc.GuardarPresupuestoItemAsync(projUuid, new GuardarPresupuestoItemRequest
        {
            Categoria = "Equipos y Tecnología",
            Detalle = "Raspberry Pi 5",
            Cantidad = 2,
            ValorUnitario = 150m,
            EsGastoCapital = true
        }, director);
        Assert.True(createdItem.Success);
        Assert.NotNull(createdItem.Data);

        var editedItem = await svc.GuardarPresupuestoItemAsync(projUuid, new GuardarPresupuestoItemRequest
        {
            IdItem = createdItem.Data!.IdItem,
            Categoria = "Equipos y Tecnología",
            Detalle = "Raspberry Pi 5 Pro",
            Cantidad = 3,
            ValorUnitario = 150m,
            EsGastoCapital = true
        }, director);
        Assert.True(editedItem.Success);
        Assert.Equal(450m, editedItem.Data!.ValorTotal);

        // 2. RegistrarGastoAsync + SubirComprobanteGastoAsync + EliminarGastoAsync
        var regGasto = await svc.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest
        {
            IdItem = createdItem.Data.IdItem,
            Descripcion = "Compra placa 1",
            Monto = 150m,
            FechaGasto = DateTime.Today.ToString("yyyy-MM-dd"),
            NumeroFactura = "FAC-001",
            RucProveedor = "1790000001001"
        }, director);
        Assert.True(regGasto.Success);

        var uploadRes = await svc.SubirComprobanteGastoAsync(projUuid, regGasto.Data!.Uuid, "factura.pdf", SamplePdfBytes, director);
        Assert.True(uploadRes.Success);

        // 3. Financiamientos (crear + eliminar)
        var finRes = await svc.GuardarFinanciamientoAsync(projUuid, new GuardarFinanciamientoRequest
        {
            EsIstpet = true,
            Monto = 500m
        }, director);
        Assert.True(finRes.Success);

        // 4. Recursos disponibles
        var recRes = await svc.GuardarRecursosDisponiblesAsync(projUuid, new GuardarRecursosDisponiblesRequest
        {
            Recursos = new List<RecursoDisponibleDto>
            {
                new() { Descripcion = "Laboratorio de Redes", Cantidad = "1", Fuente = "ISTPET" }
            }
        }, director);
        Assert.True(recRes.Success);

        // 5. Liquidación financiera
        var liqRes = await svc.ObtenerLiquidacionFinancieraAsync(projUuid, director);
        Assert.True(liqRes.Success);
        Assert.NotNull(liqRes.Data);

        // 6. Presupuesto Global (solo admin)
        var nonAdminGlobal = await svc.ObtenerPresupuestoGlobalAsync(null, null, null, null, director);
        Assert.False(nonAdminGlobal.Success);
        Assert.Equal(403, nonAdminGlobal.StatusCode);

        var adminGlobal = await svc.ObtenerPresupuestoGlobalAsync("2026", "Software", "INVESTIGACION", "En Ejecución", admin);
        Assert.True(adminGlobal.Success);
        Assert.NotNull(adminGlobal.Data);

        // 7. Eliminar gasto y luego eliminar item
        var delGasto = await svc.EliminarGastoAsync(projUuid, regGasto.Data.Uuid, director);
        Assert.True(delGasto.Success);

        var delItem = await svc.EliminarPresupuestoItemAsync(projUuid, createdItem.Data.IdItem, director);
        Assert.True(delItem.Success);

        var delFin = await svc.EliminarFinanciamientoAsync(projUuid, finRes.Data!.IdFinanciamiento, director);
        Assert.True(delFin.Success);
    }

    [Fact]
    public async Task ProjectScheduleService_ProgressDeleteAndGlobalSummary_Work()
    {
        await using var ctx = CreateContext(nameof(ProjectScheduleService_ProgressDeleteAndGlobalSummary_Work));
        var projUuid = Guid.NewGuid().ToString();

        ctx.Carreras.Add(new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS" });
        ctx.InvConvocatorias.Add(new InvConvocatoria
        {
            IdConvocatoria = 1,
            Uuid = "conv-sch-1",
            CodigoConvocatoria = "C-SCH-26",
            Titulo = "Convocatoria 2026",
            Anio = "2026",
            IdPeriodo = "2026-I",
            FechaApertura = new DateOnly(2026, 1, 1),
            FechaCierre = new DateOnly(2026, 12, 31)
        });
        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 20,
            Uuid = projUuid,
            Titulo = "Proyecto Cronograma",
            Estado = "En Ejecución",
            Modalidad = "INVESTIGACION",
            IdConvocatoria = 1,
            Activo = true
        });
        ctx.InvProyectosCarreras.Add(new InvProyectoCarrera { IdProyecto = 20, IdCarrera = 1, Modalidad = "PRINCIPAL" });
        ctx.InvCronogramas.Add(new InvCronograma
        {
            IdActividad = 100,
            Uuid = Guid.NewGuid(),
            IdProyecto = 20,
            NumeroActividad = 1,
            Descripcion = "Levantamiento de requerimientos",
            Responsable = "Director Ejemplo",
            FechaInicioPrevista = DateOnly.FromDateTime(DateTime.Today.AddDays(-10)),
            FechaFinPrevista = DateOnly.FromDateTime(DateTime.Today.AddDays(-1)),
            Progreso = 40,
            Ponderacion = 1,
            EsEntregableCaces = true
        });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "1")).ReturnsAsync(true);

        var svc = new ProjectScheduleService(ctx, orchMock.Object, NullLogger<ProjectScheduleService>.Instance);
        var director = BuildUser(1, RbacRoles.Docente);
        var admin = BuildUser(99, RbacRoles.Admin, isAdmin: true);

        // Actualizar progreso (clamp > 100 a 100 y valor intermedio)
        var clampedProg = await svc.ActualizarProgresoActividadAsync(projUuid, 100, new ActualizarProgresoActividadRequest { Progreso = 150 }, director);
        Assert.True(clampedProg.Success);
        Assert.Equal(100, clampedProg.Data!.Progreso);

        var okProg = await svc.ActualizarProgresoActividadAsync(projUuid, 100, new ActualizarProgresoActividadRequest
        {
            Progreso = 85,
            Observaciones = "Ajuste por pruebas de campo"
        }, director);
        Assert.True(okProg.Success);
        Assert.Equal(85, okProg.Data!.Progreso);

        // Global summary (non-admin 403, admin 200)
        var nonAdmin = await svc.ObtenerCronogramaGlobalAsync(null, null, null, null, director);
        Assert.False(nonAdmin.Success);
        Assert.Equal(403, nonAdmin.StatusCode);

        var adminGlobal = await svc.ObtenerCronogramaGlobalAsync("2026", "Software", "INVESTIGACION", "En Ejecución", admin);
        Assert.True(adminGlobal.Success);
        Assert.NotNull(adminGlobal.Data);

        // Eliminar actividad
        var delRes = await svc.EliminarActividadAsync(projUuid, 100, director);
        Assert.True(delRes.Success);
        var delMissing = await svc.EliminarActividadAsync(projUuid, 999, director);
        Assert.False(delMissing.Success);
    }
}
