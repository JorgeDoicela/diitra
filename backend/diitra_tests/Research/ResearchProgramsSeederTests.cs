using System;
using System.Linq;
using System.Threading.Tasks;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace diitra_tests.Research
{
    public class ResearchProgramsSeederTests
    {
        private static DiitraContext CreateInMemoryContext()
        {
            var options = new DbContextOptionsBuilder<DiitraContext>()
                .UseInMemoryDatabase($"ResearchProgramsSeeder_{Guid.NewGuid()}")
                .Options;
            return new DiitraContext(options);
        }

        [Fact]
        public async Task SyncOfficialProgramsAsync_InsertsAllOfficialPrograms_AndDeactivatesLegacySamples()
        {
            await using var context = CreateInMemoryContext();

            context.InvProgramas.AddRange(
                new InvPrograma { Uuid = Guid.NewGuid().ToString(), Nombre = "Programa de Transformación Digital", Activo = true },
                new InvPrograma { Uuid = Guid.NewGuid().ToString(), Nombre = "Programa de Sostenibilidad Urbana", Activo = true },
                new InvPrograma { Uuid = Guid.NewGuid().ToString(), Nombre = "Programa de Innovación Social", Activo = true }
            );
            await context.SaveChangesAsync();

            await ResearchProgramsSeeder.SyncOfficialProgramsAsync(context);

            var activeNames = await context.InvProgramas
                .Where(p => p.Activo == true)
                .Select(p => p.Nombre)
                .ToListAsync();

            Assert.Equal(ResearchProgramsSeeder.OfficialPrograms.Count, activeNames.Count);
            foreach (var official in ResearchProgramsSeeder.OfficialPrograms)
            {
                Assert.Contains(official, activeNames);
            }

            var inactiveLegacyCount = await context.InvProgramas
                .CountAsync(p => p.Activo == false);
            Assert.Equal(3, inactiveLegacyCount);
        }

        [Fact]
        public async Task SyncOfficialProgramsAsync_IsIdempotentOnRepeatedRuns()
        {
            await using var context = CreateInMemoryContext();

            await ResearchProgramsSeeder.SyncOfficialProgramsAsync(context);
            await ResearchProgramsSeeder.SyncOfficialProgramsAsync(context);

            var totalCount = await context.InvProgramas.CountAsync();
            Assert.Equal(ResearchProgramsSeeder.OfficialPrograms.Count, totalCount);
        }
    }
}
