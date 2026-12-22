using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Claims;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using diitra_api.Controllers;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using diitra_application.Common;
using diitra_application.Signatures;
using diitra_domain.Signatures;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Signatures;
using diitra_infrastructure.Signatures.Subservices;
using iText.Kernel.Pdf;
using iText.Layout;
using iText.Layout.Element;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Controllers;

[Trait("Category", "Unit")]
public sealed class DocumentsControllerTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static byte[] CreateMinimalPdf()
    {
        using var ms = new MemoryStream();
        using (var writer = new PdfWriter(ms))
        using (var pdf = new PdfDocument(writer))
        using (var doc = new Document(pdf))
        {
            doc.Add(new Paragraph("Documento de prueba DIITRA"));
        }
        return ms.ToArray();
    }

    private static DocumentsController CreateController(
        Mock<IDocumentEngine> engineMock,
        bool isSuperAdmin = false,
        string? role = null,
        IServiceProvider? services = null)
    {
        var controller = new DocumentsController(engineMock.Object, NullLogger<DocumentsController>.Instance);
        var claims = new List<Claim> { new(ClaimTypes.Name, "docente.ejemplo") };
        if (isSuperAdmin)
            claims.Add(new Claim("es_super_admin", "true"));
        if (!string.IsNullOrEmpty(role))
            claims.Add(new Claim(ClaimTypes.Role, role));

        var httpContext = new DefaultHttpContext
        {
            User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test"))
        };
        if (services != null)
            httpContext.RequestServices = services;

        controller.ControllerContext = new ControllerContext { HttpContext = httpContext };
        return controller;
    }

    [Fact]
    public async Task Render_NonAdminNonRevisor_ForcesDraftModeAndReturnsPdf()
    {
        var engineMock = new Mock<IDocumentEngine>();
        DocumentRequest? captured = null;
        engineMock
            .Setup(e => e.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .Callback<DocumentRequest, CancellationToken>((req, _) => captured = req)
            .ReturnsAsync(new DocumentResult { PdfBytes = CreateMinimalPdf(), FileName = "test.pdf" });

        var controller = CreateController(engineMock, isSuperAdmin: false, role: "DOCENTE");
        using var jsonDoc = JsonDocument.Parse("""{"titulo":"Proyecto Prueba"}""");

        var res = await controller.Render(jsonDoc.RootElement, "PROTOCOLO_INVESTIGACION", isDraft: false, isBlind: true);
        var file = Assert.IsType<FileContentResult>(res);
        Assert.Equal("application/pdf", file.ContentType);
        Assert.NotNull(captured);
        Assert.True(captured!.IsDraftMode);
        Assert.False(captured.IsBlindMode);
    }

    [Fact]
    public async Task Render_SuperAdminNonDraft_WithValidSignatures_StampsPdf()
    {
        await using var ctx = CreateContext(nameof(Render_SuperAdminNonDraft_WithValidSignatures_StampsPdf));
        ctx.InvDocumentoFirmas.Add(new InvDocumentoFirma
        {
            IdFirma = 1,
            DocumentoUuid = "doc-uuid-1",
            FirmaCode = "DFRM-TEST-001",
            FirmanteId = "USR-42",
            FirmanteRol = "Director",
            FechaFirma = DateTime.UtcNow,
            DocHash = "HASH1",
            EsValida = true,
            FirmaMetadata = """{"tipo_sello":"completo","cargo":"Director I+D","departamento":"DIITRA"}"""
        });
        await ctx.SaveChangesAsync();

        var sigMock = new Mock<IDiitraSignatureService>();
        sigMock.Setup(s => s.GetByDocumentAsync("doc-uuid-1")).ReturnsAsync(new List<SignatureRecordDto>
        {
            new()
            {
                FirmaCode = "DFRM-TEST-001",
                FirmanteNombre = "Docente Ejemplo",
                FirmanteRol = "Director",
                Estado = SignatureState.Valid,
                FechaFirma = DateTime.UtcNow
            }
        });

        var profileMock = new Mock<ISignatureProfileSubservice>();
        profileMock.Setup(p => p.GetProfileAsync(42)).ReturnsAsync(new UserSignatureProfileDto
        {
            IdUsuario = 42,
            TipoSello = "completo",
            Cargo = "Docente",
            Departamento = "Sistemas"
        });

        var appUrlMock = new Mock<IAppUrlService>();
        appUrlMock.Setup(u => u.BuildFrontendUrl(It.IsAny<string>())).Returns("https://diitra.example/verificacion/DFRM-TEST-001");

        var services = new ServiceCollection()
            .AddSingleton(sigMock.Object)
            .AddSingleton(new SignatureStamper())
            .AddSingleton(appUrlMock.Object)
            .AddSingleton(profileMock.Object)
            .AddSingleton(ctx)
            .BuildServiceProvider();

        var engineMock = new Mock<IDocumentEngine>();
        engineMock
            .Setup(e => e.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentResult { PdfBytes = CreateMinimalPdf(), FileName = "signed.pdf" });

        var controller = CreateController(engineMock, isSuperAdmin: true, services: services);
        using var jsonDoc = JsonDocument.Parse("""{"uuid":"doc-uuid-1","titulo":"Protocolo"}""");

        var res = await controller.Render(jsonDoc.RootElement, "PROTOCOLO_INVESTIGACION", isDraft: false, isBlind: false);
        var file = Assert.IsType<FileContentResult>(res);
        Assert.Equal("application/pdf", file.ContentType);
        Assert.True(file.FileContents.Length > 0);
    }

    [Fact]
    public async Task Render_EngineThrows_ReturnsBadRequest()
    {
        var engineMock = new Mock<IDocumentEngine>();
        engineMock
            .Setup(e => e.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("Error de plantilla"));

        var controller = CreateController(engineMock, isSuperAdmin: true);
        using var jsonDoc = JsonDocument.Parse("""{"titulo":"X"}""");

        var res = await controller.Render(jsonDoc.RootElement, "BAD_TPL");
        Assert.IsType<BadRequestObjectResult>(res);
    }

    [Fact]
    public async Task GetTemplates_ReturnsOk()
    {
        var engineMock = new Mock<IDocumentEngine>();
        engineMock
            .Setup(e => e.GetAvailableTemplatesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<DocumentTemplate>());

        var controller = CreateController(engineMock);
        var res = await controller.GetTemplates();
        Assert.IsType<OkObjectResult>(res);
    }

    [Fact]
    public async Task Verify_CoversBadRequestNotFoundAuditEntryInstanceAndFirmaCode()
    {
        await using var ctx = CreateContext(nameof(Verify_CoversBadRequestNotFoundAuditEntryInstanceAndFirmaCode));
        var engineMock = new Mock<IDocumentEngine>();
        var auditRepoMock = new Mock<IDocumentAuditRepository>();
        var tplRepoMock = new Mock<IDocumentTemplateRepository>();

        var controller = CreateController(engineMock);

        // 1. Código vacío -> BadRequest
        Assert.IsType<BadRequestObjectResult>(
            await controller.Verify("   ", auditRepoMock.Object, tplRepoMock.Object, ctx, CancellationToken.None));

        // 2. Código inexistente -> NotFound
        Assert.IsType<NotFoundObjectResult>(
            await controller.Verify("NO-EXISTE", auditRepoMock.Object, tplRepoMock.Object, ctx, CancellationToken.None));

        // 3. Encontrado por DocumentInstance con RecipientName en DataSnapshotJson
        var inst = DocumentInstance.Create("CERT_PARTICIPACION", 1, "proj-cert-1", "admin", "Certificado Oficial");
        inst.UpdateDataSnapshot("""{"RecipientName":"Estudiante Ejemplo"}""");
        ctx.DocumentInstances.Add(inst);
        ctx.InvDocumentoFirmas.Add(new InvDocumentoFirma
        {
            IdFirma = 10,
            DocumentoUuid = inst.Uuid,
            FirmaCode = "DFRM-CERT-10",
            FirmanteId = "USR-1",
            FirmanteRol = "Rector",
            FechaFirma = DateTime.UtcNow,
            DocHash = "HASH-CERT",
            EsValida = true,
            FirmaMetadata = """{"nombre":"Autoridad Ejemplo"}"""
        });
        await ctx.SaveChangesAsync();

        tplRepoMock
            .Setup(r => r.FindByCodeAsync("CERT_PARTICIPACION", It.IsAny<CancellationToken>()))
            .ReturnsAsync(DocumentTemplate.Create("CERT_PARTICIPACION", "Certificado de Participación", "<p/>", DocumentCategory.ActaAprobacion));

        var resInst = await controller.Verify(inst.Uuid, auditRepoMock.Object, tplRepoMock.Object, ctx, CancellationToken.None);
        Assert.IsType<OkObjectResult>(resInst);

        // 4. Encontrado por FirmaCode directamente
        ctx.InvDocumentoFirmas.Add(new InvDocumentoFirma
        {
            IdFirma = 20,
            DocumentoUuid = "doc-solo-firma",
            FirmaCode = "DFRM-SOLO-20",
            FirmanteId = "1700000001",
            FirmanteRol = "Director",
            FechaFirma = DateTime.UtcNow,
            DocHash = "HASH-SOLO",
            EsValida = true,
            FirmaMetadata = "invalid-json"
        });
        await ctx.SaveChangesAsync();

        var resFirma = await controller.Verify("DFRM-SOLO-20", auditRepoMock.Object, tplRepoMock.Object, ctx, CancellationToken.None);
        Assert.IsType<OkObjectResult>(resFirma);
    }
}
