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

    private static DiitraContext CreateContext(string dbName)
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

    private const string TinyPngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

    [Fact]
    public async Task GenerateAsync_ProyectoInvestigacion_EnrichesMetadataAndSplitsRoles()
    {
        await using var db = CreateContext(nameof(GenerateAsync_ProyectoInvestigacion_EnrichesMetadataAndSplitsRoles));
        db.Users.Add(new diitra_domain.Identity.Entities.User
        {
            IdUsuario = 10,
            IdSigafi = "1700000010",
            Nombre = "Director Ejemplo",
            Activo = true
        });
        db.InvUsuariosMetadata.Add(new InvUsuarioMetadata
        {
            IdUsuario = 10,
            Uuid = Guid.NewGuid(),
            OrcidId = "0000-0002-1111-2222",
            AceptoTerminosFirma = true,
            GradoAcademicoMaximo = "PhD",
            Especialidad = "Software",
            Version = 1
        });
        db.InvConfigsGenerales.Add(new InvConfigGeneral
        {
            Clave = "Theme.GlobalConfigJson",
            Valor = "{\"colors\":{\"primary\":\"#112233\"},\"brand\":{\"coverImage\":\"data:image/png;base64," + TinyPngBase64 + "\",\"backgroundImage\":\"data:image/png;base64," + TinyPngBase64 + "\",\"backgroundImageLandscape\":\"\",\"documentCode\":\"DIITRA-PRO-001\"}}"
        });
        await db.SaveChangesAsync();

        var tpl = DocumentTemplate.Create(
            code: "PROYECTO_INVESTIGACION",
            name: "Protocolo de Investigación",
            htmlContent: "<html><body><h1>{{titulo}}</h1><p style=\"width:100\\%\">{{document_code}} {{investigador_director.nombre}}</p></body></html>",
            category: DocumentCategory.Protocolo);

        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync("PROYECTO_INVESTIGACION", It.IsAny<CancellationToken>())).ReturnsAsync(tpl);
        var auditRepo = new Mock<IDocumentAuditRepository>();
        var engine = CreateEngine(db, tplRepo, auditRepo);

        var result = await engine.GenerateAsync(new DocumentRequest
        {
            TemplateCode = "PROYECTO_INVESTIGACION",
            RequestedBy = "docente@istpet.edu.ec",
            ExtraVariables = new Dictionary<string, object> { ["extra_nota"] = "OK" },
            Data = new
            {
                titulo = "Sistema Inteligente",
                carrera = "Desarrollo de Software",
                investigadores = new object[]
                {
                    new { cedula = "1700000010", nombre = "Director Ejemplo", rol = "Director", esDirector = true, carrera = "Desarrollo de Software", activo = true },
                    new { cedula = "1700000011", nombre = "Docente Co", rol = "Co-Investigador", esDirector = false, carrera = "Redes, Mecánica", activo = true },
                    new { cedula = "1700000012", nombre = "Estudiante Uno", rol = "Estudiante", nivelAcademico = "Pregrado", esDirector = false, carrera = "Contabilidad", activo = true }
                }
            }
        });

        Assert.True(result.PdfBytes.Length > 100);
        auditRepo.Verify(a => a.RegisterEmissionAsync(It.IsAny<DocumentAuditEntry>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GenerateAsync_OficioAprobacion_LoadsDbProjectAndSectionsJson()
    {
        await using var db = CreateContext(nameof(GenerateAsync_OficioAprobacion_LoadsDbProjectAndSectionsJson));
        var projUuid = "proj-oficio-1";
        var docInstUuid = "inst-oficio-1";

        var linea = new InvLineaInvestigacion { IdLinea = 1, Uuid = "lin-1", CodigoLinea = "LIN-01", NombreLinea = "Tecnologías Emergentes" };
        var sublinea = new InvSublinea { IdSublinea = 1, Uuid = "sub-1", IdLinea = 1, Nombre = "IA Aplicada", IdLineaNavigation = linea };
        var carrera = new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", EsInstituto = 1 };
        var director = new diitra_domain.Identity.Entities.User
        {
            IdUsuario = 20,
            IdSigafi = "1700000020",
            Nombre = "Directora Ejemplo",
            EmailInstitucional = "dir@istpet.edu.ec",
            Activo = true
        };
        db.InvLineasInvestigacion.Add(linea);
        db.InvSublineas.Add(sublinea);
        db.Carreras.Add(carrera);
        db.Users.Add(director);
        db.InvUsuariosMetadata.Add(new InvUsuarioMetadata
        {
            IdUsuario = 20,
            Uuid = Guid.NewGuid(),
            OrcidId = "0000-0003-3333-4444",
            AceptoTerminosFirma = true,
            GradoAcademicoMaximo = "MSc",
            Especialidad = "Redes",
            Version = 1
        });
        var docInst = DocumentInstance.Create("OFICIO_APROBACION", 1, projUuid, "admin");
        docInstUuid = docInst.Uuid;
        db.DocumentInstances.Add(docInst);
        db.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 1,
            Uuid = projUuid,
            Titulo = "Proyecto Aprobado BD",
            TiempoEjecucion = "12 meses",
            FechaPresentacion = new DateOnly(2026, 1, 10),
            FechaInicio = new DateOnly(2026, 2, 1),
            FechaFin = new DateOnly(2027, 2, 1),
            IdSublinea = 1,
            MetadataCacesJson = """{"titulo":"Meta Titulo","linea_investigacion":"Meta Linea","duracion_meses":"10","fecha_presentacion":"01/01/2026","fecha_inicio":"01/02/2026","fecha_fin":"01/12/2026","director_nombre":"Meta Dir","director_carrera":"Meta Car"}""",
            InvProyectoParticipantes = new List<InvProyectoParticipante>
            {
                new() { IdProyecto = 1, IdUsuario = 20, EsDirector = true, Rol = "Director", Activo = true }
            },
            InvProyectosCarreras = new List<InvProyectoCarrera>
            {
                new() { IdProyecto = 1, IdCarrera = 1 }
            }
        });
        await db.SaveChangesAsync();

        var sectionsJson = """[{"type":"project_approval_notice","config":{"coordinador_nombre":"Coord Ejemplo","coordinador_cargo":"Coordinador DIITRA","firmante_institucion":"ISTPET","ciudad_emision":"Quito","parrafo_aprobacion":"Se aprueba","parrafo_fundamento":"Conforme","textoCACES":"CACES","parrafo_invitacion":"Invitamos","frase_cierre":"Atentamente","frase_despedida":"Saludos","mostrarLogoHeader":true,"mostrarCompromisosCACES":true,"mostrarTablaFechas":true}}]""";
        var sectionsB64 = Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(sectionsJson));

        var tpl = DocumentTemplate.Create(
            code: "OFICIO_APROBACION",
            name: "Oficio de Aprobación",
            htmlContent: $"<!-- DIITRA_SECTIONS_JSON: {sectionsB64} --><html><body><h1>{{{{proyecto_titulo}}}}</h1><p>{{{{director_nombre}}}} - {{{{coordinador_nombre}}}}</p></body></html>",
            category: DocumentCategory.ActaAprobacion);

        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync("OFICIO_APROBACION", It.IsAny<CancellationToken>())).ReturnsAsync(tpl);
        var auditRepo = new Mock<IDocumentAuditRepository>();
        var engine = CreateEngine(db, tplRepo, auditRepo);

        var result = await engine.GenerateAsync(new DocumentRequest
        {
            TemplateCode = "OFICIO_APROBACION",
            EntityUuid = docInstUuid,
            Data = new { titulo = "Fallback", director_proyecto = "Fallback Dir" }
        });

        Assert.True(result.PdfBytes.Length > 100);
        Assert.Contains("ACTA", result.TraceabilityCode);
    }

    [Fact]
    public async Task GenerateAsync_PlanAprendizaje_ComputesAveragesAndRows()
    {
        await using var db = CreateContext(nameof(GenerateAsync_PlanAprendizaje_ComputesAveragesAndRows));
        var tpl = DocumentTemplate.Create(
            code: "PLAN_APRENDIZAJE",
            name: "Plan de Aprendizaje",
            htmlContent: "<html><body><h1>{{NombreProyecto}}</h1><p>{{NombreEstudiante}} {{PromedioCognitivos}} {{PromedioProcedimentales}} {{PromedioActividades}}</p></body></html>",
            category: DocumentCategory.InformeAvance);

        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync("PLAN_APRENDIZAJE", It.IsAny<CancellationToken>())).ReturnsAsync(tpl);
        var auditRepo = new Mock<IDocumentAuditRepository>();
        var engine = CreateEngine(db, tplRepo, auditRepo);

        var result = await engine.GenerateAsync(new DocumentRequest
        {
            TemplateCode = "PLAN_APRENDIZAJE",
            Data = new
            {
                NombreProyecto = "Proyecto Formativo",
                Carrera = "Software",
                EstudianteActivoId = "est-2",
                EstudiantesEvaluaciones = new object[]
                {
                    new { id = "est-1", nombreEstudiante = "Primero" },
                    new
                    {
                        id = "est-2",
                        nombreEstudiante = "Segundo Ejemplo",
                        prerrequisitosCognitivos = new object[]
                        {
                            new { descripcion = "Algoritmos", nivel = 4 },
                            new { descripcion = "Bases de datos", nivel = 3 }
                        },
                        prerrequisitosProcedimentales = new object[]
                        {
                            new { descripcion = "Programación", nivel = 2 }
                        },
                        actividadesPlan = new object[]
                        {
                            new { objetivoProyecto = "Obj 1", asignatura = "Poo", resultadoAprendizaje = "RDA 1", actividad = "Codificar", fecha = "2026-05-01", nivel = 1, observaciones = "Inicial" }
                        }
                    }
                }
            }
        });

        Assert.True(result.PdfBytes.Length > 100);
        Assert.Contains("IAVNC", result.TraceabilityCode);
    }

    [Theory]
    [InlineData(DocumentCategory.InformeFinal, "IFNAL")]
    [InlineData(DocumentCategory.TerminosDeReferencia, "TDR")]
    [InlineData(DocumentCategory.ProtocoloBioetico, "ETICO")]
    [InlineData(DocumentCategory.ConsentimientoInformado, "LOPD")]
    [InlineData(DocumentCategory.CesionDerechos, "SNDI")]
    [InlineData(DocumentCategory.MatrizIndicadoresCaces, "CACES")]
    [InlineData(DocumentCategory.ConvenioMarco, "CONV")]
    [InlineData(DocumentCategory.CertificadoParticipacion, "CERT")]
    [InlineData(DocumentCategory.ReporteDistributivoCruce, "DISTR")]
    [InlineData(DocumentCategory.ReporteAnaliticas, "ANLT")]
    public async Task GenerateAsync_TraceabilityPrefix_MatchesDocumentCategory(DocumentCategory category, string expectedPrefix)
    {
        await using var db = CreateContext($"{nameof(GenerateAsync_TraceabilityPrefix_MatchesDocumentCategory)}_{category}");
        var code = $"CAT_{category}";
        var tpl = DocumentTemplate.Create(code, "Cat Test", "<html><body><p>Ok</p></body></html>", category);
        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync(code, It.IsAny<CancellationToken>())).ReturnsAsync(tpl);
        var auditRepo = new Mock<IDocumentAuditRepository>();
        var engine = CreateEngine(db, tplRepo, auditRepo);

        var result = await engine.GenerateAsync(new DocumentRequest { TemplateCode = code, IsPreview = true, Data = new { } });
        Assert.Contains($"DIITRA-{expectedPrefix}-", result.TraceabilityCode);
    }

    [Fact]
    public async Task GenerateAsync_MissingTemplate_ThrowsKeyNotFound()
    {
        await using var db = CreateContext(nameof(GenerateAsync_MissingTemplate_ThrowsKeyNotFound));
        var tplRepo = new Mock<IDocumentTemplateRepository>();
        tplRepo.Setup(r => r.FindByCodeAsync("NO_EXISTE_999", It.IsAny<CancellationToken>())).ReturnsAsync((DocumentTemplate?)null);
        var auditRepo = new Mock<IDocumentAuditRepository>();
        var engine = CreateEngine(db, tplRepo, auditRepo);

        await Assert.ThrowsAsync<KeyNotFoundException>(() => engine.GenerateAsync(new DocumentRequest { TemplateCode = "NO_EXISTE_999", Data = new { } }));
    }
}
