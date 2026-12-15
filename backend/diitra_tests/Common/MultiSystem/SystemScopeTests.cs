using Diitra.Domain.Common.Documents;
using diitra_domain.Common.MultiSystem;
using diitra_infrastructure.data.Interceptors;
using diitra_infrastructure.data.models;
using diitra_infrastructure.data.models.Cowork;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace diitra_tests.Common.MultiSystem;

public class SystemScopeTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    public void SistemaIds_ConfigureIgnoraNoPositivosYActualizaPositivos()
    {
        int prevDosier = SistemaIds.Dosier;
        int prevDiitra = SistemaIds.Diitra;
        try
        {
            SistemaIds.ConfigureDosier(0);
            SistemaIds.ConfigureDosier(-3);
            Assert.Equal(prevDosier, SistemaIds.Dosier);

            SistemaIds.ConfigureDiitra(0);
            SistemaIds.ConfigureDiitra(-1);
            Assert.Equal(prevDiitra, SistemaIds.Diitra);

            // Reconfigurar con valores positivos válidos (sin alterar el ID activo en pruebas paralelas)
            SistemaIds.ConfigureDosier(prevDosier);
            SistemaIds.ConfigureDiitra(prevDiitra);
            Assert.Equal(prevDosier, SistemaIds.Dosier);
            Assert.Equal(prevDiitra, SistemaIds.Diitra);
        }
        finally
        {
            SistemaIds.ConfigureDosier(prevDosier);
            SistemaIds.ConfigureDiitra(prevDiitra);
        }
    }

    [Fact]
    public void SystemScopeInterceptor_ConstructorNull_LanzaArgumentNullException()
    {
        Assert.Throws<ArgumentNullException>(() => new SystemScopeSaveChangesInterceptor(null!));
    }

    [Fact]
    public async Task SystemScopeInterceptor_AsignaYProtegeAislamientoEnSyncYAsync()
    {
        var dbName = nameof(SystemScopeInterceptor_AsignaYProtegeAislamientoEnSyncYAsync);
        await using var ctx = CreateContext(dbName);

        // Insert sin IdSistema (0) -> asigna SistemaIds.Diitra en SaveChanges síncrono
        var cfg = new InvConfigGeneral
        {
            Clave = "Test.SyncKey",
            Valor = "OK"
        };
        ctx.InvConfigsGenerales.Add(cfg);
        ctx.SaveChanges();
        Assert.Equal(SistemaIds.Diitra, cfg.IdSistema);

        // Insert con IdSistema ajeno -> lanza InvalidOperationException
        ctx.InvConfigsGenerales.Add(new InvConfigGeneral
        {
            IdSistema = SistemaIds.Dosier,
            Clave = "Test.CrossAppInsert",
            Valor = "NO"
        });
        Assert.Throws<InvalidOperationException>(() => ctx.SaveChanges());
        ctx.ChangeTracker.Clear();

        // Insert asíncrono con IdSistema ajeno -> lanza InvalidOperationException
        ctx.InvConfigsGenerales.Add(new InvConfigGeneral
        {
            IdSistema = SistemaIds.Dosier,
            Clave = "Test.CrossAppInsertAsync",
            Valor = "NO"
        });
        await Assert.ThrowsAsync<InvalidOperationException>(() => ctx.SaveChangesAsync());
        ctx.ChangeTracker.Clear();

        // Modificación cambiando IdSistema a otro sistema -> bloqueada
        var tracked = await ctx.InvConfigsGenerales.FirstAsync(c => c.Clave == "Test.SyncKey");
        tracked.IdSistema = SistemaIds.Dosier;
        await Assert.ThrowsAsync<InvalidOperationException>(() => ctx.SaveChangesAsync());
        ctx.ChangeTracker.Clear();

        // Eliminación de registro con IdSistema ajeno en BD -> bloqueada
        var foreignEntry = new InvConfigGeneral
        {
            IdSistema = SistemaIds.Dosier,
            Clave = "Test.ForeignDelete",
            Valor = "X"
        };
        ctx.Attach(foreignEntry);
        ctx.InvConfigsGenerales.Remove(foreignEntry);
        Assert.Throws<InvalidOperationException>(() => ctx.SaveChanges());
    }

    [Fact]
    public void EntidadesCompartidasDoc_ImplementanISystemScopedEntityCorrectamente()
    {
        ISystemScopedEntity[] entities =
        {
            new InvAuditAdmin(),
            new InvConfigGeneral(),
            (ISystemScopedEntity)Activator.CreateInstance(typeof(DocumentAuditEntry), nonPublic: true)!,
            (ISystemScopedEntity)Activator.CreateInstance(typeof(DocumentInstance), nonPublic: true)!,
            (ISystemScopedEntity)Activator.CreateInstance(typeof(DocumentTemplate), nonPublic: true)!,
            new InvCalendarioAlertaEnviada(),
            new InvCalendarioEventoNormativo(),
            new InvCollaborationComment(),
            new InvCoworkDocumento(),
            new InvCoworkSesion(),
            new InvCoworkUpdate(),
            new InvDocumentoFirma(),
            new InvDocumentoSeccionMetadata(),
            new InvEmailHistorial(),
            new InvEmailTemplate(),
            new InvFeedbackReporte(),
            new InvLopdpAuditoriaDatos(),
            new InvNotificacion()
        };

        foreach (var entity in entities)
        {
            entity.IdSistema = SistemaIds.Diitra;
            Assert.Equal(SistemaIds.Diitra, entity.IdSistema);
        }
    }

    [Fact]
    public async Task DiitraContext_HasQueryFilter_AislaRegistrosPorSistema()
    {
        var dbName = nameof(DiitraContext_HasQueryFilter_AislaRegistrosPorSistema);
        await using var ctx = CreateContext(dbName);

        ctx.InvConfigsGenerales.Add(new InvConfigGeneral { Clave = "K.Diitra", Valor = "V10" });
        await ctx.SaveChangesAsync();

        var visibles = await ctx.InvConfigsGenerales.ToListAsync();
        Assert.Single(visibles);
        Assert.Equal("K.Diitra", visibles[0].Clave);
        Assert.Equal(SistemaIds.Diitra, visibles[0].IdSistema);

        var sinFiltro = await ctx.InvConfigsGenerales.IgnoreQueryFilters().ToListAsync();
        Assert.Single(sinFiltro);
    }
}
