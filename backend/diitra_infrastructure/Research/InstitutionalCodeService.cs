using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_application.Research;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace diitra_infrastructure.Research
{
    public class InstitutionalCodeService : IInstitutionalCodeService
    {
        public const string KeyPattern = "Codificacion.Patron";
        public const string KeyResearchPrefix = "Codificacion.Eje.Investigacion";
        public const string KeyInnovationPrefix = "Codificacion.Eje.Innovacion";
        public const string KeyPeriodPrefix = "Codificacion.Periodo.";

        public const string DefaultPattern = "{EJE}-{DOC}-{PERIODO}-{SEQ:2}";
        public const string DefaultResearchPrefix = "INV";
        public const string DefaultInnovationPrefix = "INN";

        private static readonly IReadOnlyDictionary<string, string> DefaultDocumentPrefixes =
            new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                ["PROTOCOLO_INVESTIGACION"] = "PROY",
                ["PROTOCOLO_INNOVACION"] = "PROY",
                ["INFORME_AVANCE"] = "INF-AV",
                ["INFORME_FINAL"] = "INF-FIN",
                ["PLAN_APRENDIZAJE"] = "APE",
                ["OFICIO_APROBACION"] = "OF",
                ["DICTAMEN_ARBITRAJE"] = "DICT"
            };

        private static readonly TimeSpan RegexTimeout = TimeSpan.FromSeconds(2);
        private static readonly Regex SeqTokenRegex = new(@"\{SEQ(?::(\d+))?\}", RegexOptions.IgnoreCase | RegexOptions.Compiled, RegexTimeout);
        private static readonly Regex FourDigitYearRegex = new(@"\b(20\d{2})\b", RegexOptions.Compiled, RegexTimeout);

        private readonly DiitraContext _context;
        private readonly IAcademicPeriodService _academicPeriodService;

        public InstitutionalCodeService(DiitraContext context, IAcademicPeriodService academicPeriodService)
        {
            _context = context;
            _academicPeriodService = academicPeriodService;
        }

        /// <summary>
        /// Garantiza de forma idempotente la columna code_prefix en doc_document_templates
        /// y siembra las reglas base de codificación en doc_config_general.
        /// </summary>
        public static async Task EnsureSchemaAndDefaultsAsync(
            DiitraContext context,
            ILogger? logger = null,
            CancellationToken ct = default)
        {
            if (context.Database.IsRelational())
            {
                try
                {
                    var conn = context.Database.GetDbConnection();
                    var shouldClose = conn.State != System.Data.ConnectionState.Open;
                    if (shouldClose)
                        await conn.OpenAsync(ct);

                    try
                    {
                        await using var checkCmd = conn.CreateCommand();
                        checkCmd.CommandText = @"
                            SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
                            WHERE TABLE_SCHEMA = DATABASE()
                              AND TABLE_NAME = 'doc_document_templates'
                              AND COLUMN_NAME = 'code_prefix';";
                        var exists = Convert.ToInt32(await checkCmd.ExecuteScalarAsync(ct)) > 0;
                        if (!exists)
                        {
                            await context.Database.ExecuteSqlRawAsync(
                                "ALTER TABLE doc_document_templates ADD COLUMN code_prefix VARCHAR(20) NULL AFTER regulatory_code;",
                                ct);
                        }
                    }
                    finally
                    {
                        if (shouldClose && conn.State == System.Data.ConnectionState.Open)
                            await conn.CloseAsync();
                    }
                }
                catch (Exception ex)
                {
                    logger?.LogWarning(ex, "DIITRA Codificación: no se pudo verificar/agregar la columna code_prefix.");
                }
            }

            // Sembrar claves base en doc_config_general si no existen
            var defaults = new (string Clave, string Valor, string Descripcion)[]
            {
                (KeyPattern, DefaultPattern, "Patrón institucional de codificación de proyectos y documentos"),
                (KeyResearchPrefix, DefaultResearchPrefix, "Prefijo de eje para proyectos de Investigación"),
                (KeyInnovationPrefix, DefaultInnovationPrefix, "Prefijo de eje para proyectos de Innovación")
            };

            var existingKeys = await context.InvConfigsGenerales
                .Select(c => c.Clave)
                .ToListAsync(ct);
            var existingSet = new HashSet<string>(existingKeys, StringComparer.OrdinalIgnoreCase);

            bool changed = false;
            foreach (var (clave, valor, descripcion) in defaults)
            {
                if (!existingSet.Contains(clave))
                {
                    context.InvConfigsGenerales.Add(new InvConfigGeneral
                    {
                        Clave = clave,
                        Valor = valor,
                        Descripcion = descripcion
                    });
                    changed = true;
                }
            }

            // Sembrar code_prefix por defecto en plantillas que aún no lo tengan
            var templates = await context.DocumentTemplates.ToListAsync(ct);
            foreach (var tpl in templates)
            {
                if (string.IsNullOrWhiteSpace(tpl.CodePrefix) &&
                    DefaultDocumentPrefixes.TryGetValue(tpl.Code, out var defPrefix))
                {
                    tpl.UpdateCodePrefix(defPrefix, "SYSTEM_SEED");
                    changed = true;
                }
            }

            if (changed)
            {
                await context.SaveChangesAsync(ct);
                logger?.LogInformation("DIITRA Codificación: configuración inicial sincronizada.");
            }
        }

        public async Task<InstitutionalCodeConfigDto> GetConfigurationAsync(CancellationToken ct = default)
        {
            var configs = await _context.InvConfigsGenerales
                .AsNoTracking()
                .Where(c => c.Clave.StartsWith("Codificacion."))
                .ToListAsync(ct);

            string GetCfg(string key, string fallback) =>
                configs.FirstOrDefault(c => string.Equals(c.Clave, key, StringComparison.OrdinalIgnoreCase))?.Valor?.Trim()
                is { Length: > 0 } val
                    ? val
                    : fallback;

            var templateRows = await _context.DocumentTemplates
                .AsNoTracking()
                .Where(t => t.IsActive)
                .OrderBy(t => t.Category)
                .ThenBy(t => t.Name)
                .Select(t => new { t.Code, t.Name, t.CodePrefix })
                .ToListAsync(ct);

            var templates = templateRows.Select(t => new DocumentCodePrefixItemDto
            {
                TemplateCode = t.Code,
                TemplateName = t.Name,
                CodePrefix = !string.IsNullOrWhiteSpace(t.CodePrefix)
                    ? t.CodePrefix!
                    : (DefaultDocumentPrefixes.TryGetValue(t.Code, out var defPrefix) ? defPrefix : "DOC")
            }).ToList();

            var periodOverrides = configs
                .Where(c => c.Clave.StartsWith(KeyPeriodPrefix, StringComparison.OrdinalIgnoreCase))
                .ToDictionary(
                    c => c.Clave.Substring(KeyPeriodPrefix.Length).Trim(),
                    c => c.Valor.Trim(),
                    StringComparer.OrdinalIgnoreCase);

            var periodsRaw = await _academicPeriodService.GetVisiblePeriodsAsync(limit: 3, includeAll: false, ct: ct);
            var periods = periodsRaw.Select(p =>
            {
                var auto = DeriveShortPeriodCode(p.Detalle, p.FechaInicial, p.FechaFinal);
                periodOverrides.TryGetValue(p.IdPeriodo, out var custom);
                var effective = !string.IsNullOrWhiteSpace(custom) ? custom! : auto;
                return new PeriodCodeOverrideItemDto
                {
                    IdPeriodo = p.IdPeriodo,
                    Detalle = p.Detalle ?? p.IdPeriodo,
                    AutoCode = auto,
                    CustomCode = string.IsNullOrWhiteSpace(custom) ? null : custom,
                    EffectiveCode = effective,
                    Activo = p.Activo
                };
            }).ToList();

            return new InstitutionalCodeConfigDto
            {
                Pattern = GetCfg(KeyPattern, DefaultPattern),
                ResearchPrefix = GetCfg(KeyResearchPrefix, DefaultResearchPrefix),
                InnovationPrefix = GetCfg(KeyInnovationPrefix, DefaultInnovationPrefix),
                Documents = templates,
                Periods = periods
            };
        }

        public async Task<InstitutionalCodeConfigDto> SaveConfigurationAsync(
            UpdateInstitutionalCodeConfigRequest request,
            string updatedBy,
            CancellationToken ct = default)
        {
            await UpsertConfigAsync(
                KeyPattern,
                string.IsNullOrWhiteSpace(request.Pattern) ? DefaultPattern : request.Pattern.Trim(),
                "Patrón institucional de codificación de proyectos y documentos",
                ct);

            await UpsertConfigAsync(
                KeyResearchPrefix,
                NormalizeToken(request.ResearchPrefix, DefaultResearchPrefix),
                "Prefijo de eje para proyectos de Investigación",
                ct);

            await UpsertConfigAsync(
                KeyInnovationPrefix,
                NormalizeToken(request.InnovationPrefix, DefaultInnovationPrefix),
                "Prefijo de eje para proyectos de Innovación",
                ct);

            if (request.Documents != null && request.Documents.Count > 0)
            {
                var requestedCodes = request.Documents
                    .Where(d => !string.IsNullOrWhiteSpace(d.TemplateCode))
                    .Select(d => d.TemplateCode.Trim())
                    .ToList();

                var templates = await _context.DocumentTemplates
                    .Where(t => requestedCodes.Contains(t.Code))
                    .ToListAsync(ct);

                foreach (var item in request.Documents)
                {
                    var tpl = templates.FirstOrDefault(t => string.Equals(t.Code, item.TemplateCode?.Trim(), StringComparison.OrdinalIgnoreCase));
                    if (tpl != null)
                    {
                        var normalized = string.IsNullOrWhiteSpace(item.CodePrefix)
                            ? null
                            : Regex.Replace(item.CodePrefix.Trim().ToUpperInvariant(), @"[^A-Z0-9\-\.]", "", RegexOptions.None, RegexTimeout);
                        tpl.UpdateCodePrefix(normalized, updatedBy);
                    }
                }
            }

            if (request.Periods != null && request.Periods.Count > 0)
            {
                foreach (var p in request.Periods)
                {
                    if (string.IsNullOrWhiteSpace(p.IdPeriodo)) continue;
                    var key = $"{KeyPeriodPrefix}{p.IdPeriodo.Trim()}";
                    var existing = await _context.InvConfigsGenerales
                        .FirstOrDefaultAsync(c => c.Clave == key, ct);

                    var cleaned = string.IsNullOrWhiteSpace(p.CustomCode)
                        ? null
                        : Regex.Replace(p.CustomCode.Trim().ToUpperInvariant(), @"[^A-Z0-9\.\-]", "", RegexOptions.None, RegexTimeout);

                    if (string.IsNullOrWhiteSpace(cleaned))
                    {
                        if (existing != null)
                        {
                            _context.InvConfigsGenerales.Remove(existing);
                        }
                    }
                    else if (existing != null)
                    {
                        existing.Valor = cleaned;
                    }
                    else
                    {
                        _context.InvConfigsGenerales.Add(new InvConfigGeneral
                        {
                            Clave = key,
                            Valor = cleaned,
                            Descripcion = $"Código corto personalizado para período {p.IdPeriodo.Trim()}"
                        });
                    }
                }
            }

            await _context.SaveChangesAsync(ct);
            return await GetConfigurationAsync(ct);
        }

        public async Task<string> GenerateNextProjectCodeAsync(
            string? modalidad,
            string? templateCode,
            string? idPeriodo,
            string? periodoDetalle,
            CancellationToken ct = default)
        {
            var configs = await _context.InvConfigsGenerales
                .AsNoTracking()
                .Where(c => c.Clave.StartsWith("Codificacion."))
                .ToListAsync(ct);

            string GetCfg(string key, string fallback) =>
                configs.FirstOrDefault(c => string.Equals(c.Clave, key, StringComparison.OrdinalIgnoreCase))?.Valor?.Trim()
                is { Length: > 0 } val
                    ? val
                    : fallback;

            var pattern = GetCfg(KeyPattern, DefaultPattern);
            bool isInnovation = string.Equals(modalidad?.Trim(), "INNOVACION", StringComparison.OrdinalIgnoreCase);
            var ejePrefix = isInnovation
                ? GetCfg(KeyInnovationPrefix, DefaultInnovationPrefix)
                : GetCfg(KeyResearchPrefix, DefaultResearchPrefix);

            var resolvedTemplateCode = !string.IsNullOrWhiteSpace(templateCode)
                ? templateCode.Trim()
                : (isInnovation ? "PROTOCOLO_INNOVACION" : "PROTOCOLO_INVESTIGACION");

            var dbDocPrefix = await _context.DocumentTemplates
                .AsNoTracking()
                .Where(t => t.Code == resolvedTemplateCode)
                .Select(t => t.CodePrefix)
                .FirstOrDefaultAsync(ct);

            var docPrefix = !string.IsNullOrWhiteSpace(dbDocPrefix)
                ? dbDocPrefix!.Trim().ToUpperInvariant()
                : (DefaultDocumentPrefixes.TryGetValue(resolvedTemplateCode, out var defDoc) ? defDoc : "PROY");

            string? periodCode = null;
            if (!string.IsNullOrWhiteSpace(idPeriodo))
            {
                var overrideKey = $"{KeyPeriodPrefix}{idPeriodo.Trim()}";
                periodCode = configs
                    .FirstOrDefault(c => string.Equals(c.Clave, overrideKey, StringComparison.OrdinalIgnoreCase))
                    ?.Valor?.Trim();
            }

            if (string.IsNullOrWhiteSpace(periodCode))
            {
                periodCode = DeriveShortPeriodCode(periodoDetalle, null, null);
            }

            var templateWithoutSeq = pattern
                .Replace("{EJE}", ejePrefix, StringComparison.OrdinalIgnoreCase)
                .Replace("{DOC}", docPrefix, StringComparison.OrdinalIgnoreCase)
                .Replace("{PERIODO}", periodCode, StringComparison.OrdinalIgnoreCase);

            var seqMatch = SeqTokenRegex.Match(templateWithoutSeq);
            int padDigits = 2;
            if (seqMatch.Success && seqMatch.Groups[1].Success && int.TryParse(seqMatch.Groups[1].Value, out var parsedDigits))
            {
                padDigits = Math.Clamp(parsedDigits, 1, 6);
            }

            var prefixBeforeSeq = seqMatch.Success
                ? templateWithoutSeq.Substring(0, seqMatch.Index)
                : $"{templateWithoutSeq}-";
            var suffixAfterSeq = seqMatch.Success
                ? templateWithoutSeq.Substring(seqMatch.Index + seqMatch.Length)
                : string.Empty;

            var existingCodes = await _context.InvProyectos
                .AsNoTracking()
                .Where(p => p.CodigoInstitucional != null && p.CodigoInstitucional.StartsWith(prefixBeforeSeq))
                .Select(p => p.CodigoInstitucional!)
                .ToListAsync(ct);

            int maxSeq = 0;
            foreach (var code in existingCodes)
            {
                if (!code.StartsWith(prefixBeforeSeq, StringComparison.OrdinalIgnoreCase)) continue;
                var remainder = code.Substring(prefixBeforeSeq.Length);
                if (!string.IsNullOrEmpty(suffixAfterSeq) && remainder.EndsWith(suffixAfterSeq, StringComparison.OrdinalIgnoreCase))
                {
                    remainder = remainder.Substring(0, remainder.Length - suffixAfterSeq.Length);
                }
                if (int.TryParse(remainder, out var seqNum) && seqNum > maxSeq)
                {
                    maxSeq = seqNum;
                }
            }

            int nextSeq = maxSeq + 1;
            string formattedSeq = nextSeq.ToString().PadLeft(padDigits, '0');
            return $"{prefixBeforeSeq}{formattedSeq}{suffixAfterSeq}";
        }

        /// <summary>
        /// Deriva el código corto del periodo académico a partir de su descripción o fechas:
        /// - "OCTUBRE 2026 - MARZO 2027" -> "26.27"
        /// - "ABRIL 2026 - SEPTIEMBRE 2026" -> "26"
        /// </summary>
        public static string DeriveShortPeriodCode(string? detalle, DateOnly? fechaInicio, DateOnly? fechaFin)
        {
            var years = new List<int>();

            if (!string.IsNullOrWhiteSpace(detalle))
            {
                foreach (Match m in FourDigitYearRegex.Matches(detalle))
                {
                    if (int.TryParse(m.Groups[1].Value, out var yr) && !years.Contains(yr))
                    {
                        years.Add(yr);
                    }
                }
            }

            if (years.Count == 0)
            {
                if (fechaInicio.HasValue) years.Add(fechaInicio.Value.Year);
                if (fechaFin.HasValue && !years.Contains(fechaFin.Value.Year)) years.Add(fechaFin.Value.Year);
            }

            if (years.Count == 0)
            {
                var currentYear = DateTime.Now.Year % 100;
                return currentYear.ToString("00");
            }

            years.Sort();
            if (years.Count >= 2)
            {
                return $"{years.First() % 100:00}.{years.Last() % 100:00}";
            }

            return $"{years[0] % 100:00}";
        }

        private async Task UpsertConfigAsync(string clave, string valor, string descripcion, CancellationToken ct)
        {
            var existing = await _context.InvConfigsGenerales
                .FirstOrDefaultAsync(c => c.Clave == clave, ct);

            if (existing != null)
            {
                existing.Valor = valor;
            }
            else
            {
                _context.InvConfigsGenerales.Add(new InvConfigGeneral
                {
                    Clave = clave,
                    Valor = valor,
                    Descripcion = descripcion
                });
            }
        }

        private static string NormalizeToken(string? input, string fallback)
        {
            if (string.IsNullOrWhiteSpace(input)) return fallback;
            var cleaned = Regex.Replace(input.Trim().ToUpperInvariant(), @"[^A-Z0-9\-\.]", "", RegexOptions.None, RegexTimeout);
            return string.IsNullOrWhiteSpace(cleaned) ? fallback : cleaned;
        }
    }
}
