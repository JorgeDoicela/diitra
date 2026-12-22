using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using diitra_api.Controllers;
using Diitra.Application.Common.Documents;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using Diitra.Domain.Common.Documents;
using diitra_infrastructure.data.models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Moq;
using Xunit;

namespace diitra_tests.Controllers;

[Trait("Category", "Unit")]
public sealed class DocumentInstancesControllerTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static DocumentInstancesController CreateController(
        DiitraContext ctx,
        Mock<IDocumentInstanceService> instMock,
        Mock<IDocumentEngine> engineMock,
        Mock<IDocumentDataOrchestrator> orchMock,
        IServiceProvider? services = null,
        bool isSuperAdmin = false,
        bool isAdmin = false)
    {
        var envMock = new Mock<IHostEnvironment>();
        envMock.SetupGet(e => e.ContentRootPath).Returns(AppContext.BaseDirectory);

        var controller = new DocumentInstancesController(
            instMock.Object,
            engineMock.Object,
            orchMock.Object,
            ctx,
            Array.Empty<IDocumentBlockProvider>(),
            envMock.Object);

        var claims = new List<Claim>
        {
            new(ClaimTypes.Name, "docente.ejemplo"),
            new("id_usuario", "7"),
            new(ClaimTypes.NameIdentifier, "1700000001"),
            new(ClaimTypes.Role, "DOCENTE")
        };
        if (isAdmin) claims.Add(new Claim("es_admin", "true"));
        if (isSuperAdmin) claims.Add(new Claim("es_super_admin", "true"));

        var httpContext = new DefaultHttpContext
        {
            User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test"))
        };
        if (services != null) httpContext.RequestServices = services;

        controller.ControllerContext = new ControllerContext { HttpContext = httpContext };
        return controller;
    }

    [Fact]
    public async Task CoreCrud_Resolve_Finalize_UpgradeTemplate_CoverBranches()
    {
        await using var ctx = CreateContext(nameof(CoreCrud_Resolve_Finalize_UpgradeTemplate_CoverBranches));
        var instMock = new Mock<IDocumentInstanceService>();
        var engineMock = new Mock<IDocumentEngine>();
        var orchMock = new Mock<IDocumentDataOrchestrator>();
        var sampleInst = DocumentInstance.Create("ACTA", 1, "ent-1", "docente.ejemplo", "Acta");

        instMock.Setup(s => s.CreateAsync("ACTA", "ent-1", "docente.ejemplo", "Acta", "Proyecto", It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleInst);
        instMock.Setup(s => s.GetByUuidAsync(sampleInst.Uuid, It.IsAny<CancellationToken>())).ReturnsAsync(sampleInst);
        instMock.Setup(s => s.GetByUuidAsync("missing", It.IsAny<CancellationToken>())).ReturnsAsync((DocumentInstance?)null);
        instMock.Setup(s => s.GetByEntityAsync("ent-1", It.IsAny<CancellationToken>())).ReturnsAsync(new List<DocumentInstance> { sampleInst });
        instMock.Setup(s => s.GetAllAsync(20, It.IsAny<CancellationToken>())).ReturnsAsync(new List<DocumentInstance> { sampleInst });
        instMock.Setup(s => s.ResolveAsync("ACTA", "ent-1", "docente.ejemplo", null, "Proyecto", It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleInst);

        var controller = CreateController(ctx, instMock, engineMock, orchMock);

        Assert.IsType<OkObjectResult>(await controller.Create(new CreateInstanceRequest("ACTA", "ent-1", "Proyecto", "Acta"), CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.Get(sampleInst.Uuid, CancellationToken.None));
        Assert.IsType<NotFoundResult>(await controller.Get("missing", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetByEntity("ent-1", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetGlobalHistory(CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.Resolve("ACTA", "ent-1", null, "Proyecto", CancellationToken.None));

        // Finalize success
        orchMock.Setup(o => o.PrepareRequestAsync(sampleInst.Uuid, "docente.ejemplo", false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentRequest { TemplateCode = "ACTA", Data = new { } });
        engineMock.Setup(e => e.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentResult { PdfBytes = new byte[] { 1, 2 }, FileName = "acta.pdf", TraceabilityCode = "TRC-1" });
        instMock.Setup(s => s.FinalizeAsync(sampleInst.Uuid, It.IsAny<byte[]>(), "acta.pdf", It.IsAny<string>(), "TRC-1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleInst);
        Assert.IsType<OkObjectResult>(await controller.Finalize(sampleInst.Uuid, CancellationToken.None));

        // UpgradeTemplate
        instMock.Setup(s => s.UpgradeTemplateAsync(sampleInst.Uuid, It.IsAny<CancellationToken>())).ReturnsAsync(sampleInst);
        Assert.IsType<OkObjectResult>(await controller.UpgradeTemplate(sampleInst.Uuid, CancellationToken.None));
        instMock.Setup(s => s.UpgradeTemplateAsync("nf", It.IsAny<CancellationToken>())).ThrowsAsync(new KeyNotFoundException("NF"));
        Assert.IsType<NotFoundObjectResult>(await controller.UpgradeTemplate("nf", CancellationToken.None));
    }

    [Fact]
    public async Task Workflow_And_Portfolio_Endpoints_CoverAllActions()
    {
        await using var ctx = CreateContext(nameof(Workflow_And_Portfolio_Endpoints_CoverAllActions));
        var instMock = new Mock<IDocumentInstanceService>();
        var engineMock = new Mock<IDocumentEngine>();
        var orchMock = new Mock<IDocumentDataOrchestrator>();
        var wfMock = new Mock<IDocumentWorkflowService>();
        var portMock = new Mock<IDocumentPortfolioService>();

        wfMock.Setup(w => w.GetCapabilitiesAsync("u1", 7, It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentCapabilitiesDto("u1", "ACTA", "Borrador", 0, true, false, "Director", 0, 1, 0, Array.Empty<WorkflowTransitionOptionDto>()));
        wfMock.Setup(w => w.GetCapabilitiesAsync("nf", 7, It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((DocumentCapabilitiesDto?)null);
        wfMock.Setup(w => w.TransitionStateAsync("u1", It.IsAny<TransitionWorkflowRequest>(), 7, It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TransitionWorkflowResult(true, "EnRevision", "OK"));
        wfMock.Setup(w => w.GetObservacionesAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(new List<DocumentObservacionDto>());
        wfMock.Setup(w => w.AddObservacionAsync("u1", It.IsAny<CreateObservacionRequest>(), 7, It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentObservacionDto(1, "obs1", "u1", "Sección 1", "Corregir", "Pendiente", 7, "DOCENTE", null, DateTime.UtcNow, null));
        wfMock.Setup(w => w.SubsanarObservacionAsync("u1", "obs1", It.IsAny<SubsanarObservacionRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        wfMock.Setup(w => w.AprobarObservacionAsync("u1", "obs1", It.IsAny<CancellationToken>())).ReturnsAsync(true);
        wfMock.Setup(w => w.GetTrazabilidadAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(new List<DocumentTrazabilidadDto>());

        instMock.Setup(s => s.SyncFromParentAsync("u1", false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new SyncFromParentResult(true, "Sincronizado"));

        portMock.Setup(p => p.GetPortfolioAsync("ent-1", null, "Proyecto", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new EntityPortfolioDto("ent-1", "Proyecto", "Proyecto", Array.Empty<TemplateCatalogItemDto>(), Array.Empty<PortfolioDocumentSummaryDto>()));
        portMock.Setup(p => p.CreateInstanceAsync(It.IsAny<CreatePortfolioInstanceRequest>(), "docente.ejemplo", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new CreatePortfolioInstanceResult(true, null, null, false, null));

        var services = new ServiceCollection()
            .AddSingleton(wfMock.Object)
            .AddSingleton(portMock.Object)
            .BuildServiceProvider();

        var controller = CreateController(ctx, instMock, engineMock, orchMock, services, isAdmin: true);

        Assert.IsType<OkObjectResult>(await controller.GetCapabilities("u1", CancellationToken.None));
        Assert.IsType<NotFoundObjectResult>(await controller.GetCapabilities("nf", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.TransitionWorkflowState("u1", new TransitionWorkflowRequest("EnRevision"), CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetObservaciones("u1", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.AddObservacion("u1", new CreateObservacionRequest("S1", "Msg"), CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.SubsanarObservacion("u1", "obs1", new SubsanarObservacionRequest("Listo"), CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.AprobarObservacion("u1", "obs1", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetTrazabilidad("u1", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.SyncFromParent("u1", false, CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetEntityPortfolio("ent-1", null, "Proyecto", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.CreatePortfolioInstance(new CreatePortfolioInstanceRequest("ACTA", "ent-1", "Proyecto", null), CancellationToken.None));
    }

    [Fact]
    public async Task Maintenance_And_UiConfig_CoverSuperAdminAndLegacyTemplates()
    {
        await using var ctx = CreateContext(nameof(Maintenance_And_UiConfig_CoverSuperAdminAndLegacyTemplates));
        var instMock = new Mock<IDocumentInstanceService>();
        var engineMock = new Mock<IDocumentEngine>();
        var orchMock = new Mock<IDocumentDataOrchestrator>();

        var oficioTpl = DocumentTemplate.Create("OFICIO_APROBACION", "Oficio", "<p>Oficio</p>", DocumentCategory.ActaAprobacion);
        var inst = DocumentInstance.Create("OFICIO_APROBACION", 1, "proj-1", "admin");
        ctx.DocumentInstances.Add(inst);
        await ctx.SaveChangesAsync();

        engineMock.Setup(e => e.GetAvailableTemplatesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<DocumentTemplate> { oficioTpl });

        // Non-superadmin -> Forbid on maintenance
        var nonSuper = CreateController(ctx, instMock, engineMock, orchMock, isSuperAdmin: false);
        Assert.IsType<ForbidResult>(await nonSuper.DiagnoseObsolete(CancellationToken.None));
        Assert.IsType<ForbidResult>(await nonSuper.PurgeAllObsolete(CancellationToken.None));
        Assert.IsType<ForbidResult>(await nonSuper.PurgeObsoleteFile("u1", CancellationToken.None));

        // Superadmin -> Ok
        instMock.Setup(s => s.GetObsoleteDocumentDiagnosisAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(Array.Empty<object>());
        instMock.Setup(s => s.PurgeAllObsoleteDocumentFilesAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(3);
        instMock.Setup(s => s.PurgeObsoleteFileByUuidAsync("u1", It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        instMock.Setup(s => s.PurgeObsoleteFileByUuidAsync("nf", It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        var superCtrl = CreateController(ctx, instMock, engineMock, orchMock, isSuperAdmin: true);
        Assert.IsType<OkObjectResult>(await superCtrl.DiagnoseObsolete(CancellationToken.None));
        Assert.IsType<OkObjectResult>(await superCtrl.PurgeAllObsolete(CancellationToken.None));
        Assert.IsType<OkObjectResult>(await superCtrl.PurgeObsoleteFile("u1", CancellationToken.None));
        Assert.IsType<NotFoundObjectResult>(await superCtrl.PurgeObsoleteFile("nf", CancellationToken.None));

        // UiConfig endpoints
        Assert.IsType<NotFoundObjectResult>(await superCtrl.GetUiConfig("NO_EXISTE", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await superCtrl.GetUiConfig("OFICIO_APROBACION", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await superCtrl.GetInstanceUiConfig(inst.Uuid, CancellationToken.None));
        Assert.IsType<NotFoundObjectResult>(await superCtrl.GetInstanceUiConfig("missing-uuid", CancellationToken.None));
    }

    [Fact]
    public async Task UpdateMetadata_NonProtocolTemplate_ReturnsOk()
    {
        await using var ctx = CreateContext(nameof(UpdateMetadata_NonProtocolTemplate_ReturnsOk));
        var instMock = new Mock<IDocumentInstanceService>();
        var engineMock = new Mock<IDocumentEngine>();
        var orchMock = new Mock<IDocumentDataOrchestrator>();
        var projOrchMock = new Mock<IProjectOrchestrator>();

        var inst = DocumentInstance.Create("ACTA_GENERICA", 1, "ent-1", "docente");
        instMock.Setup(s => s.UpdateMetadataAsync(inst.Uuid, It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(inst);

        var controller = CreateController(ctx, instMock, engineMock, orchMock);
        using var doc = JsonDocument.Parse("""{"campo":"valor"}""");

        var res = await controller.UpdateMetadata(inst.Uuid, doc.RootElement, projOrchMock.Object, CancellationToken.None);
        Assert.IsType<OkObjectResult>(res);
    }
}
