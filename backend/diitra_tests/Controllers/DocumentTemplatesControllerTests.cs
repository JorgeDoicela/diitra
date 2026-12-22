using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using diitra_api.Controllers;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.Collaboration;
using diitra_infrastructure.data.models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Controllers;

[Trait("Category", "Unit")]
public sealed class DocumentTemplatesControllerTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static DocumentTemplatesController CreateController(
        DiitraContext ctx,
        Mock<IDocumentEngine> engineMock,
        bool isAdmin = false)
    {
        var hubMock = new Mock<IHubContext<CollaborationHub>>();
        var clientsMock = new Mock<IHubClients>();
        var clientProxyMock = new Mock<IClientProxy>();
        clientsMock.SetupGet(c => c.All).Returns(clientProxyMock.Object);
        hubMock.SetupGet(h => h.Clients).Returns(clientsMock.Object);

        var envMock = new Mock<IHostEnvironment>();
        envMock.SetupGet(e => e.ContentRootPath).Returns(AppContext.BaseDirectory);

        var controller = new DocumentTemplatesController(
            engineMock.Object,
            ctx,
            hubMock.Object,
            envMock.Object,
            NullLogger<DocumentTemplatesController>.Instance);

        var claims = new List<Claim> { new(ClaimTypes.Name, "admin.ejemplo") };
        if (isAdmin)
        {
            claims.Add(new Claim(ClaimTypes.Role, RbacRoles.Admin));
            claims.Add(new Claim("es_admin", "true"));
        }

        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test"))
            }
        };

        return controller;
    }

    [Fact]
    public async Task GetAll_GetByCode_GetUsageCount_And_MigrateEndpoints_Work()
    {
        await using var ctx = CreateContext(nameof(GetAll_GetByCode_GetUsageCount_And_MigrateEndpoints_Work));
        ctx.InvConfigsGenerales.Add(new InvConfigGeneral
        {
            Clave = "Templates.OrderConfigJson",
            Valor = """["PROTOCOLO_INVESTIGACION"]"""
        });
        ctx.DocumentInstances.Add(DocumentInstance.Create("PROTOCOLO_INVESTIGACION", 1, "p1", "docente"));
        await ctx.SaveChangesAsync();

        var tpl1 = DocumentTemplate.Create("PROTOCOLO_INVESTIGACION", "Protocolo", "<div>HTML</div>", DocumentCategory.Protocolo, regulatoryCode: "CACES-001");
        var tpl2 = DocumentTemplate.Create("REPORTE_INTERNO", "Reporte", "<div>Rep</div>", DocumentCategory.InformeAvance);

        var engineMock = new Mock<IDocumentEngine>();
        engineMock.Setup(e => e.GetAvailableTemplatesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<DocumentTemplate> { tpl1, tpl2 });

        var userCtrl = CreateController(ctx, engineMock, isAdmin: false);
        Assert.IsType<OkObjectResult>(await userCtrl.GetAll("001", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await userCtrl.GetByCode("PROTOCOLO_INVESTIGACION", CancellationToken.None));
        Assert.IsType<NotFoundObjectResult>(await userCtrl.GetByCode("INEXISTENTE", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await userCtrl.GetUsageCount("PROTOCOLO_INVESTIGACION", CancellationToken.None));
        Assert.IsType<OkObjectResult>(userCtrl.MigrateProtocolo());
        Assert.IsType<OkObjectResult>(userCtrl.MigrateInformeFinal());
        Assert.IsType<BadRequestResult>(await userCtrl.GetDefaultImage(""));
        Assert.IsType<NotFoundResult>(await userCtrl.GetDefaultImage("no_existe_xyz.png"));
    }

    [Fact]
    public async Task AdminMutations_EnforceAuthorizationAndUpdateState()
    {
        await using var ctx = CreateContext(nameof(AdminMutations_EnforceAuthorizationAndUpdateState));
        var tpl = DocumentTemplate.Create("ACTA_TPL", "Acta", "<p>Hi</p>", DocumentCategory.ActaAprobacion);
        ctx.DocumentTemplates.Add(tpl);
        await ctx.SaveChangesAsync();

        var engineMock = new Mock<IDocumentEngine>();
        var nonAdmin = CreateController(ctx, engineMock, isAdmin: false);

        Assert.IsType<ForbidResult>(await nonAdmin.UpdateDeclarativeConfig("ACTA_TPL", new UpdateDeclarativeConfigRequest(), CancellationToken.None));
        Assert.Equal(403, Assert.IsType<ObjectResult>(await nonAdmin.Update("ACTA_TPL", new UpdateTemplateRequest(), CancellationToken.None)).StatusCode);
        Assert.Equal(403, Assert.IsType<ObjectResult>(await nonAdmin.ResetToDefault("ACTA_TPL", CancellationToken.None)).StatusCode);
        Assert.Equal(403, Assert.IsType<ObjectResult>(await nonAdmin.UpdateSignatureConfig("ACTA_TPL", new UpdateSignatureConfigRequest(), CancellationToken.None)).StatusCode);
        Assert.Equal(403, Assert.IsType<ObjectResult>(await nonAdmin.UpdateOrder(new UpdateTemplatesOrderRequest(), CancellationToken.None)).StatusCode);

        var admin = CreateController(ctx, engineMock, isAdmin: true);
        Assert.IsType<OkObjectResult>(await admin.UpdateDeclarativeConfig("ACTA_TPL", new UpdateDeclarativeConfigRequest { ScopeType = "Proyecto", Cardinality = "Single" }, CancellationToken.None));
        Assert.IsType<NotFoundObjectResult>(await admin.UpdateDeclarativeConfig("MISSING", new UpdateDeclarativeConfigRequest(), CancellationToken.None));

        Assert.IsType<OkObjectResult>(await admin.Update("ACTA_TPL", new UpdateTemplateRequest { HtmlContent = "<p>New</p>" }, CancellationToken.None));
        Assert.IsType<OkObjectResult>(await admin.ResetToDefault("ACTA_TPL", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await admin.UpdateSignatureConfig("ACTA_TPL", new UpdateSignatureConfigRequest { RequiresSignature = true, SignatureType = "INTERNAL" }, CancellationToken.None));
        Assert.IsType<OkObjectResult>(await admin.UpdateOrder(new UpdateTemplatesOrderRequest { Codes = new List<string> { "ACTA_TPL" } }, CancellationToken.None));
    }

    [Fact]
    public async Task RenderPdf_And_RenderCustomPdf_CoverInlineDownloadAndNotFound()
    {
        await using var ctx = CreateContext(nameof(RenderPdf_And_RenderCustomPdf_CoverInlineDownloadAndNotFound));
        var tpl = DocumentTemplate.Create("DICTAMEN_ARBITRAJE", "Dictamen Técnico Ñ", "<p>Hi</p>", DocumentCategory.ActaAprobacion);
        var engineMock = new Mock<IDocumentEngine>();
        engineMock.Setup(e => e.GetAvailableTemplatesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<DocumentTemplate> { tpl });
        engineMock.Setup(e => e.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentResult { PdfBytes = new byte[] { 37, 80, 68, 70 }, FileName = "doc.pdf" });

        var admin = CreateController(ctx, engineMock, isAdmin: true);

        Assert.IsType<NotFoundObjectResult>(await admin.RenderPdf("MISSING"));
        var inlineRes = Assert.IsType<FileContentResult>(await admin.RenderPdf("DICTAMEN_ARBITRAJE", isDraft: true, download: false));
        Assert.Equal("application/pdf", inlineRes.ContentType);

        var dlRes = Assert.IsType<FileContentResult>(await admin.RenderPdf("DICTAMEN_ARBITRAJE", isDraft: false, download: true));
        Assert.Equal("application/pdf", dlRes.ContentType);

        var customRes = Assert.IsType<FileContentResult>(await admin.RenderCustomPdf(
            "DICTAMEN_ARBITRAJE",
            new RenderTemplatePreviewRequest { HtmlContent = "<p>Custom</p>" },
            isDraft: true,
            download: true));
        Assert.Equal("application/pdf", customRes.ContentType);
    }
}
