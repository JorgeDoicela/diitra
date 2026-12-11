using diitra_application.Common.Notifications;
using diitra_application.Research.Dtos;
using diitra_application.Security;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

public class ConvocatoriaServiceTiposTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static ConvocatoriaService CreateSut(DiitraContext context)
    {
        return new ConvocatoriaService(
            context,
            new Mock<INotificationService>().Object,
            new Mock<IAuditService>().Object,
            NullLogger<ConvocatoriaService>.Instance,
            new Mock<IServiceScopeFactory>().Object);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatorias")]
    public async Task CreateCatalogoTipoAsync_CreaTipoValido_YRechazaVacioODuplicado()
    {
        await using var context = CreateInMemoryContext(nameof(CreateCatalogoTipoAsync_CreaTipoValido_YRechazaVacioODuplicado));
        var sut = CreateSut(context);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.CreateCatalogoTipoAsync(new CreateTipoConvocatoriaDto { Nombre = "   " }));

        var created = await sut.CreateCatalogoTipoAsync(new CreateTipoConvocatoriaDto
        {
            Nombre = "  Investigación Aplicada  ",
            Descripcion = "  Proyectos con impacto técnico  "
        });

        Assert.True(created.Id > 0);
        Assert.Equal("Investigación Aplicada", created.Nombre);
        Assert.Equal("Proyectos con impacto técnico", created.Descripcion);

        var createdNoDesc = await sut.CreateCatalogoTipoAsync(new CreateTipoConvocatoriaDto
        {
            Nombre = "Innovación",
            Descripcion = "   "
        });
        Assert.Null(createdNoDesc.Descripcion);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.CreateCatalogoTipoAsync(new CreateTipoConvocatoriaDto { Nombre = "investigación aplicada" }));

        var list = (await sut.GetCatalogosTiposAsync()).ToList();
        Assert.Equal(2, list.Count);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatorias")]
    public async Task UpdateCatalogoTipoAsync_ActualizaValidaDuplicadosYNoEncontrado()
    {
        await using var context = CreateInMemoryContext(nameof(UpdateCatalogoTipoAsync_ActualizaValidaDuplicadosYNoEncontrado));
        context.InvTiposConvocatoria.AddRange(
            new InvTipoConvocatoria { IdTipoConvocatoria = 1, Nombre = "Semillero", Descripcion = "Base" },
            new InvTipoConvocatoria { IdTipoConvocatoria = 2, Nombre = "Institucional" }
        );
        await context.SaveChangesAsync();

        var sut = CreateSut(context);

        var missing = await sut.UpdateCatalogoTipoAsync(999, new CreateTipoConvocatoriaDto { Nombre = "Otro" });
        Assert.Null(missing);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.UpdateCatalogoTipoAsync(1, new CreateTipoConvocatoriaDto { Nombre = "" }));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.UpdateCatalogoTipoAsync(1, new CreateTipoConvocatoriaDto { Nombre = "institucional" }));

        var updated = await sut.UpdateCatalogoTipoAsync(1, new CreateTipoConvocatoriaDto
        {
            Nombre = "  Semilleros 2026  ",
            Descripcion = "   "
        });

        Assert.NotNull(updated);
        Assert.Equal("Semilleros 2026", updated!.Nombre);
        Assert.Null(updated.Descripcion);

        var updatedWithDesc = await sut.UpdateCatalogoTipoAsync(1, new CreateTipoConvocatoriaDto
        {
            Nombre = "Semilleros 2026",
            Descripcion = "  Actualizado  "
        });
        Assert.Equal("Actualizado", updatedWithDesc!.Descripcion);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatorias")]
    public async Task DeleteCatalogoTipoAsync_EliminaLibreYBloqueaSiEstaEnUso()
    {
        await using var context = CreateInMemoryContext(nameof(DeleteCatalogoTipoAsync_EliminaLibreYBloqueaSiEstaEnUso));
        context.InvTiposConvocatoria.AddRange(
            new InvTipoConvocatoria { IdTipoConvocatoria = 10, Nombre = "Libre" },
            new InvTipoConvocatoria { IdTipoConvocatoria = 11, Nombre = "EnUso" }
        );
        context.InvConvocatorias.Add(new InvConvocatoria
        {
            IdConvocatoria = 100,
            Uuid = "conv-uuid-100",
            CodigoConvocatoria = "CONV-2026-01",
            Titulo = "Convocatoria 2026",
            Anio = "2026",
            IdPeriodo = "2026-I",
            IdTipoConvocatoria = 11
        });
        await context.SaveChangesAsync();

        var sut = CreateSut(context);

        Assert.False(await sut.DeleteCatalogoTipoAsync(999));

        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.DeleteCatalogoTipoAsync(11));

        var deleted = await sut.DeleteCatalogoTipoAsync(10);
        Assert.True(deleted);
        Assert.Null(await context.InvTiposConvocatoria.FindAsync(10));
    }
}
