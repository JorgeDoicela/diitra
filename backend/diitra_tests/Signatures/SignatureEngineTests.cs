using System.Text.Json;
using diitra_application.Signatures;
using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Signatures;
using diitra_infrastructure.Signatures.Subservices;
using Diitra.Infrastructure.Common.Storage;
using iText.Kernel.Pdf;
using iText.Layout;
using iText.Layout.Element;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Signatures;

[Trait("Category", "Unit")]
public class SignatureEngineTests
{
    private static byte[] CreateMinimalPdf(string bodyText = "Director del Proyecto\nElaborado por: Investigador Ejemplo")
    {
        using var ms = new MemoryStream();
        using (var writer = new PdfWriter(ms))
        using (var pdf = new PdfDocument(writer))
        using (var doc = new Document(pdf))
        {
            doc.Add(new Paragraph(bodyText));
        }
        return ms.ToArray();
    }

    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Theory]
    [InlineData("Administrador DIITRA", "Coordinador DIITRA", "Investigación", "INVESTIGACIÓN E", "INNOVACIÓN (DIITRA)")]
    [InlineData("Vicerrector", "Vicerrector Académico", "ISTPET", "VICERRECTORADO", null)]
    [InlineData("Coordinador Académico", "Coordinador Académico", "ISTPET", "COORDINACIÓN ACADÉMICA", "CARRERAS PRESENCIALES")]
    [InlineData("Coordinador", "Coordinador de Carrera", "Tecnología Superior en Desarrollo de Software", "DESARROLLO DE SOFTWARE", null)]
    [InlineData("Coordinador", "Coordinador", "Redes y Telecomunicaciones", "REDES Y", "TELECOMUNICACIONES")]
    public void InstitutionalStampGenerator_ResolveDepartmentLabels_ResuelveUnidadesCorrectamente(
        string rol,
        string cargo,
        string departamento,
        string expectedCentral,
        string? expectedSub)
    {
        var (central, sub) = InstitutionalStampGenerator.ResolveDepartmentLabels(rol, cargo, departamento);

        Assert.Equal(expectedCentral, central);
        Assert.Equal(expectedSub, sub);
    }

    [Theory]
    [InlineData("solo_sello", true)]
    [InlineData("sello_y_firma", true)]
    [InlineData("sello_institucional", true)]
    [InlineData("solo_firma", false)]
    [InlineData("completo", false)]
    public void SignatureStamper_IsOfficialStampStyle_ClasificaEstilos(string style, bool expected)
    {
        Assert.Equal(expected, SignatureStamper.IsOfficialStampStyle(style));
    }

    [Fact]
    public void SignatureStamper_ResolveEffectiveStampStyle_DegradaSelloOficialEnRolInvestigador()
    {
        Assert.Equal("solo_firma", SignatureStamper.ResolveEffectiveStampStyle("sello_y_firma", "Director del Proyecto", hasSignatureImage: true));
        Assert.Equal("completo", SignatureStamper.ResolveEffectiveStampStyle("solo_sello", "Docente Investigador", hasSignatureImage: false));
        Assert.Equal("sello_y_firma", SignatureStamper.ResolveEffectiveStampStyle("sello_y_firma", "Administrador DIITRA", hasSignatureImage: true));
    }

    [Theory]
    [InlineData("completo")]
    [InlineData("solo_firma")]
    [InlineData("solo_sello")]
    [InlineData("sello_y_firma")]
    public void SignatureStamper_StampSignatureBlock_GeneraPdfValidoParaTodosLosEstilos(string estiloSello)
    {
        var stamper = new SignatureStamper();
        var inputPdf = CreateMinimalPdf();

        var stampedBytes = stamper.StampSignatureBlock(
            pdfBytes: inputPdf,
            nombreFirmante: "Investigador Ejemplo Prueba",
            cedula: "1700000000",
            cargo: "Administrador DIITRA",
            departamento: "Investigación e Innovación",
            rolEnDocumento: "Administrador DIITRA",
            firmaCode: "DFRM-2026-TEST0001",
            firmaImagenB64: null,
            verificationUrl: "https://diitra.istpet.edu.ec/verificacion/DFRM-2026-TEST0001",
            firmadoEn: new DateTime(2026, 6, 15, 14, 30, 0, DateTimeKind.Utc),
            estiloSello: estiloSello);

        Assert.NotNull(stampedBytes);
        Assert.True(stampedBytes.Length > inputPdf.Length);

        // Validar que el PDF resultante se puede abrir y tiene páginas válidas
        using var reader = new PdfReader(new MemoryStream(stampedBytes));
        using var pdf = new PdfDocument(reader);
        Assert.Equal(1, pdf.GetNumberOfPages());
    }

    [Fact]
    public async Task SignatureProfileSubservice_DocenteNoPuedeElegirSelloOficial_AdminSiPuede()
    {
        await using var ctx = CreateContext(nameof(SignatureProfileSubservice_DocenteNoPuedeElegirSelloOficial_AdminSiPuede));
        var adminRole = new Role { IdRol = 1, CodigoRol = RbacRoles.Admin, Nombre = "Administrador DIITRA", EsActivo = true };
        var docenteRole = new Role { IdRol = 2, CodigoRol = RbacRoles.Docente, Nombre = "Docente Investigador", EsActivo = true };
        ctx.Roles.AddRange(adminRole, docenteRole);

        ctx.Users.AddRange(
            new User
            {
                IdUsuario = 101,
                Nombre = "Docente Ejemplo",
                Activo = true,
                UserRoles = new List<UserRole> { new() { IdUsuario = 101, IdRol = 2, Role = docenteRole, EsActivo = true } }
            },
            new User
            {
                IdUsuario = 102,
                Nombre = "Admin Ejemplo",
                Activo = true,
                UserRoles = new List<UserRole> { new() { IdUsuario = 102, IdRol = 1, Role = adminRole, EsActivo = true } }
            });
        await ctx.SaveChangesAsync();

        var storageMock = new Mock<IFileStorageService>();
        var svc = new SignatureProfileSubservice(ctx, storageMock.Object, NullLogger<SignatureProfileSubservice>.Instance);

        await Assert.ThrowsAsync<ArgumentException>(() => svc.UpsertProfileAsync(101, new UpdateSignatureProfileDto
        {
            Cargo = "Docente Investigador",
            Departamento = "Software",
            TipoSello = "sello_y_firma"
        }));

        var adminProfile = await svc.UpsertProfileAsync(102, new UpdateSignatureProfileDto
        {
            Cargo = "Coordinador DIITRA",
            Departamento = "Investigación e Innovación",
            TipoSello = "solo_sello"
        });

        Assert.True(adminProfile.EsConfigurado);
        Assert.Equal("solo_sello", adminProfile.TipoSello);
    }

    [Fact]
    public async Task SignatureVerificationSubservice_DeduplicaPorRolYVerificaHmac()
    {
        await using var ctx = CreateContext(nameof(SignatureVerificationSubservice_DeduplicaPorRolYVerificaHmac));
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["DiitraFirma:SigningSecret"] = "test-secret-key-32-chars-minimum!!" })
            .Build();
        var hashService = new SignatureHashService(config);
        var svc = new SignatureVerificationSubservice(ctx, hashService, NullLogger<SignatureVerificationSubservice>.Instance);

        var docUuid = Guid.NewGuid().ToString();
        var t1 = new DateTime(2026, 6, 1, 10, 0, 0, DateTimeKind.Utc);
        var t2 = new DateTime(2026, 6, 2, 10, 0, 0, DateTimeKind.Utc);
        var hash = SignatureHashService.ComputeSha256(new byte[] { 1, 2, 3 });
        var codeValid = "DFRM-2026-VALID001";
        var hmacValid = hashService.GenerateHmac(hash, "USR-10", t2, codeValid);

        ctx.InvDocumentoFirmas.AddRange(
            new InvDocumentoFirma
            {
                IdFirma = 1,
                Uuid = Guid.NewGuid().ToString(),
                DocumentoUuid = docUuid,
                FirmanteId = "USR-10",
                FirmanteRol = "Director del Proyecto",
                FechaFirma = t1,
                TipoFirma = "DIITRA",
                FirmaCode = "DFRM-2026-OLD00001",
                DocHash = hash,
                HmacHash = hashService.GenerateHmac(hash, "USR-10", t1, "DFRM-2026-OLD00001"),
                FirmaMetadata = JsonSerializer.Serialize(new { nombre = "Docente Ejemplo" }),
                EsValida = true
            },
            new InvDocumentoFirma
            {
                IdFirma = 2,
                Uuid = Guid.NewGuid().ToString(),
                DocumentoUuid = docUuid,
                FirmanteId = "USR-10",
                FirmanteRol = "Director del Proyecto",
                FechaFirma = t2,
                TipoFirma = "DIITRA",
                FirmaCode = codeValid,
                DocHash = hash,
                HmacHash = hmacValid,
                FirmaMetadata = JsonSerializer.Serialize(new { nombre = "Docente Ejemplo" }),
                EsValida = true
            });
        await ctx.SaveChangesAsync();

        var records = (await svc.GetByDocumentAsync(docUuid)).ToList();
        Assert.Single(records);
        Assert.Equal(codeValid, records[0].FirmaCode);

        var verifyOk = await svc.VerifyAsync(codeValid);
        Assert.True(verifyOk.EsValida);
        Assert.Equal("Docente Ejemplo", verifyOk.FirmanteNombre);
    }

    [Fact]
    public void DocumentSignatureLayoutLocator_DetectaTablaDiitraYCentrosDeColumna()
    {
        var inputPdf = CreateMinimalPdf("FIRMAS DE RESPONSABILIDAD\nElaborado por:\nFirma:\nApellidos y Nombres:\nDirector del Proyecto");
        using var reader = new PdfReader(new MemoryStream(inputPdf));
        using var pdf = new PdfDocument(reader);

        var locator = new DocumentSignatureLayoutLocator("Investigador Ejemplo", esDirector: true);
        var processor = new iText.Kernel.Pdf.Canvas.Parser.PdfCanvasProcessor(locator);
        processor.ProcessPageContent(pdf.GetPage(1));

        Assert.True(locator.HasStructuredSignatureTable);
        Assert.NotNull(locator.FirmaY);
        Assert.NotNull(locator.ElaboradoCenterX);
        Assert.Equal(locator.ElaboradoCenterX, locator.ResolveColumnCenterX("Director de Proyecto", "Director del Proyecto"));
    }

    [Fact]
    public void SignatureHashService_VerifyHmac_ManejaValidoAlteradoYMalformado()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["DiitraFirma:SigningSecret"] = "test-secret-key-32-chars-minimum!!" })
            .Build();
        var hashService = new SignatureHashService(config);
        var now = new DateTime(2026, 6, 15, 12, 0, 0, DateTimeKind.Utc);
        var docHash = SignatureHashService.ComputeSha256(new byte[] { 10, 20, 30 });
        var hmac = hashService.GenerateHmac(docHash, "USR-7", now, "DFRM-2026-HMAC0001");

        Assert.True(hashService.VerifyHmac(docHash, "USR-7", now, "DFRM-2026-HMAC0001", hmac));
        Assert.False(hashService.VerifyHmac(docHash, "USR-8", now, "DFRM-2026-HMAC0001", hmac));
        Assert.False(hashService.VerifyHmac(docHash, "USR-7", now, "DFRM-2026-HMAC0001", "no-es-hex!!!"));
        Assert.False(hashService.VerifyHmac(docHash, "USR-7", now, "DFRM-2026-HMAC0001", ""));
    }

    private const string TinyPngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

    [Theory]
    [InlineData("completo", "Director del Proyecto", "Director de Proyecto", true)]
    [InlineData("completo", "Coordinador de Carrera", "Coordinador", false)]
    [InlineData("solo_firma", "Estudiante", "Estudiante", true)]
    [InlineData("solo_sello", "Vicerrector", "Aprobado por", false)]
    [InlineData("sello_y_firma", "Administrador DIITRA", "Revisado por", true)]
    public void SignatureStamper_StructuredTable_CoversAllModesAndColumns(
        string estilo,
        string rol,
        string cargo,
        bool withImage)
    {
        var stamper = new SignatureStamper();
        using var ms = new MemoryStream();
        using (var writer = new PdfWriter(ms))
        using (var pdf = new PdfDocument(writer))
        using (var doc = new Document(pdf))
        {
            var tbl = new Table(4).UseAllAvailableWidth();
            tbl.AddCell("Estudiante");
            tbl.AddCell("Elaborado por:");
            tbl.AddCell("Revisado por:");
            tbl.AddCell("Aprobado por:");
            tbl.AddCell("Firma:");
            tbl.AddCell(" ");
            tbl.AddCell(" ");
            tbl.AddCell(" ");
            tbl.AddCell("Apellidos y Nombres:");
            tbl.AddCell("Docente Ejemplo Cuatro Palabras");
            tbl.AddCell("Coord Ejemplo");
            tbl.AddCell("Vicerrector Ejemplo");
            doc.Add(new Paragraph("FIRMAS DE RESPONSABILIDAD"));
            doc.Add(tbl);
        }

        var inputPdf = ms.ToArray();
        var stamped = stamper.StampSignatureBlock(
            pdfBytes: inputPdf,
            nombreFirmante: "Juan Carlos Perez Gomez",
            cedula: "1700000001",
            cargo: cargo,
            departamento: "Investigación e Innovación",
            rolEnDocumento: rol,
            firmaCode: "DFRM-2026-TBL0001",
            firmaImagenB64: withImage ? $"data:image/png;base64,{TinyPngBase64}" : null,
            verificationUrl: "https://diitra.istpet.edu.ec/verificacion/DFRM-2026-TBL0001",
            firmadoEn: new DateTime(2026, 6, 15, 14, 30, 0, DateTimeKind.Utc),
            estiloSello: estilo);

        Assert.True(stamped.Length > inputPdf.Length);
    }

    [Theory]
    [InlineData("Director de Proyecto", "Director")]
    [InlineData("Coordinador de Carrera", "Revisado 1")]
    [InlineData("Coordinador Académico", "Investigación")]
    [InlineData("Vicerrector", "Aprobado")]
    public void SignatureStamper_StructuredTableFallbackMatrixIndex_AndImageFileResolution(string rol, string cargo)
    {
        var stamper = new SignatureStamper();
        // Tabla con fila Firma: pero sin encabezados Elaborado/Revisado/Aprobado -> usa ResolveMatrixColumnIndex
        var inputPdf = CreateMinimalPdf("FIRMAS DE RESPONSABILIDAD\nFirma:\nApellidos y Nombres:");
        var tempImg = Path.Combine(Path.GetTempPath(), $"sig_test_{Guid.NewGuid():N}.png");
        File.WriteAllBytes(tempImg, Convert.FromBase64String(TinyPngBase64));

        try
        {
            var stamped = stamper.StampSignatureBlock(
                pdfBytes: inputPdf,
                nombreFirmante: "Nombre Largo Tres",
                cedula: "1700000002",
                cargo: cargo,
                departamento: "ISTPET",
                rolEnDocumento: rol,
                firmaCode: "DFRM-2026-MTX0001",
                firmaImagenB64: tempImg,
                verificationUrl: "https://diitra.istpet.edu.ec/verificacion/DFRM-2026-MTX0001",
                firmadoEn: new DateTime(2026, 6, 15, 14, 30, 0, DateTimeKind.Utc),
                estiloSello: "completo");

            Assert.True(stamped.Length > inputPdf.Length);
        }
        finally
        {
            if (File.Exists(tempImg)) File.Delete(tempImg);
        }
    }

    [Fact]
    public void SignatureStamper_GeneralLayoutWithImageAndInvalidImage_Works()
    {
        var stamper = new SignatureStamper();
        var inputPdf = CreateMinimalPdf("Documento General Sin Tabla");

        var withImg = stamper.StampSignatureBlock(
            inputPdf, "Ana Maria Lopez", "1700000003", "Coordinadora", "DIITRA", "Administrador DIITRA",
            "DFRM-2026-GEN0001", TinyPngBase64, "https://diitra.istpet.edu.ec/v/1",
            DateTime.UtcNow, "completo");
        Assert.True(withImg.Length > inputPdf.Length);

        var withSoloFirmaImg = stamper.StampSignatureBlock(
            inputPdf, "Ana Lopez", null, null, null, "Docente",
            "DFRM-2026-GEN0002", TinyPngBase64, "https://diitra.istpet.edu.ec/v/2",
            DateTime.UtcNow, "solo_firma");
        Assert.True(withSoloFirmaImg.Length > inputPdf.Length);

        var withInvalidImg = stamper.StampSignatureBlock(
            inputPdf, "Ana Lopez", null, null, null, null,
            "DFRM-2026-GEN0003", "not-valid-base64!!!", "https://diitra.istpet.edu.ec/v/3",
            DateTime.UtcNow, "completo");
        Assert.True(withInvalidImg.Length > inputPdf.Length);

        Assert.False(SignatureStamper.IsOfficialStampStyle(null));
        Assert.False(SignatureStamper.IsResearcherRole(null));
        Assert.Equal("completo", SignatureStamper.ResolveEffectiveStampStyle(null, null, false));
    }
}
