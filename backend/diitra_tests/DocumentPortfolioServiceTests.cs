using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Common.Documents;
using Diitra.Infrastructure.Common.Storage;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Moq;
using Xunit;

namespace diitra_tests
{
    public class DocumentPortfolioServiceTests
    {
        private static DiitraContext CreateInMemoryContext()
        {
            var options = new DbContextOptionsBuilder<DiitraContext>()
                .UseInMemoryDatabase($"diitra_fase4_{Guid.NewGuid()}")
                .Options;
            return new DiitraContext(options);
        }

        [Fact]
        public async Task PortfolioService_EnforcesCardinalityAndDetectsParentUpdates()
        {
            await using var ctx = CreateInMemoryContext();

            var parentTpl = DocumentTemplate.Create(
                code: "PLAN_TEST",
                name: "Plan Base",
                htmlContent: "<div>Plan</div>",
                category: DocumentCategory.Protocolo,
                requiresSignature: true,
                cardinality: "SINGLE");

            var childTpl = DocumentTemplate.Create(
                code: "EVAL_TEST",
                name: "Evaluación Derivada",
                htmlContent: "<div>Eval</div>",
                category: DocumentCategory.Protocolo,
                cardinality: "SINGLE",
                inheritanceConfigJson: "{\"sourceTemplateCode\":\"PLAN_TEST\",\"fieldMappings\":{\"Tema\":\"Tema\"}}");

            var multiTpl = DocumentTemplate.Create(
                code: "AVANCE_TEST",
                name: "Informe de Avance",
                htmlContent: "<div>Avance</div>",
                category: DocumentCategory.InformeAvance,
                cardinality: "MULTIPLE");

            ctx.DocumentTemplates.AddRange(parentTpl, childTpl, multiTpl);
            await ctx.SaveChangesAsync();

            var instanceSvc = new DocumentInstanceService(ctx, Mock.Of<IFileStorageService>(), Mock.Of<IServiceProvider>());
            var portfolioSvc = new DocumentPortfolioService(ctx, instanceSvc);

            // Crear instancia SINGLE
            var p1 = await portfolioSvc.CreateInstanceAsync(new CreatePortfolioInstanceRequest("PLAN_TEST", "proj-p1"), "docente");
            Assert.True(p1.Success);
            Assert.Equal(1, p1.Document!.SequenceNumber);

            // Segundo intento sobre plantilla SINGLE debe rechazarse
            var pDup = await portfolioSvc.CreateInstanceAsync(new CreatePortfolioInstanceRequest("PLAN_TEST", "proj-p1"), "docente");
            Assert.False(pDup.Success);

            // Poblar snapshot en el padre y crear hijo derivado
            var parentEntity = await ctx.DocumentInstances.FirstAsync(i => i.Uuid == p1.Document.Uuid);
            parentEntity.UpdateDataSnapshot("{\"Tema\":\"Robótica Educativa\"}");
            await ctx.SaveChangesAsync();

            var c1 = await portfolioSvc.CreateInstanceAsync(new CreatePortfolioInstanceRequest("EVAL_TEST", "proj-p1"), "docente");
            Assert.True(c1.Success);
            Assert.True(c1.InheritedFromParent);
            Assert.Equal(p1.Document.Uuid, c1.ParentInstanceUuid);

            // Crear 2 instancias MULTIPLE
            var m1 = await portfolioSvc.CreateInstanceAsync(new CreatePortfolioInstanceRequest("AVANCE_TEST", "proj-p1", Title: "Avance 1"), "docente");
            var m2 = await portfolioSvc.CreateInstanceAsync(new CreatePortfolioInstanceRequest("AVANCE_TEST", "proj-p1", Title: "Avance 2"), "docente");
            Assert.True(m1.Success && m2.Success);
            Assert.Equal(1, m1.Document!.SequenceNumber);
            Assert.Equal(2, m2.Document!.SequenceNumber);

            // Modificar padre después de crear el hijo -> HasParentUpdate debe pasar a true
            parentEntity.UpdateDataSnapshot("{\"Tema\":\"Robótica Educativa v2\"}");
            await ctx.SaveChangesAsync();

            var portfolio = await portfolioSvc.GetPortfolioAsync("proj-p1", "PROYECTO");
            Assert.Equal(3, portfolio.PlantillasDisponibles.Count);
            Assert.Equal(4, portfolio.Documentos.Count);

            var childSummary = portfolio.Documentos.First(d => d.TemplateCode == "EVAL_TEST");
            Assert.True(childSummary.HasParentUpdate);
            Assert.Equal("PLAN_TEST", childSummary.ParentTemplateCode);
        }
    }
}
