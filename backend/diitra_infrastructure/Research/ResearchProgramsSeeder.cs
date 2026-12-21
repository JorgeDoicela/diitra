using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace diitra_infrastructure.Research
{
    public static class ResearchProgramsSeeder
    {
        public static readonly IReadOnlyList<string> OfficialPrograms = new[]
        {
            "Programa de Investigación en Contabilidad y Asesoría Tributaria",
            "Programa de Investigación en Desarrollo de Software",
            "Programa de Investigación en Diseño Gráfico",
            "Programa de Investigación en Educación",
            "Programa de Investigación en Entrenamiento Deportivo",
            "Programa de Investigación en Gastronomía",
            "Programa de Investigación en Marketing y Comercio",
            "Programa de Investigación en Mecánica Automotriz",
            "Programa de Investigación en Redes y Telecomunicaciones",
            "Programa de Investigación en Electrónica",
            "Programa de Investigación en Talento Humano"
        };

        private static readonly HashSet<string> LegacySamplePrograms = new(StringComparer.OrdinalIgnoreCase)
        {
            "Programa de Transformación Digital",
            "Programa de Sostenibilidad Urbana",
            "Programa de Innovación Social"
        };

        /// <summary>
        /// Sincroniza de forma idempotente el catálogo oficial de Programas de Investigación ISTPET:
        /// asegura que existan y estén activos los 11 programas oficiales y desactiva los ejemplos obsoletos
        /// sin eliminar registros históricos.
        /// </summary>
        public static async Task SyncOfficialProgramsAsync(
            DiitraContext context,
            ILogger? logger = null,
            CancellationToken ct = default)
        {
            var existing = await context.InvProgramas.ToListAsync(ct);
            var existingByName = existing
                .GroupBy(p => p.Nombre.Trim(), StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            int added = 0;
            int reactivated = 0;
            int deactivated = 0;

            foreach (var officialName in OfficialPrograms)
            {
                if (existingByName.TryGetValue(officialName, out var match))
                {
                    if (match.Nombre != officialName)
                    {
                        match.Nombre = officialName;
                    }
                    if (match.Activo != true)
                    {
                        match.Activo = true;
                        reactivated++;
                    }
                }
                else
                {
                    context.InvProgramas.Add(new InvPrograma
                    {
                        Uuid = Guid.NewGuid().ToString(),
                        Nombre = officialName,
                        Activo = true,
                        FechaRegistro = DateTime.Now
                    });
                    added++;
                }
            }

            foreach (var item in existing)
            {
                if (LegacySamplePrograms.Contains(item.Nombre.Trim()) && item.Activo != false)
                {
                    item.Activo = false;
                    deactivated++;
                }
            }

            if (added > 0 || reactivated > 0 || deactivated > 0 || context.ChangeTracker.HasChanges())
            {
                await context.SaveChangesAsync(ct);
                logger?.LogInformation(
                    "DIITRA Programas Seeder: sincronizados ({Added} nuevos, {Reactivated} reactivados, {Deactivated} obsoletos desactivados).",
                    added, reactivated, deactivated);
            }
        }
    }
}
