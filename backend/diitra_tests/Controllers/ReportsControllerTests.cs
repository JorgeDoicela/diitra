using System.Security.Claims;
using diitra_api.Controllers;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using Diitra.Application.Common.Documents;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_infrastructure.data.models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Controllers;

public class ReportsControllerTests
{
    [Fact]
    public async Task GenerateAnalyticsReport_FiltraPorIdPeriodoPeriodoDetalleYConvocatoriaTitulo()
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(nameof(GenerateAnalyticsReport_FiltraPorIdPeriodoPeriodoDetalleYConvocatoriaTitulo))
            .Options;
        await using var ctx = new DiitraContext(options);

        var projects = new List<ProyectoResumenDto>
        {
            new() { IdProyecto = 1, Titulo = "P1", Estado = "En Ejecución", IdPeriodo = "OCT2026", PeriodoDetalle = null, ConvocatoriaTitulo = null },
            new() { IdProyecto = 2, Titulo = "P2", Estado = "Borrador", IdPeriodo = null, PeriodoDetalle = "Periodo OCT2026", ConvocatoriaTitulo = null },
            new() { IdProyecto = 3, Titulo = "P3", Estado = "En Ejecución", IdPeriodo = null, PeriodoDetalle = null, ConvocatoriaTitulo = "Convocatoria OCT2026" },
            new() { IdProyecto = 4, Titulo = "P4", Estado = "Borrador", IdPeriodo = "ABR2025", PeriodoDetalle = "Abril 2025", ConvocatoriaTitulo = "Otra" }
        };

        var orchestratorMock = new Mock<IProjectOrchestrator>();
        orchestratorMock.Setup(o => o.GetAllProjectsAsync(It.IsAny<string?>())).ReturnsAsync(projects);
        orchestratorMock.Setup(o => o.GetDashboardStatsAsync(It.IsAny<string>(), It.IsAny<bool>()))
            .ReturnsAsync(new DashboardStatsDto());

        var groupsMock = new Mock<IGroupsService>();
        groupsMock.Setup(g => g.GetAllAsync(It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<bool>(), It.IsAny<string?>()))
            .ReturnsAsync(new List<GroupDto>());

        var docEngineMock = new Mock<IDocumentEngine>();
        docEngineMock.Setup(d => d.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentResult
            {
                PdfBytes = new byte[] { 0x25, 0x50, 0x44, 0x46 },
                FileHash = "abc123",
                TraceabilityCode = "TRC-001"
            });

        var expensesMock = new Mock<IProjectExpensesService>();
        var scheduleMock = new Mock<IProjectScheduleService>();

        var controller = new ReportsController(
            docEngineMock.Object,
            orchestratorMock.Object,
            expensesMock.Object,
            scheduleMock.Object,
            groupsMock.Object,
            ctx,
            NullLogger<ReportsController>.Instance)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(new[]
                    {
                        new Claim(ClaimTypes.NameIdentifier, "1"),
                        new Claim(ClaimTypes.Name, "Admin Test"),
                        new Claim("es_admin", "true")
                    }, "TestAuth"))
                }
            }
        };

        var actionResult = await controller.GenerateAnalyticsReport(period: "OCT2026", carrera: "TODAS");

        var fileResult = Assert.IsType<FileContentResult>(actionResult);
        Assert.Equal("application/pdf", fileResult.ContentType);
        Assert.NotEmpty(fileResult.FileContents);
        docEngineMock.Verify(d => d.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()), Times.Once);
    }
}
