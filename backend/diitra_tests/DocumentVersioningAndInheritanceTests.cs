using System.Text.Json;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Common.Documents;
using Diitra.Infrastructure.Common.Storage;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Moq;
using Xunit;

namespace diitra_tests
{
    public class DocumentVersioningAndInheritanceTests
    {
        private static DiitraContext CreateInMemoryContext()
        {
            var options = new DbContextOptionsBuilder<DiitraContext>()
                .UseInMemoryDatabase($"diitra_fase2_{Guid.NewGuid()}")
                .Options;
            return new DiitraContext(options);
        }

        [Fact]
        public async Task DocumentTemplateRepository_SaveAsync_CreatesImmutableVersionSnapshots()
        {
            await using var ctx = CreateInMemoryContext();
            var repo = new DocumentTemplateRepository(ctx);

            var template = DocumentTemplate.Create(
                code: "ACTA_COMITE",
                name: "Acta de Comité",
                htmlContent: "<div>v1</div>",
                category: DocumentCategory.ActaAprobacion,
                version: 1);

            ctx.DocumentTemplates.Add(template);
            await repo.SaveAsync(template);

            // Guardar v1 de nuevo no debe duplicar la versión
            await repo.SaveAsync(template);

            template.UpdateContent("<div>v2</div>", null, null, "admin");
            await repo.SaveAsync(template);

            var versions = await ctx.DocumentTemplateVersions
                .Where(v => v.TemplateCode == "ACTA_COMITE")
                .OrderBy(v => v.Version)
                .ToListAsync();

            Assert.Equal(2, versions.Count);
            Assert.Equal(1, versions[0].Version);
            Assert.Equal("<div>v1</div>", versions[0].HtmlContent);
            Assert.Equal(2, versions[1].Version);
            Assert.Equal("<div>v2</div>", versions[1].HtmlContent);
        }

        [Fact]
        public async Task DocumentInstanceService_CreateAsync_IncrementsSequenceNumberForMultipleCardinality()
        {
            await using var ctx = CreateInMemoryContext();
            var tpl = DocumentTemplate.Create(
                code: "INFORME_AVANCE_MULTI",
                name: "Informe de Avance",
                htmlContent: "<div>Avance</div>",
                category: DocumentCategory.InformeAvance,
                cardinality: "MULTIPLE");
            ctx.DocumentTemplates.Add(tpl);
            await ctx.SaveChangesAsync();

            var service = new DocumentInstanceService(
                ctx,
                Mock.Of<IFileStorageService>(),
                Mock.Of<IServiceProvider>());

            var i1 = await service.CreateAsync("INFORME_AVANCE_MULTI", "proj-1", "docente", "Avance 1");
            var i2 = await service.CreateAsync("INFORME_AVANCE_MULTI", "proj-1", "docente", "Avance 2");
            var i3 = await service.CreateAsync("INFORME_AVANCE_MULTI", "proj-1", "docente", "Avance 3");

            Assert.Equal(1, i1.SequenceNumber);
            Assert.Equal(2, i2.SequenceNumber);
            Assert.Equal(3, i3.SequenceNumber);
        }

        [Fact]
        public async Task DocumentInstanceService_DeclarativeInheritance_CopiesFieldsAndTracksRelation()
        {
            await using var ctx = CreateInMemoryContext();

            var parentTpl = DocumentTemplate.Create(
                code: "DOC_PADRE",
                name: "Documento Padre",
                htmlContent: "<div>Padre</div>",
                category: DocumentCategory.Protocolo);

            var childTpl = DocumentTemplate.Create(
                code: "DOC_HIJO",
                name: "Documento Hijo",
                htmlContent: "<div>Hijo</div>",
                category: DocumentCategory.Protocolo,
                inheritanceConfigJson: "{\"sourceTemplateCode\":\"DOC_PADRE\",\"fieldMappings\":{\"ObjetivoGeneral\":\"ObjetivoHeredado\",\"Carrera\":\"Carrera\"},\"overwriteExisting\":false}");

            ctx.DocumentTemplates.AddRange(parentTpl, childTpl);
            await ctx.SaveChangesAsync();

            var service = new DocumentInstanceService(
                ctx,
                Mock.Of<IFileStorageService>(),
                Mock.Of<IServiceProvider>());

            var parent = await service.CreateAsync("DOC_PADRE", "proj-herencia", "docente", "Padre");
            parent.UpdateDataSnapshot("{\"ObjetivoGeneral\":\"Investigar IA\",\"Carrera\":\"Software\"}");
            await ctx.SaveChangesAsync();

            // Al crear el hijo, hereda automáticamente y crea DocDocumentoRelacion
            var child = await service.CreateAsync("DOC_HIJO", "proj-herencia", "docente", "Hijo");

            Assert.False(string.IsNullOrWhiteSpace(child.DataSnapshotJson));
            using (var doc = JsonDocument.Parse(child.DataSnapshotJson!))
            {
                Assert.Equal("Investigar IA", doc.RootElement.GetProperty("ObjetivoHeredado").GetString());
                Assert.Equal("Software", doc.RootElement.GetProperty("Carrera").GetString());
            }

            var rel = await ctx.DocumentoRelaciones.FirstOrDefaultAsync(r => r.TargetInstanceUuid == child.Uuid);
            Assert.NotNull(rel);
            Assert.Equal(parent.Uuid, rel!.SourceInstanceUuid);
            Assert.Equal(parent.ContentVersion, rel.SourceContentVersion);

            // Actualizar padre y resincronizar con overwriteExisting = true
            parent.UpdateDataSnapshot("{\"ObjetivoGeneral\":\"Investigar IA v2\",\"Carrera\":\"Software\"}");
            await ctx.SaveChangesAsync();

            var syncRes = await service.SyncFromParentAsync(child.Uuid, overwriteExisting: true);
            Assert.True(syncRes.Success);
            Assert.Equal(2, syncRes.FieldsUpdated);
            Assert.Equal(parent.ContentVersion, syncRes.SourceContentVersion);

            using (var doc2 = JsonDocument.Parse(child.DataSnapshotJson!))
            {
                Assert.Equal("Investigar IA v2", doc2.RootElement.GetProperty("ObjetivoHeredado").GetString());
            }
        }
    }
}
