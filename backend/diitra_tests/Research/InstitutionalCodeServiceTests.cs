using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_application.Research;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Diitra.Domain.Common.Documents;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace diitra_tests.Research
{
    public class InstitutionalCodeServiceTests
    {
        private sealed class FakeAcademicPeriodService : IAcademicPeriodService
        {
            public Task<AcademicPeriodDto?> GetActivePeriodAsync(CancellationToken ct = default) =>
                Task.FromResult<AcademicPeriodDto?>(new AcademicPeriodDto
                {
                    IdPeriodo = "PER-2627",
                    Detalle = "OCTUBRE 2026 - MARZO 2027",
                    Activo = true
                });

            public Task<string?> GetActivePeriodIdAsync(CancellationToken ct = default) =>
                Task.FromResult<string?>("PER-2627");

            public Task<AcademicPeriodDto?> GetByIdAsync(string idPeriodo, CancellationToken ct = default) =>
                Task.FromResult<AcademicPeriodDto?>(new AcademicPeriodDto
                {
                    IdPeriodo = idPeriodo,
                    Detalle = "OCTUBRE 2026 - MARZO 2027",
                    Activo = true
                });

            public Task<IReadOnlyList<AcademicPeriodDto>> GetVisiblePeriodsAsync(int? limit = null, bool includeAll = false, CancellationToken ct = default) =>
                Task.FromResult<IReadOnlyList<AcademicPeriodDto>>(new List<AcademicPeriodDto>
                {
                    new AcademicPeriodDto
                    {
                        IdPeriodo = "PER-2627",
                        Detalle = "OCTUBRE 2026 - MARZO 2027",
                        Activo = true
                    }
                });
        }

        private static DiitraContext CreateInMemoryContext()
        {
            var options = new DbContextOptionsBuilder<DiitraContext>()
                .UseInMemoryDatabase($"InstitutionalCode_{Guid.NewGuid()}")
                .Options;
            return new DiitraContext(options);
        }

        [Fact]
        public void DeriveShortPeriodCode_ExtractsSpanOrSingleYear()
        {
            Assert.Equal("26.27", InstitutionalCodeService.DeriveShortPeriodCode("OCTUBRE 2026 - MARZO 2027", null, null));
            Assert.Equal("26", InstitutionalCodeService.DeriveShortPeriodCode("ABRIL 2026 - SEPTIEMBRE 2026", null, null));
        }

        [Fact]
        public async Task GenerateNextProjectCodeAsync_GeneratesSequentialCodesForResearchAndInnovation()
        {
            await using var context = CreateInMemoryContext();
            context.DocumentTemplates.Add(DocumentTemplate.Create(
                "PROTOCOLO_INVESTIGACION", "Protocolo de Investigación", "<html/>", DocumentCategory.Protocolo));
            context.DocumentTemplates.Add(DocumentTemplate.Create(
                "PROTOCOLO_INNOVACION", "Protocolo de Innovación", "<html/>", DocumentCategory.Protocolo));
            await context.SaveChangesAsync();

            await InstitutionalCodeService.EnsureSchemaAndDefaultsAsync(context);
            var service = new InstitutionalCodeService(context, new FakeAcademicPeriodService());

            var firstInv = await service.GenerateNextProjectCodeAsync("INVESTIGACION", "PROTOCOLO_INVESTIGACION", "PER-2627", "OCTUBRE 2026 - MARZO 2027");
            Assert.Equal("INV-PROY-26.27-01", firstInv);

            context.InvProyectos.Add(new InvProyecto
            {
                Uuid = Guid.NewGuid().ToString(),
                Titulo = "Proyecto Aprobado 1",
                CodigoInstitucional = firstInv,
                Estado = "Aprobado"
            });
            await context.SaveChangesAsync();

            var secondInv = await service.GenerateNextProjectCodeAsync("INVESTIGACION", "PROTOCOLO_INVESTIGACION", "PER-2627", "OCTUBRE 2026 - MARZO 2027");
            Assert.Equal("INV-PROY-26.27-02", secondInv);

            var firstInn = await service.GenerateNextProjectCodeAsync("INNOVACION", "PROTOCOLO_INNOVACION", "PER-2627", "OCTUBRE 2026 - MARZO 2027");
            Assert.Equal("INN-PROY-26.27-01", firstInn);
        }

        [Fact]
        public async Task SaveConfigurationAsync_AppliesCustomPrefixesDocumentAndPeriodOverride()
        {
            await using var context = CreateInMemoryContext();
            context.DocumentTemplates.Add(DocumentTemplate.Create(
                "PROTOCOLO_INVESTIGACION", "Protocolo de Investigación", "<html/>", DocumentCategory.Protocolo));
            await context.SaveChangesAsync();

            var service = new InstitutionalCodeService(context, new FakeAcademicPeriodService());

            await service.SaveConfigurationAsync(new UpdateInstitutionalCodeConfigRequest
            {
                Pattern = "{EJE}-{DOC}-{PERIODO}-{SEQ:3}",
                ResearchPrefix = "IST-INV",
                InnovationPrefix = "IST-INN",
                Documents = new List<UpdateDocumentPrefixItem>
                {
                    new() { TemplateCode = "PROTOCOLO_INVESTIGACION", CodePrefix = "PROT" }
                },
                Periods = new List<UpdatePeriodOverrideItem>
                {
                    new() { IdPeriodo = "PER-2627", CustomCode = "26B" }
                }
            }, "admin@istpet.edu.ec");

            var generated = await service.GenerateNextProjectCodeAsync("INVESTIGACION", "PROTOCOLO_INVESTIGACION", "PER-2627", "OCTUBRE 2026 - MARZO 2027");
            Assert.Equal("IST-INV-PROT-26B-001", generated);
        }

        [Fact]
        public async Task GetConfigurationAsync_ReturnsTemplatesWithFallbackPrefixesAndPeriods()
        {
            await using var context = CreateInMemoryContext();
            context.DocumentTemplates.Add(DocumentTemplate.Create(
                "PROTOCOLO_INVESTIGACION", "Protocolo de Investigación", "<html/>", DocumentCategory.Protocolo));
            context.DocumentTemplates.Add(DocumentTemplate.Create(
                "PLANTILLA_CUSTOM", "Plantilla Personalizada", "<html/>", DocumentCategory.ActaAprobacion));
            await context.SaveChangesAsync();

            var service = new InstitutionalCodeService(context, new FakeAcademicPeriodService());
            var cfg = await service.GetConfigurationAsync();

            Assert.Equal(2, cfg.Documents.Count);
            Assert.Contains(cfg.Documents, d => d.TemplateCode == "PROTOCOLO_INVESTIGACION" && d.CodePrefix == "PROY");
            Assert.Contains(cfg.Documents, d => d.TemplateCode == "PLANTILLA_CUSTOM" && d.CodePrefix == "DOC");
            Assert.Single(cfg.Periods);
            Assert.Equal("26.27", cfg.Periods[0].EffectiveCode);
        }
    }
}
