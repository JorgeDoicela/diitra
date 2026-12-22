using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Diitra.Application.Research;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Common.Storage;
using diitra_application.Common;
using diitra_application.Common.Notifications;
using diitra_application.Signatures;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Signatures;
using diitra_infrastructure.Signatures.Subservices;
using iText.Kernel.Pdf;
using iText.Layout;
using iText.Layout.Element;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Signatures;

[Trait("Category", "Unit")]
[Trait("Feature", "Signatures")]
public class DiitraInternalSignerSubserviceTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new DiitraContext(options);
    }

    private static byte[] CreatePdfWithSignatureTable()
    {
        using var ms = new MemoryStream();
        using (var writer = new PdfWriter(ms))
        using (var pdf = new PdfDocument(writer))
        using (var doc = new Document(pdf))
        {
            var table = new Table(3).UseAllAvailableWidth();
            table.AddHeaderCell("ELABORADO POR");
            table.AddHeaderCell("REVISADO POR");
            table.AddHeaderCell("APROBADO POR");
            table.AddCell("FIRMA\n\n\nDirector Ejemplo");
            table.AddCell("FIRMA\n\n\nCoordinador Ejemplo");
            table.AddCell("FIRMA\n\n\nAdministrador DIITRA");
            doc.Add(table);
        }
        return ms.ToArray();
    }

    private static IConfiguration CreateConfig(Dictionary<string, string?>? overrides = null)
    {
        var dict = new Dictionary<string, string?>
        {
            ["DiitraFirma:SigningSecret"] = "test-secret-key-for-unit-tests-only-1234567890",
            ["ASPNETCORE_ENVIRONMENT"] = "Development"
        };
        if (overrides != null)
        {
            foreach (var kv in overrides) dict[kv.Key] = kv.Value;
        }
        return new ConfigurationBuilder().AddInMemoryCollection(dict).Build();
    }

    [Fact]
    public async Task SignDocumentAsync_ValidaUsuarioConfiguracionPasswordYPerfil()
    {
        await using var ctx = CreateContext(nameof(SignDocumentAsync_ValidaUsuarioConfiguracionPasswordYPerfil));
        ctx.Users.Add(new User
        {
            IdUsuario = 10,
            IdSigafi = "1700000010",
            Nombre = "Docente Ejemplo",
            Contrasenia = BCrypt.Net.BCrypt.HashPassword("ClaveCorrecta123", 4)
        });
        var inst = DocumentInstance.Create("PROTOCOLO_INVESTIGACION", 1, "proj-sig-1", "1700000010");
        ctx.DocumentInstances.Add(inst);
        await ctx.SaveChangesAsync();

        var storageMock = new Mock<IFileStorageService>();
        var urlMock = new Mock<IAppUrlService>();
        urlMock.Setup(u => u.BuildFrontendUrl(It.IsAny<string>())).Returns((string p) => $"https://diitra.ejemplo.ec{p}");
        var sp = new ServiceCollection().BuildServiceProvider();

        // 1. Usuario inexistente
        var cfg = CreateConfig();
        var sut = new DiitraInternalSignerSubservice(
            ctx, new SignatureHashService(cfg), new SignatureStamper(), cfg,
            storageMock.Object, sp, NullLogger<DiitraInternalSignerSubservice>.Instance, urlMock.Object);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            sut.SignDocumentAsync(999, "127.0.0.1", "TestAgent", new SignDocumentDto { DocumentoUuid = inst.Uuid }));

        // 2. SkipCertificateValidation=true en Production bloqueado
        var prodCfg = CreateConfig(new Dictionary<string, string?>
        {
            ["Firma:SkipCertificateValidation"] = "true",
            ["ASPNETCORE_ENVIRONMENT"] = "Production"
        });
        var prodSut = new DiitraInternalSignerSubservice(
            ctx, new SignatureHashService(prodCfg), new SignatureStamper(), prodCfg,
            storageMock.Object, sp, NullLogger<DiitraInternalSignerSubservice>.Instance, urlMock.Object);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            prodSut.SignDocumentAsync(10, "127.0.0.1", "TestAgent", new SignDocumentDto { DocumentoUuid = inst.Uuid }));

        // 3. Contraseña incorrecta registra auditoría y lanza UnauthorizedAccessException
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            sut.SignDocumentAsync(10, "127.0.0.1", "TestAgent", new SignDocumentDto { DocumentoUuid = inst.Uuid, Password = "WrongPassword" }));
        Assert.Equal(1, await ctx.InvAuditAdmin.CountAsync());

        // 4. Documento no encontrado
        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            sut.SignDocumentAsync(10, "127.0.0.1", "TestAgent", new SignDocumentDto { DocumentoUuid = "no-existe" }));

        // 5. Perfil no configurado registra auditoría y lanza InvalidOperationException
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.SignDocumentAsync(10, "127.0.0.1", "TestAgent", new SignDocumentDto { DocumentoUuid = inst.Uuid }));
        Assert.Equal(2, await ctx.InvAuditAdmin.CountAsync());
    }

    [Fact]
    public async Task SignDocumentAsync_FirmaExitosaCascadaYTransicionWorkflow()
    {
        await using var ctx = CreateContext(nameof(SignDocumentAsync_FirmaExitosaCascadaYTransicionWorkflow));
        ctx.Users.Add(new User { IdUsuario = 20, IdSigafi = "1700000020", Nombre = "Director Ejemplo" });
        ctx.DocUserSignaturePerfiles.Add(new DocUserSignaturePerfil
        {
            IdUsuario = 20,
            Cargo = "Director de Proyecto",
            Departamento = "Desarrollo de Software",
            TipoSello = "completo",
            EsConfigurado = true
        });
        ctx.InvProyectos.Add(new InvProyecto { IdProyecto = 5, Uuid = "proj-sig-5", Titulo = "Proyecto Firma", Estado = "En Corrección" });

        var protoInst = DocumentInstance.Create("PROTOCOLO_INVESTIGACION", 1, "proj-sig-5", "1700000020");
        var planInst = DocumentInstance.Create("PLAN_APRENDIZAJE", 1, "proj-sig-5", "1700000020");
        planInst.Finalize("/firmas/plan.pdf", "hash-plan", "DFRM-PLAN-1");
        ctx.DocumentInstances.AddRange(protoInst, planInst);

        // Firma previa del mismo usuario (se invalidará por estar en "En Corrección") + firma de otro usuario para cascada
        ctx.InvDocumentoFirmas.AddRange(
            new InvDocumentoFirma
            {
                Uuid = Guid.NewGuid().ToString(),
                DocumentoUuid = protoInst.Uuid,
                FirmanteId = "USR-20",
                FirmanteRol = "Director",
                TipoFirma = "DIITRA",
                FirmaCode = "DFRM-OLD",
                EsValida = true,
                FechaFirma = DateTime.UtcNow.AddDays(-1)
            },
            new InvDocumentoFirma
            {
                Uuid = Guid.NewGuid().ToString(),
                DocumentoUuid = protoInst.Uuid,
                FirmanteId = "USR-99",
                FirmanteRol = "Coordinador de Carrera",
                TipoFirma = "DIITRA",
                FirmaCode = "DFRM-PREV-99",
                FirmaMetadata = "{\"nombre\":\"Coordinador Ejemplo\",\"cargo\":\"Coordinador\",\"departamento\":\"Software\",\"tipo_sello\":\"solo_sello\"}",
                EsValida = true,
                FechaFirma = DateTime.UtcNow.AddHours(-2)
            }
        );
        await ctx.SaveChangesAsync();

        var samplePdf = CreatePdfWithSignatureTable();
        var dataOrchMock = new Mock<IDocumentDataOrchestrator>();
        dataOrchMock.Setup(o => o.PrepareRequestAsync(protoInst.Uuid, "sistema", false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentRequest { TemplateCode = protoInst.TemplateCode, Data = new Dictionary<string, object>() });
        var engineMock = new Mock<IDocumentEngine>();
        engineMock.Setup(e => e.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentResult { PdfBytes = samplePdf, FileHash = "sha-test", FileName = "doc.pdf" });
        var workflowMock = new Mock<IWorkflowEngineService>();
        workflowMock.Setup(w => w.TransicionarEstadoAsync("proj-sig-5", "Enviado", 1, It.IsAny<string>(), null))
            .ReturnsAsync(true);
        var profileMock = new Mock<ISignatureProfileSubservice>();
        profileMock.Setup(p => p.GetProfileAsync(20))
            .ReturnsAsync(new UserSignatureProfileDto { Cargo = "Director de Proyecto", Departamento = "Software", TipoSello = "completo", EsConfigurado = true });
        profileMock.Setup(p => p.GetProfileAsync(99))
            .ReturnsAsync(new UserSignatureProfileDto { Cargo = "Coordinador", Departamento = "Software", TipoSello = "solo_sello", EsConfigurado = true });

        var services = new ServiceCollection();
        services.AddSingleton(dataOrchMock.Object);
        services.AddSingleton(engineMock.Object);
        services.AddSingleton(workflowMock.Object);
        services.AddSingleton(profileMock.Object);
        var sp = services.BuildServiceProvider();

        var storageMock = new Mock<IFileStorageService>();
        storageMock.Setup(s => s.SaveFileAsync(It.IsAny<string>(), It.IsAny<byte[]>(), "firmas"))
            .ReturnsAsync("/firmas/signed.pdf");
        var urlMock = new Mock<IAppUrlService>();
        urlMock.Setup(u => u.BuildFrontendUrl(It.IsAny<string>())).Returns((string p) => $"https://diitra.ejemplo.ec{p}");

        var cfg = CreateConfig();
        var sut = new DiitraInternalSignerSubservice(
            ctx, new SignatureHashService(cfg), new SignatureStamper(), cfg,
            storageMock.Object, sp, NullLogger<DiitraInternalSignerSubservice>.Instance, urlMock.Object);

        var result = await sut.SignDocumentAsync(20, "127.0.0.1", "TestAgent", new SignDocumentDto
        {
            DocumentoUuid = protoInst.Uuid,
            RolFirmante = "Director de Proyecto"
        });

        Assert.False(string.IsNullOrWhiteSpace(result.FirmaCode));
        Assert.False(string.IsNullOrWhiteSpace(result.HmacHash));
        workflowMock.Verify(w => w.TransicionarEstadoAsync("proj-sig-5", "Enviado", 1, It.IsAny<string>(), null), Times.Once);

        // La firma anterior de USR-20 quedó invalidada
        var oldSig = await ctx.InvDocumentoFirmas.SingleAsync(f => f.FirmaCode == "DFRM-OLD");
        Assert.False(oldSig.EsValida);

        // Si el proyecto pasa a Enviado, intentar firmar de nuevo debe fallar
        var proj = await ctx.InvProyectos.SingleAsync(p => p.Uuid == "proj-sig-5");
        proj.Estado = "Enviado";
        await ctx.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.SignDocumentAsync(20, "127.0.0.1", "TestAgent", new SignDocumentDto { DocumentoUuid = protoInst.Uuid, RolFirmante = "Director de Proyecto" }));
    }

    [Theory]
    [InlineData("Coord", "Coord", "Gastronomía", "GASTRONOMÍA", null)]
    [InlineData("Coord", "Coord", "Diseño Gráfico", "DISEÑO GRÁFICO", null)]
    [InlineData("Coord", "Coord", "Mecánica Automotriz", "MECÁNICA AUTOMOTRIZ", null)]
    [InlineData("Coord", "Coord", "Contabilidad y Asesoría Tributaria", "CONTABILIDAD Y", "ASESORÍA TRIBUTARIA")]
    [InlineData("Coord", "Coord", "Administración de Talento Humano", "ADMINISTRACIÓN DE", "TALENTO HUMANO")]
    [InlineData("Coord", "Coord", "Marketing Digital", "MARKETING DIGITAL Y", "COMERCIO ELECTRÓNICO")]
    [InlineData("Coord", "Coord", "Educación Inicial", "EDUCACIÓN INICIAL", null)]
    [InlineData("Coord", "Coord", "Educación Básica", "EDUCACIÓN BÁSICA", null)]
    [InlineData("Coord", "Coord", "Educación Inclusiva", "EDUCACIÓN INCLUSIVA", null)]
    [InlineData("Coord", "Coord", "Entrenamiento Deportivo", "ENTRENAMIENTO", "DEPORTIVO")]
    [InlineData("Coord", "Coord", "Electrónica", "ELECTRÓNICA", null)]
    [InlineData("Coordinador de Carrera", "Coordinador", "ISTPET", "COORDINACIÓN DE CARRERA", null)]
    [InlineData("Autoridad", "Jefe", "Departamento de Vinculación", "VINCULACIÓN", null)]
    [InlineData("Otro", "Otro", "ISTPET", "INVESTIGACIÓN E", "INNOVACIÓN (DIITRA)")]
    public void InstitutionalStampGenerator_CubreCatalogoCompletoYCleanUnitName(
        string rol, string cargo, string depto, string expectedCentral, string? expectedSub)
    {
        var (central, sub) = InstitutionalStampGenerator.ResolveDepartmentLabels(rol, cargo, depto);
        Assert.Equal(expectedCentral, central);
        Assert.Equal(expectedSub, sub);
    }

    [Theory]
    [InlineData("completo", "Director de Proyecto")]
    [InlineData("solo_firma", "Coordinador de Carrera")]
    [InlineData("solo_sello", "Administrador DIITRA")]
    [InlineData("sello_y_firma", "Vicerrector Académico")]
    public void SignatureStamper_EstampaEnTablaEstructuradaConTodosLosEstilos(string estilo, string rol)
    {
        var stamper = new SignatureStamper();
        var pdfBytes = CreatePdfWithSignatureTable();

        // PNG 1x1 transparente válido en base64
        const string png1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

        var result = stamper.StampSignatureBlock(
            pdfBytes: pdfBytes,
            nombreFirmante: "Firmante Ejemplo",
            cedula: "1700000000",
            cargo: rol,
            departamento: "Desarrollo de Software",
            rolEnDocumento: rol,
            firmaCode: "DFRM-2026-STRUCT01",
            firmaImagenB64: png1x1,
            verificationUrl: "https://diitra.ejemplo.ec/verificacion/DFRM-2026-STRUCT01",
            firmadoEn: new DateTime(2026, 5, 10, 12, 0, 0, DateTimeKind.Utc),
            estiloSello: estilo);

        Assert.NotNull(result);
        Assert.True(result.Length > pdfBytes.Length);
    }
}
