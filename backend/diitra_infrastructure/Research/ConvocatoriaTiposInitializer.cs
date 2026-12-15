using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using diitra_infrastructure.data.models;

namespace diitra_infrastructure.Research;

/// <summary>
/// Garantiza de forma idempotente la existencia de la tabla pivote inv_convocatoria_tipos
/// y sincroniza los registros históricos desde inv_convocatorias.idTipoConvocatoria.
/// </summary>
public static class ConvocatoriaTiposInitializer
{
    public static async Task EnsureTableAndBackfillAsync(DiitraContext context, ILogger logger)
    {
        if (!context.Database.IsRelational())
        {
            return;
        }

        const string createTableSql = """
            CREATE TABLE IF NOT EXISTS inv_convocatoria_tipos (
                idConvocatoria     INT NOT NULL,
                idTipoConvocatoria INT NOT NULL,
                PRIMARY KEY (idConvocatoria, idTipoConvocatoria),
                INDEX idx_conv_tipos_tipo (idTipoConvocatoria),
                FOREIGN KEY (idConvocatoria) REFERENCES inv_convocatorias(idConvocatoria) ON DELETE CASCADE,
                FOREIGN KEY (idTipoConvocatoria) REFERENCES inv_tipos_convocatoria(idTipoConvocatoria) ON DELETE RESTRICT
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """;

        const string backfillSql = """
            INSERT IGNORE INTO inv_convocatoria_tipos (idConvocatoria, idTipoConvocatoria)
            SELECT c.idConvocatoria, c.idTipoConvocatoria
            FROM inv_convocatorias c
            INNER JOIN inv_tipos_convocatoria t ON t.idTipoConvocatoria = c.idTipoConvocatoria
            WHERE c.idTipoConvocatoria IS NOT NULL;
            """;

        await context.Database.ExecuteSqlRawAsync(createTableSql);
        var migrated = await context.Database.ExecuteSqlRawAsync(backfillSql);
        if (migrated > 0)
        {
            logger.LogInformation(
                "DIITRA Convocatorias: {Count} relaciones históricas migradas a inv_convocatoria_tipos.",
                migrated
            );
        }
    }
}
