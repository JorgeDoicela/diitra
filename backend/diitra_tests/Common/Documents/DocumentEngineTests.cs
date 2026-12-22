using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Common.Documents;
using diitra_application.Common;
using diitra_infrastructure.data.models;
using diitra_infrastructure.data.models.Cowork;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Common.Documents;

[Trait("Category", "Unit")]
public sealed class DocumentEngineTests : IDisposable
{
    private readonly string _tempRoot;

    public DocumentEngineTests()
    {
        _tempRoot = Path.Combine(Path.GetTempPath(), $"diitra_doc_engine_{Guid.NewGuid():N}");
        Directory.CreateDirectory(_tempRoot);
    }

    public void Dispose()
    {
        try
        {
            if (Directory.Exists(_tempRoot))
                Directory.Delete(_tempRoot, recursive: true);
        }
        catch
        {
            // Ignorar limpieza temporal
        }
    }

    private DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private DocumentEngine CreateEngine(
        DiitraContext db,
        Mock<IDocumentTemplateRepository> tplRepoMock,
        Mock<IDocumentAuditRepository> auditRepoMock)
    {
        var envMock = new Mock<IHostEnvironment>();
        envMock.SetupGet(e => e.ContentRootPath).Returns(_tempRoot);

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["App:FrontendUrl"] = "https://diitra.example"
            })
            .Build();

        var appUrlMock = new Mock<IAppUrlService>();
        appUrlMock.Setup(u => u.BuildFrontendUrl(It.IsAny<string>()))
            .Returns((string p) => $"https://diitra.example{p}");

        return new DocumentEngine(
            tplRepoMock.Object,
            auditRepoMock.Object,
            NullLogger<DocumentEngine>.Instance,
            config,
            envMock.Object,
            db,
            appUrlMock.Object);
    }

    [Fact]
    public async Task GenerateAsync_RendersHtmlWithCoworkAndThemeAndAudits()
    {
        await using var db = CreateContext(nameof(GenerateAsync_RendersHtmlWithCoworkAndThemeAndAudits));
        var entityUuid = "proj-engine-1";
        db.InvCoworkDocumentos.Add(new InvCoworkDocumento
        {
            Uuid = "cowork-1",
            EntidadUuid = entityUuid,
            CampoNombre = "objetivoGeneral",
            ContentHtml = "<p>Desarrollar sistema de trazabilidad.</p>"
        });
        db.InvCoworkDocumentos.Add(new InvCoworkDocumento
        {
            Uuid = "cowork-2",
            EntidadUuid = entityUuid,
            CampoNombre = "ObjetivosDesarrolloSostenible",
            ContentHtml = "<p>ODS 4 Educación de Calidad</p>"
        });
        db.InvCoworkDocumentos.Add(new InvCoworkDocumento
        {
            Uuid = "cowork-3",
            EntidadUuid = entityUuid,
            CampoNombre = "field_resumen",
            ContentHtml = "<p>Resumen ejecutivo.</p>"
        });
        await db.SaveChangesAsync();

        var html = """
            <!DOCTYPE html>
            <html>
            <body>
                <h1>{{titulo}}</h1>
                <div>{{{objetivoGeneral}}}</div>
                <div>{{{ods}}}</div>
                <div>{{{field_resumen}}}</div>
            </body>
            </html>
            """;

        var tpl = DocumentTemplate.Create(
            code: "TEST_DOC_ENGINE",
            name: "Documento Prueba Motor",
            htmlContent: html,
            category: DocumentCategory.Protocolo,
            requiresSignature: false,
            requiresLopdp: true);

        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync("TEST_DOC_ENGINE", It.IsAny<CancellationToken>()))
            .ReturnsAsync(tpl);
        var auditRepo = new Mock<IDocumentAuditRepository>();

        var engine = CreateEngine(db, tplRepo, auditRepo);

        // Plantilla sin soporte de doble ciego lanza excepción
        await Assert.ThrowsAsync<InvalidOperationException>(() => engine.GenerateAsync(new DocumentRequest
        {
            TemplateCode = "TEST_DOC_ENGINE",
            IsBlindMode = true,
            Data = new { titulo = "X" }
        }));

        var result = await engine.GenerateAsync(new DocumentRequest
        {
            TemplateCode = "TEST_DOC_ENGINE",
            EntityUuid = entityUuid,
            RequestedBy = "docente@istpet.edu.ec",
            IsDraftMode = true,
            IsBlindMode = false,
            CustomThemeConfigJson = """{"colors":{"primary":"#0A3264"},"typography":{"fontSizePt":10}}""",
            Data = new Dictionary<string, object?>
            {
                ["uuid"] = entityUuid,
                ["titulo"] = "Proyecto de Prueba Unitaria",
                ["director_proyecto"] = "Docente Ejemplo"
            }
        });

        Assert.NotNull(result);
        Assert.NotNull(result.PdfBytes);
        Assert.True(result.PdfBytes.Length > 100);
        Assert.False(string.IsNullOrWhiteSpace(result.TraceabilityCode));
        Assert.EndsWith(".pdf", result.FileName, StringComparison.OrdinalIgnoreCase);

        // MergeDocumentsAsync con 2 copias del PDF generado
        var merged = await engine.MergeDocumentsAsync(new List<byte[]> { result.PdfBytes, result.PdfBytes });
        Assert.True(merged.Length > result.PdfBytes.Length);
    }

    [Fact]
    public async Task GenerateAsync_WithPreviewCustomHtmlAndNonDraft_ProducesPdfWithoutAuditing()
    {
        await using var db = CreateContext(nameof(GenerateAsync_WithPreviewCustomHtmlAndNonDraft_ProducesPdfWithoutAuditing));
        var tpl = DocumentTemplate.Create(
            code: "PREVIEW_TPL",
            name: "Preview",
            htmlContent: "<p>Base</p>",
            category: DocumentCategory.ActaAprobacion);

        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync("PREVIEW_TPL", It.IsAny<CancellationToken>())).ReturnsAsync(tpl);
        var auditRepo = new Mock<IDocumentAuditRepository>();

        var engine = CreateEngine(db, tplRepo, auditRepo);

        var result = await engine.GenerateAsync(new DocumentRequest
        {
            TemplateCode = "PREVIEW_TPL",
            IsPreview = true,
            IsDraftMode = false,
            CustomHtmlContent = "<html><body><h2>Vista previa {{titulo}}</h2></body></html>",
            CustomCss = "h2 { color: #111; }",
            Data = new { titulo = "Acta 01" }
        });

        Assert.True(result.PdfBytes.Length > 100);
        auditRepo.Verify(a => a.RegisterEmissionAsync(It.IsAny<DocumentAuditEntry>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task TemplateManagementMethods_UpdateResetAndSignatureConfig_Work()
    {
        await using var db = CreateContext(nameof(TemplateManagementMethods_UpdateResetAndSignatureConfig_Work));
        var tpl = DocumentTemplate.Create("MGT_TPL", "Gestión", "<p>Inicial</p>", DocumentCategory.Protocolo);

        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync("MGT_TPL", It.IsAny<CancellationToken>())).ReturnsAsync(tpl);
        tplRepo.Setup(r => r.GetAllActiveAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new List<DocumentTemplate> { tpl });
        var auditRepo = new Mock<IDocumentAuditRepository>();

        var engine = CreateEngine(db, tplRepo, auditRepo);

        var all = await engine.GetAvailableTemplatesAsync();
        Assert.Single(all);

        await engine.UpdateTemplateAsync("MGT_TPL", "<p>Editado</p>", "p{color:black;}", "[]", "{}", "admin", "REG-01");
        Assert.Equal("<p>Editado</p>", tpl.HtmlContent);
        Assert.Equal("REG-01", tpl.RegulatoryCode);

        await engine.UpdateSignatureConfigAsync("MGT_TPL", true, "INTERNAL", "admin");
        Assert.True(tpl.RequiresElectronicSignature);

        await engine.ResetTemplateToDefaultAsync("MGT_TPL", "admin");
        Assert.Equal(string.Empty, tpl.HtmlContent);
        Assert.Null(tpl.CustomCss);

        await Assert.ThrowsAsync<KeyNotFoundException>(() => engine.ResetTemplateToDefaultAsync("NO_EXISTE", "admin"));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => engine.UpdateSignatureConfigAsync("NO_EXISTE", true, "INTERNAL", "admin"));
    }
}
