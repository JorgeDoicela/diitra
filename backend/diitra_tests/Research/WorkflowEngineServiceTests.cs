using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Research;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_application.Research;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public sealed class WorkflowEngineServiceTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static WorkflowEngineService CreateSut(
        DiitraContext ctx,
        Mock<IAcademicPeriodService>? periodMock = null,
        Mock<ISigafiAcademicService>? sigafiMock = null)
    {
        var auditMock = new Mock<IAuditService>();
        var notifMock = new Mock<INotificationService>();
        var sp = new ServiceCollection().BuildServiceProvider();
        var scopeFactory = sp.GetRequiredService<IServiceScopeFactory>();

        periodMock ??= new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AcademicPeriodDto { IdPeriodo = "2026-I", Detalle = "2026-I" });

        sigafiMock ??= new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeachersWithResearchHoursAsync("2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase) { ["1700000001"] = 10m });

        var codeMock = new Mock<IInstitutionalCodeService>();
        codeMock.Setup(c => c.GenerateNextProjectCodeAsync(It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync("INV-PROY-26-01");

        return new WorkflowEngineService(
            ctx,
            auditMock.Object,
            notifMock.Object,
            scopeFactory,
            periodMock.Object,
            sigafiMock.Object,
            codeMock.Object);
    }

    [Fact]
    public async Task TransicionarEstado_PrepropuestaWorkflowAndValidations_Work()
    {
        await using var ctx = CreateContext(nameof(TransicionarEstado_PrepropuestaWorkflowAndValidations_Work));
        var proj = new InvProyecto
        {
            IdProyecto = 1,
            Uuid = "proj-wf-1",
            Titulo = "Proyecto Inicial",
            Estado = "Prepropuesta",
            Modalidad = "INVESTIGACION",
            MetadataCacesJson = """{"descripcionProyecto":"Justificación completa del proyecto."}"""
        };
        ctx.InvProyectos.Add(proj);
        await ctx.SaveChangesAsync();

        var sut = CreateSut(ctx);

        // Proyecto inexistente -> false
        Assert.False(await sut.TransicionarEstadoAsync("missing", "Borrador", 1, "Obs"));

        // Rechazo con observación corta -> falla
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.TransicionarEstadoAsync("proj-wf-1", "Prepropuesta Rechazada", 1, "corta"));

        // Rechazo válido
        Assert.True(await sut.TransicionarEstadoAsync("proj-wf-1", "Prepropuesta Rechazada", 1, "Debe detallar el presupuesto y alcance."));

        // Reenvío a Prepropuesta y aprobación a Borrador
        Assert.True(await sut.TransicionarEstadoAsync("proj-wf-1", "Prepropuesta", 1, "Prepropuesta actualizada"));
        Assert.True(await sut.TransicionarEstadoAsync("proj-wf-1", "Borrador", 1, "Idea aprobada"));

        var traz = (await sut.GetTrazabilidadAsync("proj-wf-1")).ToList();
        Assert.Equal(3, traz.Count);
    }

    [Fact]
    public async Task TransicionarEstado_BorradorAEnviado_ValidaInstrumentosHorasYReversion()
    {
        await using var ctx = CreateContext(nameof(TransicionarEstado_BorradorAEnviado_ValidaInstrumentosHorasYReversion));

        ctx.InvConfigWorkflows.AddRange(
            new InvConfigWorkflow { IdWorkflow = 1, EstadoOrigen = "Borrador", EstadoDestino = "Enviado", Activo = true, ContabilizaCargaHoraria = true },
            new InvConfigWorkflow { IdWorkflow = 2, EstadoOrigen = "Enviado", EstadoDestino = "En Corrección", Activo = true });

        var conv = new InvConvocatoria
        {
            IdConvocatoria = 1,
            Uuid = "conv-1",
            CodigoConvocatoria = "C-2026",
            Titulo = "Convocatoria 2026",
            Anio = "2026",
            IdPeriodo = "2026-I",
            FechaApertura = DateOnly.FromDateTime(DateTime.Today.AddDays(-5)),
            FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(10))
        };
        var docente = new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Docente Uno", TablaSigafi = "profesor", Activo = true };
        var proj = new InvProyecto
        {
            IdProyecto = 2,
            Uuid = "proj-wf-2",
            Titulo = "Proyecto Completo",
            Estado = "Borrador",
            Modalidad = "INNOVACION",
            IdConvocatoria = 1
        };

        ctx.InvConvocatorias.Add(conv);
        ctx.Users.Add(docente);
        ctx.InvProyectos.Add(proj);
        ctx.InvProyectoParticipantes.Add(new InvProyectoParticipante
        {
            IdProyecto = 2,
            IdUsuario = 1,
            TipoParticipante = "Docente",
            Rol = "Director",
            EsDirector = true,
            Activo = true,
            HorasSemanales = 6m
        });
        await ctx.SaveChangesAsync();

        var sut = CreateSut(ctx);

        // Sin protocolo firmado -> falla
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.TransicionarEstadoAsync("proj-wf-2", "Enviado", 1, "Envío"));

        // Agregar protocolo firmado
        var proto = DocumentInstance.Create("PROTOCOLO_INNOVACION", 1, "proj-wf-2", "docente");
        proto.TransitionTo(DocumentState.Signed);
        ctx.DocumentInstances.Add(proto);
        await ctx.SaveChangesAsync();

        // Ahora sí transiciona a Enviado
        Assert.True(await sut.TransicionarEstadoAsync("proj-wf-2", "Enviado", 1, "Enviado a revisión"));

        // Pasar a En Corrección con fecha límite
        Assert.True(await sut.TransicionarEstadoAsync("proj-wf-2", "En Corrección", 1, "Corregir metodología", DateOnly.FromDateTime(DateTime.Today.AddDays(5))));

        // Reversión inmediata En Corrección -> Enviado (restaura firma)
        Assert.True(await sut.TransicionarEstadoAsync("proj-wf-2", "Enviado", 1, "Reversión de devolución técnica"));
    }

    [Fact]
    public async Task TransicionarEstado_ValidacionesAprobacionYFinalizacion_Covered()
    {
        await using var ctx = CreateContext(nameof(TransicionarEstado_ValidacionesAprobacionYFinalizacion_Covered));

        ctx.InvConfigWorkflows.AddRange(
            new InvConfigWorkflow { IdWorkflow = 10, EstadoOrigen = "Borrador", EstadoDestino = "Enviado", Activo = true, ContabilizaCargaHoraria = true },
            new InvConfigWorkflow { IdWorkflow = 11, EstadoOrigen = "Enviado", EstadoDestino = "En Revisión", Activo = true },
            new InvConfigWorkflow { IdWorkflow = 12, EstadoOrigen = "En Revisión", EstadoDestino = "Aprobado", Activo = true },
            new InvConfigWorkflow { IdWorkflow = 13, EstadoOrigen = "Aprobado", EstadoDestino = "Finalizado", Activo = true });

        var convExpirada = new InvConvocatoria
        {
            IdConvocatoria = 20,
            Uuid = "conv-exp",
            CodigoConvocatoria = "C-EXP",
            Titulo = "Conv Expirada",
            Anio = "2025",
            IdPeriodo = "2025-II",
            FechaApertura = DateOnly.FromDateTime(DateTime.Today.AddDays(-60)),
            FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(-1))
        };
        var convFutura = new InvConvocatoria
        {
            IdConvocatoria = 21,
            Uuid = "conv-fut",
            CodigoConvocatoria = "C-FUT",
            Titulo = "Conv Futura",
            Anio = "2026",
            IdPeriodo = "2026-II",
            FechaApertura = DateOnly.FromDateTime(DateTime.Today.AddDays(5)),
            FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(30))
        };
        var convOk = new InvConvocatoria
        {
            IdConvocatoria = 22,
            Uuid = "conv-ok",
            CodigoConvocatoria = "C-OK",
            Titulo = "Conv Ok",
            Anio = "2026",
            IdPeriodo = "2026-I",
            FechaApertura = DateOnly.FromDateTime(DateTime.Today.AddDays(-5)),
            FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(15))
        };
        ctx.InvConvocatorias.AddRange(convExpirada, convFutura, convOk);

        var docente = new User { IdUsuario = 5, IdSigafi = "1700000001", Nombre = "Docente Cinco", TablaSigafi = "profesor", Activo = true };
        ctx.Users.Add(docente);

        var projBadPrep = new InvProyecto { IdProyecto = 10, Uuid = "p-prep-bad", Titulo = "", Estado = "Prepropuesta" };
        var projNoDesc = new InvProyecto { IdProyecto = 11, Uuid = "p-prep-nodesc", Titulo = "Con Titulo", Estado = "Prepropuesta", MetadataCacesJson = "{}" };
        var proj = new InvProyecto
        {
            IdProyecto = 12,
            Uuid = "p-full-12",
            Titulo = "Proyecto Investigación Completo",
            Estado = "Borrador",
            Modalidad = "INVESTIGACION",
            IdConvocatoria = 20
        };
        ctx.InvProyectos.AddRange(projBadPrep, projNoDesc, proj);
        await ctx.SaveChangesAsync();

        var certMock = new Mock<Diitra.Application.Common.Certificates.ICertificateIssuanceService>();
        var services = new ServiceCollection();
        services.AddSingleton(certMock.Object);
        var sp = services.BuildServiceProvider();

        var auditMock = new Mock<IAuditService>();
        var notifMock = new Mock<INotificationService>();
        var periodMock = new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AcademicPeriodDto { IdPeriodo = "2026-I", Detalle = "2026-I" });
        var sigafiMock = new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeachersWithResearchHoursAsync("2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase) { ["1700000001"] = 8m });
        var codeMock = new Mock<IInstitutionalCodeService>();
        codeMock.Setup(c => c.GenerateNextProjectCodeAsync(It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync("INV-PROY-26-99");

        var sut = new WorkflowEngineService(ctx, auditMock.Object, notifMock.Object, sp.GetRequiredService<IServiceScopeFactory>(), periodMock.Object, sigafiMock.Object, codeMock.Object);

        // Prepropuesta sin título / sin descripción
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-prep-bad", "Borrador", 5, "ok"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-prep-nodesc", "Borrador", 5, "ok"));

        // Transición no permitida
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-full-12", "Finalizado", 5, "no"));

        // Convocatoria cerrada
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-full-12", "Enviado", 5, "ok"));

        // Convocatoria futura
        proj.IdConvocatoria = 21;
        await ctx.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-full-12", "Enviado", 5, "ok"));

        // Convocatoria ok pero sin investigadores
        proj.IdConvocatoria = 22;
        await ctx.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-full-12", "Enviado", 5, "ok"));

        // Agregar participante con exceso de horas + protocolo + plan
        var part = new InvProyectoParticipante { IdProyecto = 12, IdUsuario = 5, TipoParticipante = "Docente", EsDirector = true, Activo = true, HorasSemanales = 12m };
        ctx.InvProyectoParticipantes.Add(part);
        var proto = DocumentInstance.Create("PROTOCOLO_INVESTIGACION", 1, "p-full-12", "docente", """{"Titulo":"Proyecto"}""");
        proto.TransitionTo(DocumentState.Signed);
        var plan = DocumentInstance.Create("PLAN_APRENDIZAJE", 1, "p-full-12", "docente");
        plan.TransitionTo(DocumentState.Signed);
        ctx.DocumentInstances.AddRange(proto, plan);
        await ctx.SaveChangesAsync();

        // Excede horas disponibles (12 > 8)
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-full-12", "Enviado", 5, "ok"));

        // Ajustar horas a 4 y completar todo el flujo hasta Finalizado
        part.HorasSemanales = 4m;
        await ctx.SaveChangesAsync();

        Assert.True(await sut.TransicionarEstadoAsync("p-full-12", "Enviado", 5, "Postulado"));
        Assert.True(await sut.TransicionarEstadoAsync("p-full-12", "En Revisión", 5, "Revisión técnica ok"));
        Assert.True(await sut.TransicionarEstadoAsync("p-full-12", "Aprobado", 5, "Aprobado por pares"));
        Assert.Equal("INV-PROY-26-99", proj.CodigoInstitucional);

        Assert.True(await sut.TransicionarEstadoAsync("p-full-12", "Finalizado", 5, "Cierre CACES"));
        certMock.Verify(c => c.IssueProjectCompletionCertificatesAsync(12, It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Once);

        // Reversión expirada (>25s)
        var allTraz = await ctx.InvTrazabilidadProyectos.Where(t => t.IdProyecto == 12).ToListAsync();
        foreach (var t in allTraz) t.FechaTransicion = DateTime.Now.AddSeconds(-60);
        await ctx.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.TransicionarEstadoAsync("p-full-12", "Aprobado", 5, "Reversión tardía"));
    }
}
