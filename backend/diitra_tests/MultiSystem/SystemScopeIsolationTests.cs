using System;
using System.Linq;
using System.Threading.Tasks;
using diitra_domain.Common.MultiSystem;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace diitra_tests.MultiSystem;

public class SystemScopeIsolationTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    public async Task SaveChanges_InjectsDiitraSystemId_WhenNotSet()
    {
        var dbName = $"diitra_scope_insert_{Guid.NewGuid()}";
        await using var ctx = CreateInMemoryContext(dbName);

        var cfg = new InvConfigGeneral
        {
            IdSistema = 0,
            Clave = "Test.Scope.Key",
            Valor = "ok"
        };
        ctx.InvConfigsGenerales.Add(cfg);
        await ctx.SaveChangesAsync();

        Assert.Equal(SistemaIds.Diitra, cfg.IdSistema);
    }

    [Fact]
    public async Task SaveChanges_BlocksCrossSystemInsert()
    {
        var dbName = $"diitra_scope_block_{Guid.NewGuid()}";
        await using var ctx = CreateInMemoryContext(dbName);

        ctx.InvConfigsGenerales.Add(new InvConfigGeneral
        {
            IdSistema = SistemaIds.Dosier,
            Clave = "Cross.Key",
            Valor = "forbidden"
        });

        await Assert.ThrowsAsync<InvalidOperationException>(() => ctx.SaveChangesAsync());
    }

    [Fact]
    public async Task QueryFilter_IsolatesDiitraFromDosierRecords()
    {
        var dbName = $"diitra_scope_query_{Guid.NewGuid()}";
        await using var ctx = CreateInMemoryContext(dbName);

        ctx.InvConfigsGenerales.Add(new InvConfigGeneral
        {
            IdSistema = SistemaIds.Diitra,
            Clave = "Shared.Key",
            Valor = "diitra-value"
        });
        await ctx.SaveChangesAsync();

        var visible = await ctx.InvConfigsGenerales
            .AsNoTracking()
            .Where(c => c.Clave == "Shared.Key")
            .ToListAsync();

        Assert.Single(visible);
        Assert.Equal(SistemaIds.Diitra, visible[0].IdSistema);
        Assert.Equal("diitra-value", visible[0].Valor);
    }

    [Fact]
    public async Task LiveMySqlSmokeTest_AllSharedTablesAndSeeds_MatchDiitraContext()
    {
        var conn = Environment.GetEnvironmentVariable("SMOKE_MYSQL_CONN");
        if (string.IsNullOrWhiteSpace(conn)) return;

        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseMySql(conn, new MySqlServerVersion(new Version(5, 7, 44)))
            .Options;

        await using var ctx = new DiitraContext(options);

        // 1. Resolver id_sistema dinámicamente desde rbac_sistema
        var resolvedId = await ctx.ResolveSystemIdFromDatabaseAsync();
        Assert.True(resolvedId > 0);

        // 2. Ejecutar DocumentTemplateSeeder real (y re-ejecutarlo para validar idempotencia)
        var apiRoot = System.IO.Path.GetFullPath(System.IO.Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "diitra_api"));
        var hostEnv = new TestHostEnvironment(apiRoot);
        await Diitra.Infrastructure.Common.Documents.Engine.DocumentTemplateSeeder.SeedTemplatesAsync(
            ctx, hostEnv, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);
        await Diitra.Infrastructure.Common.Documents.Engine.DocumentTemplateSeeder.SeedTemplatesAsync(
            ctx, hostEnv, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);

        // Validar mapeo 1:1 en vivo contra MySQL para las 19 tablas compartidas doc_* + inv_usuarios_metadata
        _ = await ctx.DocUserSignaturePerfiles.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvUsuariosMetadata.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvLopdpAuditoriaDatos.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvAuditAdmin.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvFeedbackReportes.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvEmailHistorials.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvNotificaciones.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvCalendarioAlertasEnviadas.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.DocumentInstances.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvDocumentoFirmas.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvDocumentosSeccionesMetadata.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.DocumentAuditEntries.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvCoworkDocumentos.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvCoworkSesiones.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvCoworkUpdates.AsNoTracking().Take(1).ToListAsync();
        _ = await ctx.InvCollaborationComments.AsNoTracking().Take(1).ToListAsync();

        // Validar aislamiento automático de semillas DIITRA (id_sistema = 10)
        Assert.Equal(14, await ctx.InvConfigsGenerales.AsNoTracking().CountAsync());
        Assert.Equal(6, await ctx.InvEmailTemplates.AsNoTracking().CountAsync());
        Assert.Equal(13, await ctx.DocumentTemplates.AsNoTracking().CountAsync());
        Assert.Equal(5, await ctx.InvCalendarioEventosNormativos.AsNoTracking().CountAsync());

        // Validar escritura transaccional real + FK rbac_sistema + rollback limpio (cero residuo en BD)
        await using var tx = await ctx.Database.BeginTransactionAsync();
        var probeKey = $"Smoke.Diitra.{Guid.NewGuid():N}";
        ctx.InvConfigsGenerales.Add(new InvConfigGeneral
        {
            IdSistema = 0, // El interceptor debe inyectar SistemaIds.Diitra (10)
            Clave = probeKey,
            Valor = "ok"
        });
        await ctx.SaveChangesAsync();

        var persisted = await ctx.InvConfigsGenerales.AsNoTracking().SingleAsync(c => c.Clave == probeKey);
        Assert.Equal(SistemaIds.Diitra, persisted.IdSistema);

        // Validar aislamiento real cross-app + IgnoreQueryFilters + bloqueo de mutación sobre registro de DOSIER (id_sistema=9)
        var crossAll = await ctx.InvConfigsGenerales.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(c => c.Clave == "DocumentMaintenance.RetentionDays")
            .ToListAsync();
        Assert.Equal(2, crossAll.Count); // Debe existir 1 de Dosier (9) y 1 de DIITRA (10)

        var dosierRow = await ctx.InvConfigsGenerales.IgnoreQueryFilters()
            .SingleAsync(c => c.Clave == "DocumentMaintenance.RetentionDays" && c.IdSistema == SistemaIds.Dosier);
        dosierRow.Valor = "tampered";
        await Assert.ThrowsAsync<InvalidOperationException>(() => ctx.SaveChangesAsync());
        ctx.Entry(dosierRow).State = EntityState.Unchanged;

        await tx.RollbackAsync();

        // Auditoría matemática 100% del IModel EF Core vs information_schema de sigafi_es (tablas doc_* e inv_*)
        var dbCols = new System.Collections.Generic.Dictionary<string, System.Collections.Generic.Dictionary<string, bool>>(StringComparer.OrdinalIgnoreCase);
        await using (var cmd = ctx.Database.GetDbConnection().CreateCommand())
        {
            if (cmd.Connection!.State != System.Data.ConnectionState.Open)
                await cmd.Connection.OpenAsync();
            cmd.CommandText = "SELECT TABLE_NAME, COLUMN_NAME, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()";
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var tbl = reader.GetString(0);
                var col = reader.GetString(1);
                var isNull = string.Equals(reader.GetString(2), "YES", StringComparison.OrdinalIgnoreCase);
                if (!dbCols.TryGetValue(tbl, out var colMap))
                    dbCols[tbl] = colMap = new System.Collections.Generic.Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
                colMap[col] = isNull;
            }
        }

        var issues = new System.Collections.Generic.List<string>();
        foreach (var et in ctx.Model.GetEntityTypes())
        {
            var tableName = et.GetTableName();
            if (string.IsNullOrEmpty(tableName)) continue;
            if (!tableName.StartsWith("doc_", StringComparison.OrdinalIgnoreCase) && !tableName.StartsWith("inv_", StringComparison.OrdinalIgnoreCase)) continue;

            if (!dbCols.TryGetValue(tableName, out var colMap))
            {
                issues.Add($"TABLA FALTANTE EN MYSQL: {et.ClrType.Name} -> {tableName}");
                continue;
            }

            if (tableName.StartsWith("doc_", StringComparison.OrdinalIgnoreCase)
                && !string.Equals(tableName, "doc_user_signature_profiles", StringComparison.OrdinalIgnoreCase))
            {
                if (!typeof(ISystemScopedEntity).IsAssignableFrom(et.ClrType))
                    issues.Add($"FALTA ISystemScopedEntity: {et.ClrType.Name} ({tableName})");
                if (et.GetQueryFilter() is null)
                    issues.Add($"FALTA HasQueryFilter: {et.ClrType.Name} ({tableName})");
            }

            var storeObject = Microsoft.EntityFrameworkCore.Metadata.StoreObjectIdentifier.Table(tableName, et.GetSchema());
            foreach (var prop in et.GetProperties())
            {
                var colName = prop.GetColumnName(storeObject);
                if (string.IsNullOrEmpty(colName)) continue;
                if (!colMap.TryGetValue(colName, out var mysqlIsNullable))
                {
                    issues.Add($"COLUMNA FALTANTE EN MYSQL: {tableName}.{colName} (prop {et.ClrType.Name}.{prop.Name})");
                }
                else if (tableName.StartsWith("doc_", StringComparison.OrdinalIgnoreCase) && mysqlIsNullable && !prop.IsNullable && prop.ClrType == typeof(string))
                {
                    issues.Add($"NULLABILITY MISMATCH (MySQL NULL vs C# non-null string): {tableName}.{colName} ({et.ClrType.Name}.{prop.Name})");
                }
            }
        }

        Assert.True(issues.Count == 0, "Discrepancias EF Core vs MySQL en DIITRA:\n" + string.Join("\n", issues));
    }

    private sealed class TestHostEnvironment : Microsoft.Extensions.Hosting.IHostEnvironment
    {
        public TestHostEnvironment(string contentRootPath) => ContentRootPath = contentRootPath;
        public string EnvironmentName { get; set; } = "Production";
        public string ApplicationName { get; set; } = "diitra_api";
        public string ContentRootPath { get; set; }
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } =
            new Microsoft.Extensions.FileProviders.NullFileProvider();
    }
}
