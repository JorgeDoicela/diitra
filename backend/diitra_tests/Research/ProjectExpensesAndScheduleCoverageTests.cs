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

    [Fact]
    public async Task ProjectExpensesService_ValidationsRolesEditAndGlobalLoop_Covered()
    {
        await using var ctx = CreateContext(nameof(ProjectExpensesService_ValidationsRolesEditAndGlobalLoop_Covered));
        var projUuid = Guid.NewGuid().ToString();

        var carrera = new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS" };
        var conv = new InvConvocatoria
        {
            IdConvocatoria = 1,
            Uuid = "conv-exp-2",
            CodigoConvocatoria = "C-EXP-26-2",
            Titulo = "Convocatoria 2026",
            Anio = "2026",
            IdPeriodo = "2026-I",
            FechaApertura = new DateOnly(2026, 1, 1),
            FechaCierre = new DateOnly(2026, 12, 31)
        };
        var proj = new InvProyecto
        {
            IdProyecto = 30,
            Uuid = projUuid,
            Titulo = "Proyecto Validaciones",
            Estado = "En Ejecución",
            Modalidad = "INVESTIGACION",
            IdConvocatoria = 1,
            Activo = true,
            FinanciamientosJson = """[{"id_financiamiento":1,"es_istpet":true,"monto":300},{"id_financiamiento":2,"es_istpet":false,"nombre_empresa":"ACME","monto":200},{"id_financiamiento":3,"es_istpet":false,"otras_fuentes":"ONG","monto":100}]"""
        };
        var projClosed = new InvProyecto
        {
            IdProyecto = 31,
            Uuid = "proj-closed-1",
            Titulo = "Proyecto Cerrado",
            Estado = "Finalizado",
            Modalidad = "INVESTIGACION",
            IdConvocatoria = 1,
            Activo = true
        };
        ctx.Carreras.Add(carrera);
        ctx.InvConvocatorias.Add(conv);
        ctx.InvProyectos.AddRange(proj, projClosed);
        ctx.InvProyectosCarreras.Add(new InvProyectoCarrera { IdProyecto = 30, IdCarrera = 1, Modalidad = "PRINCIPAL" });
        ctx.Users.AddRange(
            new User { IdUsuario = 1, Nombre = "Director", Activo = true },
            new User { IdUsuario = 2, Nombre = "CoInv", Activo = true },
            new User { IdUsuario = 3, Nombre = "Est", Activo = true },
            new User { IdUsuario = 4, Nombre = "Revisor", Activo = true });
        ctx.InvProyectoParticipantes.AddRange(
            new InvProyectoParticipante { IdProyecto = 30, IdUsuario = 1, EsDirector = true, TipoParticipante = "Docente", Activo = true },
            new InvProyectoParticipante { IdProyecto = 30, IdUsuario = 2, EsDirector = false, TipoParticipante = "Docente", Activo = true },
            new InvProyectoParticipante { IdProyecto = 30, IdUsuario = 3, EsDirector = false, TipoParticipante = "Estudiante", Activo = true },
            new InvProyectoParticipante { IdProyecto = 31, IdUsuario = 2, EsDirector = false, TipoParticipante = "Docente", Activo = true });
        ctx.InvRevisionesPares.Add(new InvRevisionesPares { IdRevision = 1, IdProyecto = 30, IdRevisor = 4, EsDobleCiego = true });
        var item = new InvPresupuestoItem { IdItem = 50, IdProyecto = 30, Categoria = "Equipos", IdPartida = "P-01", Detalle = "Sensor", Cantidad = 1, ValorUnitario = 100m, ValorTotal = 100m, EsGastoCapital = true };
        ctx.InvPresupuestoItems.Add(item);
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsProjectDirectorAsync(projUuid, "1")).ReturnsAsync(true);
        var storageMock = new Mock<IFileStorageService>();
        storageMock.Setup(s => s.ListFiles(It.IsAny<string>())).Returns(Array.Empty<string>());
        storageMock.Setup(s => s.SaveFileAsync(It.IsAny<string>(), It.IsAny<byte[]>(), It.IsAny<string>())).ReturnsAsync("uploads/ok.pdf");

        var svc = new ProjectExpensesService(ctx, orchMock.Object, storageMock.Object, NullLogger<ProjectExpensesService>.Instance);
        var admin = BuildUser(99, RbacRoles.Admin, isAdmin: true);
        var coInv = BuildUser(2, RbacRoles.Docente);
        var est = BuildUser(3, RbacRoles.Estudiante);
        var revisor = BuildUser(4, RbacRoles.RevisorExterno);
        var outsider = BuildUser(55, RbacRoles.Docente);

        // Accesos GetPresupuestoResumenAsync
        Assert.Equal(404, (await svc.GetPresupuestoResumenAsync("nope", admin)).StatusCode);
        Assert.Equal(403, (await svc.GetPresupuestoResumenAsync(projUuid, outsider)).StatusCode);
        Assert.Equal("CO_INVESTIGADOR", (await svc.GetPresupuestoResumenAsync(projUuid, coInv)).Data!.RolAcceso);
        Assert.Equal("ESTUDIANTE", (await svc.GetPresupuestoResumenAsync(projUuid, est)).Data!.RolAcceso);
        var revRes = await svc.GetPresupuestoResumenAsync(projUuid, revisor);
        Assert.Equal("REVISOR", revRes.Data!.RolAcceso);
        Assert.Empty(revRes.Data.ParticipantesEquipo);

        // Registrar gasto por partida + anti-sobregiro + estado no permitido
        Assert.Equal(400, (await svc.RegistrarGastoAsync(projUuid, null!, coInv)).StatusCode);
        Assert.Equal(400, (await svc.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest { Monto = 0 }, coInv)).StatusCode);
        Assert.Equal(403, (await svc.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest { Monto = 10 }, est)).StatusCode);
        Assert.Equal(400, (await svc.RegistrarGastoAsync("proj-closed-1", new RegistrarGastoRequest { Monto = 10 }, coInv)).StatusCode);
        Assert.Equal(400, (await svc.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest { Monto = 10, Partida = "NO_EXISTE" }, coInv)).StatusCode);
        Assert.Equal(400, (await svc.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest { Monto = 200, Partida = "P-01" }, coInv)).StatusCode);

        var gastoOk = await svc.RegistrarGastoAsync(projUuid, new RegistrarGastoRequest { Monto = 50m, Partida = "P-01", ReferenciaFactura = "F-1" }, coInv);
        Assert.Equal(201, gastoOk.StatusCode);

        // No se puede reducir item debajo del ejecutado ni eliminar item con gastos
        Assert.Equal(400, (await svc.GuardarPresupuestoItemAsync(projUuid, new GuardarPresupuestoItemRequest { IdItem = 50, Detalle = "Sensor", Cantidad = 1, ValorUnitario = 20m }, coInv)).StatusCode);
        Assert.Equal(400, (await svc.EliminarPresupuestoItemAsync(projUuid, 50, coInv)).StatusCode);

        // EditarGastoAsync validaciones y éxito
        Assert.Equal(400, (await svc.EditarGastoAsync(projUuid, "bad-guid", new RegistrarGastoRequest { IdItem = 50, Monto = 10 }, coInv)).StatusCode);
        Assert.Equal(404, (await svc.EditarGastoAsync(projUuid, Guid.NewGuid().ToString(), new RegistrarGastoRequest { IdItem = 50, Monto = 10 }, coInv)).StatusCode);
        Assert.Equal(400, (await svc.EditarGastoAsync(projUuid, gastoOk.Data!.Uuid, new RegistrarGastoRequest { IdItem = 50, Monto = 150 }, coInv)).StatusCode);
        var editedGasto = await svc.EditarGastoAsync(projUuid, gastoOk.Data.Uuid, new RegistrarGastoRequest { IdItem = 50, Monto = 80m, NumeroFactura = "F-2" }, coInv);
        Assert.Equal(200, editedGasto.StatusCode);

        // SubirComprobanteGastoAsync errores
        Assert.Equal(400, (await svc.SubirComprobanteGastoAsync(projUuid, gastoOk.Data.Uuid, "a.pdf", Array.Empty<byte>(), coInv)).StatusCode);
        Assert.Equal(400, (await svc.SubirComprobanteGastoAsync(projUuid, gastoOk.Data.Uuid, "a.exe", SamplePdfBytes, coInv)).StatusCode);
        Assert.Equal(400, (await svc.SubirComprobanteGastoAsync(projUuid, "bad-guid", "a.pdf", SamplePdfBytes, coInv)).StatusCode);

        // Financiamiento crear + edit + 404
        var finCreated = await svc.GuardarFinanciamientoAsync(projUuid, new GuardarFinanciamientoRequest { EsIstpet = true, Monto = 300m }, coInv);
        Assert.Equal(200, finCreated.StatusCode);
        Assert.Equal(200, (await svc.GuardarFinanciamientoAsync(projUuid, new GuardarFinanciamientoRequest { IdFinanciamiento = finCreated.Data!.IdFinanciamiento, EsIstpet = true, Monto = 350m }, coInv)).StatusCode);
        Assert.Equal(404, (await svc.GuardarFinanciamientoAsync(projUuid, new GuardarFinanciamientoRequest { IdFinanciamiento = 999, Monto = 10m }, coInv)).StatusCode);

        // Liquidación VERDE (80%)
        var liq = await svc.ObtenerLiquidacionFinancieraAsync(projUuid, coInv);
        Assert.Equal("VERDE", liq.Data!.SemaforoCaces);

        // Global con filtros exactos que SÍ matchean filas
        var globalRes = await svc.ObtenerPresupuestoGlobalAsync("2026-I", "Desarrollo de Software", "INVESTIGACION", "En Ejecución", admin);
        Assert.True(globalRes.Success);
        Assert.Single(globalRes.Data!.Proyectos);
        Assert.Equal(80m, globalRes.Data.TotalEjecutado);
    }

    [Fact]
    public async Task ProjectScheduleService_ValidationsRolesSaveAndGlobalLoop_Covered()
    {
        await using var ctx = CreateContext(nameof(ProjectScheduleService_ValidationsRolesSaveAndGlobalLoop_Covered));
        var projUuid = Guid.NewGuid().ToString();

        ctx.Carreras.Add(new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS" });
        ctx.InvConvocatorias.Add(new InvConvocatoria
        {
            IdConvocatoria = 1,
            Uuid = "conv-sch-2",
            CodigoConvocatoria = "C-SCH-26-2",
            Titulo = "Convocatoria 2026",
            Anio = "2026",
            IdPeriodo = "2026-I",
            FechaApertura = new DateOnly(2026, 1, 1),
            FechaCierre = new DateOnly(2026, 12, 31)
        });
        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 40,
            Uuid = projUuid,
            Titulo = "Proyecto Cronograma Completo",
            Estado = "En Ejecución",
            Modalidad = "INVESTIGACION",
            IdConvocatoria = 1,
            FechaInicio = new DateOnly(2026, 1, 1),
            FechaFin = new DateOnly(2026, 6, 30),
            Activo = true
        });
        ctx.InvProyectosCarreras.Add(new InvProyectoCarrera { IdProyecto = 40, IdCarrera = 1, Modalidad = "PRINCIPAL" });
        ctx.InvObjetivosProyecto.Add(new InvObjetivoProyecto { IdObjetivo = 7, IdProyecto = 40, EsGeneral = false, Orden = 1, Descripcion = "Diseñar prototipo" });
        ctx.Users.AddRange(
            new User { IdUsuario = 2, Nombre = "CoInv", Activo = true },
            new User { IdUsuario = 3, Nombre = "Est", Activo = true },
            new User { IdUsuario = 4, Nombre = "Revisor", Activo = true });
        ctx.InvProyectoParticipantes.AddRange(
            new InvProyectoParticipante { IdProyecto = 40, IdUsuario = 2, EsDirector = false, TipoParticipante = "Docente", Activo = true },
            new InvProyectoParticipante { IdProyecto = 40, IdUsuario = 3, EsDirector = false, TipoParticipante = "Estudiante", Activo = true });
        ctx.InvRevisionesPares.Add(new InvRevisionesPares { IdRevision = 2, IdProyecto = 40, IdRevisor = 4, EsDobleCiego = true });

        var past = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-5));
        ctx.InvCronogramas.AddRange(
            new InvCronograma { IdActividad = 201, Uuid = Guid.NewGuid(), IdProyecto = 40, IdObjetivo = 7, NumeroActividad = 1, Descripcion = "A1", FechaFinPrevista = past, Progreso = 0, Ponderacion = 1 },
            new InvCronograma { IdActividad = 202, Uuid = Guid.NewGuid(), IdProyecto = 40, IdObjetivo = 7, NumeroActividad = 2, Descripcion = "A2", FechaFinPrevista = past, Progreso = 10, Ponderacion = 1 },
            new InvCronograma { IdActividad = 203, Uuid = Guid.NewGuid(), IdProyecto = 40, IdObjetivo = 7, NumeroActividad = 3, Descripcion = "A3", FechaFinPrevista = past, Progreso = 20, Ponderacion = 1, EsEntregableCaces = true },
            new InvCronograma { IdActividad = 204, Uuid = Guid.NewGuid(), IdProyecto = 40, IdObjetivo = 7, NumeroActividad = 4, Descripcion = "A4", FechaInicioPrevista = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)), Progreso = 0, Ponderacion = 1 });
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        var svc = new ProjectScheduleService(ctx, orchMock.Object, NullLogger<ProjectScheduleService>.Instance);
        var admin = BuildUser(99, RbacRoles.Admin, isAdmin: true);
        var coInv = BuildUser(2, RbacRoles.Docente);
        var est = BuildUser(3, RbacRoles.Estudiante);
        var revisor = BuildUser(4, RbacRoles.RevisorExterno);
        var outsider = BuildUser(55, RbacRoles.Docente);

        // GetCronogramaResumenAsync roles y errores
        Assert.Equal(404, (await svc.GetCronogramaResumenAsync("nope", admin)).StatusCode);
        Assert.Equal(403, (await svc.GetCronogramaResumenAsync(projUuid, outsider)).StatusCode);
        Assert.Equal("ESTUDIANTE", (await svc.GetCronogramaResumenAsync(projUuid, est)).Data!.RolAcceso);
        var revRes = await svc.GetCronogramaResumenAsync(projUuid, revisor);
        Assert.Equal("REVISOR", revRes.Data!.RolAcceso);
        Assert.Equal("ROJO", revRes.Data.SemaforoPlazos);
        Assert.Empty(revRes.Data.ParticipantesEquipo);

        // GuardarActividadAsync validaciones + crear + editar
        Assert.Equal(400, (await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest { Descripcion = "" }, coInv)).StatusCode);
        Assert.Equal(400, (await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest { Descripcion = "X", FechaInicioPrevista = "2026-05-10", FechaFinPrevista = "2026-05-01" }, coInv)).StatusCode);
        Assert.Equal(400, (await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest { Descripcion = "X", Ponderacion = -1 }, coInv)).StatusCode);
        Assert.Equal(403, (await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest { Descripcion = "X" }, est)).StatusCode);
        Assert.Equal(400, (await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest { Descripcion = "X", IdObjetivo = 999 }, coInv)).StatusCode);

        var created = await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest
        {
            Descripcion = "Nueva actividad",
            FechaInicioPrevista = "2026-02-01",
            FechaFinPrevista = "2026-03-01",
            Ponderacion = 2,
            Progreso = 50,
            ColorHex = "#112233",
            EsEntregableCaces = true
        }, coInv);
        Assert.Equal(200, created.StatusCode);

        var edited = await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest
        {
            IdActividad = created.Data!.IdActividad,
            NumeroActividad = 10,
            Descripcion = "Actividad editada",
            IdObjetivo = 7
        }, coInv);
        Assert.Equal(200, edited.StatusCode);
        Assert.Equal(404, (await svc.GuardarActividadAsync(projUuid, new GuardarActividadRequest { IdActividad = 9999, Descripcion = "X" }, coInv)).StatusCode);

        // Global con filtros exactos que matchean
        var globalRes = await svc.ObtenerCronogramaGlobalAsync("2026-I", "Desarrollo de Software", "INVESTIGACION", "En Ejecución", admin);
        Assert.True(globalRes.Success);
        Assert.Single(globalRes.Data!.Proyectos);
        Assert.Equal("ROJO", globalRes.Data.SemaforoGlobal);
    }
}
