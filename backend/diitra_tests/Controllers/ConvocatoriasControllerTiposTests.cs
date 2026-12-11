using diitra_api.Controllers;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using Microsoft.AspNetCore.Mvc;
using Moq;
using Xunit;

namespace diitra_tests.Controllers;

public class ConvocatoriasControllerTiposTests
{
    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatorias")]
    public async Task CreateCatalogoTipo_RetornaCreatedOBadRequest()
    {
        var service = new Mock<IConvocatoriaService>();
        var dto = new CreateTipoConvocatoriaDto { Nombre = "Semillero" };
        service.Setup(s => s.CreateCatalogoTipoAsync(dto))
            .ReturnsAsync(new TipoConvocatoriaDto { Id = 5, Nombre = "Semillero" });

        var controller = new ConvocatoriasController(service.Object);
        var created = await controller.CreateCatalogoTipo(dto) as CreatedResult;
        Assert.NotNull(created);
        Assert.Equal("/api/Convocatorias/catalogos/tipos/5", created!.Location);

        service.Setup(s => s.CreateCatalogoTipoAsync(dto))
            .ThrowsAsync(new InvalidOperationException("Duplicado"));
        var badRequest = await controller.CreateCatalogoTipo(dto) as BadRequestObjectResult;
        Assert.NotNull(badRequest);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatorias")]
    public async Task UpdateCatalogoTipo_RetornaOkNotFoundOBadRequest()
    {
        var service = new Mock<IConvocatoriaService>();
        var dto = new CreateTipoConvocatoriaDto { Nombre = "Actualizado" };
        service.Setup(s => s.UpdateCatalogoTipoAsync(1, dto))
            .ReturnsAsync(new TipoConvocatoriaDto { Id = 1, Nombre = "Actualizado" });
        service.Setup(s => s.UpdateCatalogoTipoAsync(2, dto))
            .ReturnsAsync((TipoConvocatoriaDto?)null);
        service.Setup(s => s.UpdateCatalogoTipoAsync(3, dto))
            .ThrowsAsync(new InvalidOperationException("Conflicto"));

        var controller = new ConvocatoriasController(service.Object);

        Assert.IsType<OkObjectResult>(await controller.UpdateCatalogoTipo(1, dto));
        Assert.IsType<NotFoundResult>(await controller.UpdateCatalogoTipo(2, dto));
        Assert.IsType<BadRequestObjectResult>(await controller.UpdateCatalogoTipo(3, dto));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Convocatorias")]
    public async Task DeleteCatalogoTipo_RetornaOkNotFoundOBadRequest()
    {
        var service = new Mock<IConvocatoriaService>();
        service.Setup(s => s.DeleteCatalogoTipoAsync(1)).ReturnsAsync(true);
        service.Setup(s => s.DeleteCatalogoTipoAsync(2)).ReturnsAsync(false);
        service.Setup(s => s.DeleteCatalogoTipoAsync(3))
            .ThrowsAsync(new InvalidOperationException("En uso"));

        var controller = new ConvocatoriasController(service.Object);

        Assert.IsType<OkObjectResult>(await controller.DeleteCatalogoTipo(1));
        Assert.IsType<NotFoundResult>(await controller.DeleteCatalogoTipo(2));
        Assert.IsType<BadRequestObjectResult>(await controller.DeleteCatalogoTipo(3));
    }
}
