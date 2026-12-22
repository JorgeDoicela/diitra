using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Xunit;
using Moq;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using diitra_infrastructure.data.models;

namespace diitra_tests.Research;

/// <summary>
/// Tests unitarios de logica de convocatorias.
/// ConvocatoriaService tiene muchas dependencias (INotificationService, IAuditService, IServiceScopeFactory)
/// por lo que se testea via EF InMemory + logica pura de negocio.
/// Se valida:
///  - Persistencia CRUD de convocatorias en DB InMemory
///  - Logica de vigencia (DateOnly)
///  - Eliminacion logica (Eliminado = true)
/// </summary>
public class ConvocatoriaServiceTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static InvConvocatoria BuildConvocatoria(int id, string titulo, bool eliminado = false, bool vigente = true)
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        return new InvConvocatoria
        {
            IdConvocatoria     = id,
            Uuid               = Guid.NewGuid().ToString(),
            CodigoConvocatoria = $"CONV-{id:D4}",
            Titulo             = titulo,
            IdPeriodo          = "2026-1",
            Anio               = "2026",
            Estado             = vigente ? "Abierta" : "Cerrada",
            FechaApertura      = vigente ? today.AddDays(-5) : today.AddDays(-60),
            FechaCierre        = vigente ? today.AddDays(25) : today.AddDays(-1),
            Eliminado          = eliminado
        };
    }

    // ─── Persistencia en BD ───────────────────────────────────────────────────

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public async Task Convocatoria_Persistencia_CrearYLeer()
    {
        var dbName = nameof(Convocatoria_Persistencia_CrearYLeer);
        await using var context = CreateInMemoryContext(dbName);
        context.InvConvocatorias.Add(BuildConvocatoria(1, "Convocatoria Test 2026"));
        await context.SaveChangesAsync();

        var saved = await context.InvConvocatorias.FirstOrDefaultAsync(c => c.IdConvocatoria == 1);
        Assert.NotNull(saved);
        Assert.Equal("Convocatoria Test 2026", saved!.Titulo);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public async Task Convocatoria_FiltroEliminado_ExcluyeEliminadas()
    {
        var dbName = nameof(Convocatoria_FiltroEliminado_ExcluyeEliminadas);
        await using var context = CreateInMemoryContext(dbName);
        context.InvConvocatorias.AddRange(
            BuildConvocatoria(1, "Activa A",    eliminado: false),
            BuildConvocatoria(2, "Activa B",    eliminado: false),
            BuildConvocatoria(3, "Eliminada C", eliminado: true)
        );
        await context.SaveChangesAsync();

        var activas = context.InvConvocatorias
            .Where(c => c.Eliminado != true)
            .ToList();

        Assert.Equal(2, activas.Count);
        Assert.All(activas, c => Assert.NotEqual("Eliminada C", c.Titulo));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public async Task Convocatoria_BusquedaPorUuid_RetornaCorrecta()
    {
        var dbName = nameof(Convocatoria_BusquedaPorUuid_RetornaCorrecta);
        await using var context = CreateInMemoryContext(dbName);
        var conv = BuildConvocatoria(10, "Target Uuid");
        context.InvConvocatorias.Add(conv);
        await context.SaveChangesAsync();

        var found = await context.InvConvocatorias.FirstOrDefaultAsync(c => c.Uuid == conv.Uuid);
        Assert.NotNull(found);
        Assert.Equal("Target Uuid", found!.Titulo);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public async Task Convocatoria_EliminacionLogica_CambiaFlag()
    {
        var dbName = nameof(Convocatoria_EliminacionLogica_CambiaFlag);
        await using var context = CreateInMemoryContext(dbName);
        var conv = BuildConvocatoria(20, "A Eliminar", eliminado: false);
        context.InvConvocatorias.Add(conv);
        await context.SaveChangesAsync();

        // Recargar desde el context y aplicar eliminacion logica
        var saved = await context.InvConvocatorias.FindAsync(20);
        Assert.NotNull(saved);
        saved!.Eliminado = true;
        await context.SaveChangesAsync();

        var afterDelete = await context.InvConvocatorias.FindAsync(20);
        Assert.NotNull(afterDelete);
        Assert.True(afterDelete!.Eliminado == true);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public async Task Convocatoria_ListaSinRegistros_RetornaVacio()
    {
        await using var context = CreateInMemoryContext(nameof(Convocatoria_ListaSinRegistros_RetornaVacio));
        var result = context.InvConvocatorias.Where(c => c.Eliminado != true).ToList();
        Assert.Empty(result);
    }

    // ─── Logica de vigencia (pura) ────────────────────────────────────────────

    [Theory]
    [InlineData(-10, 20, true)]
    [InlineData(-30, -1, false)]
    [InlineData(5, 20, false)]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public void EstaVigente_CalculaCorrectamente(int diasApertura, int diasCierre, bool esperado)
    {
        var today    = DateOnly.FromDateTime(DateTime.Today);
        var apertura = today.AddDays(diasApertura);
        var cierre   = today.AddDays(diasCierre);
        Assert.Equal(esperado, apertura <= today && cierre >= today);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public void Convocatoria_CamposPorDefecto_EstadoBorrador()
    {
        var conv = new InvConvocatoria
        {
            IdConvocatoria = 99, Uuid = Guid.NewGuid().ToString(),
            CodigoConvocatoria = "TEST", Titulo = "Test",
            IdPeriodo = "2026-1", Anio = "2026",
            FechaApertura = DateOnly.FromDateTime(DateTime.Today),
            FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(30))
        };
        Assert.Equal("Borrador", conv.Estado); // default value
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatoria")]
    public async Task ConvocatoriaService_ValidationsAutoCloseRestorePurgeAndPublishAudience_Covered()
    {
        var dbName = $"{nameof(ConvocatoriaService_ValidationsAutoCloseRestorePurgeAndPublishAudience_Covered)}_{Guid.NewGuid():N}";
        await using var ctx = CreateInMemoryContext(dbName);

        ctx.InvTiposConvocatoria.AddRange(
            new InvTipoConvocatoria { IdTipoConvocatoria = 101, Nombre = "Investigación", Descripcion = "Desc" },
            new InvTipoConvocatoria { IdTipoConvocatoria = 102, Nombre = "Innovación" });
        ctx.Users.Add(new diitra_domain.Identity.Entities.User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Docente Uno", EmailInstitucional = "doc1@istpet.edu.ec", Activo = true });
        ctx.InvLineasInvestigacion.Add(new InvLineaInvestigacion { IdLinea = 1, Uuid = "lin-conv-1", CodigoLinea = "LIN-C1", NombreLinea = "IA", Activo = true });
        ctx.Set<InvRubrica>().Add(new InvRubrica { IdRubrica = 1, Nombre = "Rúbrica 1", Activo = true });

        ctx.Periodos.AddRange(
            new Periodo { IdPeriodo = "2025-I", Detalle = "2025-I", Activo = false },
            new Periodo { IdPeriodo = "2026-I", Detalle = "2026-I", Activo = true });

        // Convocatoria vencida abierta para SyncExpiredConvocatoriasAsync
        ctx.InvConvocatorias.Add(new InvConvocatoria
        {
            IdConvocatoria = 100,
            Uuid = "conv-expired-100",
            CodigoConvocatoria = "C-EXP-100",
            Titulo = "Expirada",
            Anio = "2025",
            IdPeriodo = "2025-I",
            IdTipoConvocatoria = 101,
            FechaApertura = DateOnly.FromDateTime(DateTime.Today.AddDays(-60)),
            FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(-2)),
            Estado = "Abierta",
            Eliminado = false
        });
        await ctx.SaveChangesAsync();

        var tcsEmail = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var emailDriverMock = new Moq.Mock<diitra_application.Common.Notifications.INotificationDriver>();
        emailDriverMock.SetupGet(d => d.Name).Returns("Email");
        emailDriverMock.Setup(d => d.SendAsync(Moq.It.IsAny<string>(), Moq.It.IsAny<string>(), Moq.It.IsAny<string>(), Moq.It.IsAny<string?>(), Moq.It.IsAny<string?>(), Moq.It.IsAny<System.Collections.Generic.Dictionary<string, string>?>()))
            .Returns(() => { tcsEmail.TrySetResult(true); return Task.CompletedTask; });

        var dirMock = new Moq.Mock<diitra_application.Common.Academic.ISigafiDirectoryService>();
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(diitra_application.Common.Academic.SigafiDirectoryScope.DocentesConHorasInvestigacion, Moq.It.IsAny<string?>(), Moq.It.IsAny<System.Threading.CancellationToken>()))
            .ReturnsAsync(new System.Collections.Generic.List<diitra_application.Common.Academic.SigafiDirectoryPersonDto>());
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(diitra_application.Common.Academic.SigafiDirectoryScope.Docentes, Moq.It.IsAny<string?>(), Moq.It.IsAny<System.Threading.CancellationToken>()))
            .ReturnsAsync(new System.Collections.Generic.List<diitra_application.Common.Academic.SigafiDirectoryPersonDto>
            {
                new() { IdUsuario = 1, NombreCompleto = "Docente Uno", Email = "doc1@istpet.edu.ec" }
            });
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(diitra_application.Common.Academic.SigafiDirectoryScope.AutoridadesYDepartamentos, Moq.It.IsAny<string?>(), Moq.It.IsAny<System.Threading.CancellationToken>()))
            .ReturnsAsync(new System.Collections.Generic.List<diitra_application.Common.Academic.SigafiDirectoryPersonDto>
            {
                new() { IdUsuario = null, NombreCompleto = "Rector", Email = "rector@istpet.edu.ec" }
            });

        var notifMock = new Moq.Mock<diitra_application.Common.Notifications.INotificationService>();
        var auditMock = new Moq.Mock<diitra_application.Security.IAuditService>();
        var periodMock = new Moq.Mock<diitra_application.Common.Academic.IAcademicPeriodService>();
        periodMock.Setup(p => p.GetVisiblePeriodsAsync(It.IsAny<int?>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<diitra_application.Common.Academic.AcademicPeriodDto>
            {
                new() { IdPeriodo = "2026-I", Detalle = "2026-I", Activo = true }
            });

        var services = new Microsoft.Extensions.DependencyInjection.ServiceCollection();
        services.AddScoped(_ => CreateInMemoryContext(dbName));
        services.AddSingleton(emailDriverMock.Object);
        services.AddSingleton(dirMock.Object);
        services.AddSingleton(notifMock.Object);
        var sp = services.BuildServiceProvider();

        var svc = new diitra_infrastructure.Research.ConvocatoriaService(
            ctx,
            notifMock.Object,
            auditMock.Object,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<diitra_infrastructure.Research.ConvocatoriaService>.Instance,
            sp.GetRequiredService<Microsoft.Extensions.DependencyInjection.IServiceScopeFactory>(),
            periodMock.Object);

        // Auto-cierre de convocatoria vencida
        var all = (await svc.GetAllAsync()).ToList();
        Assert.Equal("Cerrada", all.First(c => c.Uuid == "conv-expired-100").Estado);
        Assert.NotNull(await svc.GetByUuidAsync("conv-expired-100"));

        // Intentar abrir expirada falla
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.ChangeStatusAsync("conv-expired-100", "Abierta"));

        // Validaciones de CreateAsync
        var today = DateOnly.FromDateTime(DateTime.Today);
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateAsync(new diitra_application.Research.Dtos.CreateConvocatoriaDto { Titulo = "", Anio = "2026", IdTipoConvocatoria = 101 }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateAsync(new diitra_application.Research.Dtos.CreateConvocatoriaDto { Titulo = "T", Anio = "bad", IdTipoConvocatoria = 101 }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateAsync(new diitra_application.Research.Dtos.CreateConvocatoriaDto { Titulo = "T", Anio = "2026" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateAsync(new diitra_application.Research.Dtos.CreateConvocatoriaDto { Titulo = "T", Anio = "2026", IdTipoConvocatoria = 101, FechaApertura = today.AddDays(5), FechaCierre = today }));

        // Crear convocatoria válida y actualizar cerrándola/reabriéndola
        var uuid = await svc.CreateAsync(new diitra_application.Research.Dtos.CreateConvocatoriaDto
        {
            CodigoConvocatoria = "C-2026-NEW",
            Titulo = "Convocatoria Nueva",
            Anio = "2026",
            IdPeriodo = "2026-I",
            TiposConvocatoriaIds = new System.Collections.Generic.List<int> { 101, 102 },
            FechaApertura = today,
            FechaCierre = today.AddDays(10)
        });

        // UpdateAsync sobre la expirada extendiendo fecha -> reabre automáticamente
        Assert.True(await svc.UpdateAsync("conv-expired-100", new diitra_application.Research.Dtos.CreateConvocatoriaDto
        {
            CodigoConvocatoria = "C-EXP-100",
            Titulo = "Reabierta",
            Anio = "2026",
            IdPeriodo = "2026-I",
            IdTipoConvocatoria = 101,
            FechaApertura = today,
            FechaCierre = today.AddDays(20)
        }));

        // PublishWithAudienceAsync (cubre background dispatch)
        Assert.True(await svc.PublishWithAudienceAsync(uuid, new diitra_application.Research.Dtos.PublishConvocatoriaRequest
        {
            DestinatariosUserIds = new System.Collections.Generic.List<int> { 1 },
            DestinatariosEmails = new System.Collections.Generic.List<string> { "extra@istpet.edu.ec" },
            IncluirDocentesConHoras = true,
            IncluirTodosDocentes = true,
            IncluirAutoridadesYDepartamentos = true
        }));
        await Task.WhenAny(tcsEmail.Task, Task.Delay(1500));

        // Delete -> crear otra con mismo código -> Restore (sufijo _r) -> Purge
        Assert.True(await svc.DeleteAsync(uuid, "1700000001"));
        var uuid2 = await svc.CreateAsync(new diitra_application.Research.Dtos.CreateConvocatoriaDto
        {
            CodigoConvocatoria = "C-2026-NEW",
            Titulo = "Convocatoria Reemplazo",
            Anio = "2026",
            IdPeriodo = "2026-I",
            IdTipoConvocatoria = 101,
            FechaApertura = today,
            FechaCierre = today.AddDays(10)
        });
        Assert.True(await svc.RestoreAsync(uuid, "1700000001"));
        Assert.True(await svc.PurgeAsync(uuid2, "1700000001"));

        // Catálogos y períodos
        Assert.Single(await svc.GetActivePeriodsAsync());
        Assert.NotEmpty(await svc.GetCatalogosTiposAsync());
        Assert.Single(await svc.GetCatalogosRubricasAsync());
        Assert.Single(await svc.GetCatalogosLineasAsync());

        // CRUD tipos validaciones
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateCatalogoTipoAsync(new diitra_application.Research.Dtos.CreateTipoConvocatoriaDto { Nombre = "" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateCatalogoTipoAsync(new diitra_application.Research.Dtos.CreateTipoConvocatoriaDto { Nombre = "Investigación" }));
        var newTipo = await svc.CreateCatalogoTipoAsync(new diitra_application.Research.Dtos.CreateTipoConvocatoriaDto { Nombre = "Vinculación", Descripcion = "Desc" });
        var updTipo = await svc.UpdateCatalogoTipoAsync(newTipo.Id, new diitra_application.Research.Dtos.CreateTipoConvocatoriaDto { Nombre = "Vinculación Edit", Descripcion = "" });
        Assert.Equal("Vinculación Edit", updTipo!.Nombre);
        Assert.True(await svc.DeleteCatalogoTipoAsync(newTipo.Id));
        Assert.False(await svc.DeleteCatalogoTipoAsync(9999));
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.DeleteCatalogoTipoAsync(101));
    }
}
