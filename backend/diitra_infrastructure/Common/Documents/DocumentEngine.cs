using Diitra.Application.Common.Documents;
using Diitra.Application.Common;
using System.Text.Json;
using Diitra.Domain.Common.Documents;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System.Text.RegularExpressions;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Collections.Concurrent;
using Diitra.Infrastructure.Common.Documents.Engine;
// TemplateImages.cs eliminado — imágenes cargadas desde Resources/Images/ vía ImageResourceLoader
using Diitra.Infrastructure.Common.Documents.Templates.Investigacion;
using iText.IO.Image;
using Microsoft.Extensions.Configuration;
using Diitra.Application.Research.Dtos;
using Microsoft.EntityFrameworkCore;
using diitra_infrastructure.data.models;

namespace Diitra.Infrastructure.Common.Documents
{
    /// <summary>
    /// Implementación de DIITRA Builder.
    /// Orquestador encargado de transformar datos colaborativos en documentos legales.
    /// 
    /// Implementa IDocumentEngine y coordina todos los sub-componentes del motor:
    ///   1. HandlebarsTemplateEngine → Inyecta datos en el HTML de la plantilla
    ///   2. LegalComplianceInjector → Añade encabezado institucional, pie LOPDP, código QR
    ///   3. ITextHtmlPdfRenderer    → Convierte el HTML enriquecido a PDF de alta calidad
    ///   4. PdfMergerService        → Ensambla el PDF con los anexos (paquetes CACES)
    ///   5. IDocumentAuditRepository → Registra cada emisión en el log de auditoría
    /// 
    /// VISIÓN DE EVOLUCIÓN NO-CODE (FUTURE ROADMAP):
    /// Para extender este motor de tematización dinámico sin código en el futuro:
    ///   1. Inyección de Web Fonts: Soportar el mapeo y descarga temporal de fuentes de Google Fonts
    ///      desde la propiedad 'theme.typography.fontUrl' o 'fontFamily' para incrustarlas en iText.
    ///   2. Configuración de Logos: Parametrizar la ruta, alineación y escalado de los logotipos de
    ///      cabecera de portada y páginas (ej. 'theme.brand.logoScale') desde el JSON del tema.
    ///   3. UI Dinámica en Frontend (JSON Schema): Renderizar dinámicamente campos de estilo en la barra
    ///      lateral a partir de una especificación schema, facilitando añadir nuevos tokens sin cambiar React.
    ///   4. Consistencia Multiformato (DOCX): Aplicar los mismos tokens de color y márgenes al exportar 
    ///      los documentos colaborativos de CoWork a formatos Word.
    /// 
    /// Uso desde cualquier módulo del sistema:
    ///   var result = await _documentEngine.GenerateAsync(new DocumentRequest {
    ///       TemplateCode = "ACTA_APROBACION",
    ///       Data = proyectoDto,
    ///       RequestedBy = currentUser.Email
    ///   });
    ///   return File(result.PdfBytes, "application/pdf", result.FileName);
    /// 
    /// NOTA DE RESILIENCIA: Este motor es agnóstico. No depende de 'Proyectos' ni 'Informes'.
    /// Recibe datos genéricos y los inyecta en plantillas, permitiendo que DIITRA escale
    /// a cualquier tipo de documento institucional sin cambiar el código del núcleo.
    /// </summary>
    public class DocumentEngine : IDocumentEngine
    {
        private readonly IDocumentTemplateRepository _templateRepository;
        private readonly IDocumentAuditRepository _auditRepository;
        private readonly ILogger<DocumentEngine> _logger;
        private readonly IConfiguration _configuration;
        private readonly TemplateFileLoader _templateFileLoader;
        private readonly ImageResourceLoader _imageLoader;
        private readonly DiitraContext _db;
        private readonly diitra_application.Common.IAppUrlService _appUrlService;

        // Stateless engines: safe to share across requests
        private static readonly HandlebarsTemplateEngine _handlebarsEngine = new();
        private static readonly LegalComplianceInjector _complianceInjector = new();

        // Stateful iText engines: must be per-request to avoid PDF indirect object corruption
        // when concurrent requests share the same PdfDocument/PdfWriter instances.
        private readonly ITextHtmlPdfRenderer _pdfRenderer = new();
        private readonly PdfMergerService _mergerService = new();

        public DocumentEngine(
            IDocumentTemplateRepository templateRepository,
            IDocumentAuditRepository auditRepository,
            ILogger<DocumentEngine> logger,
            IConfiguration configuration,
            IHostEnvironment environment,
            DiitraContext db,
            diitra_application.Common.IAppUrlService appUrlService)
        {
            _templateRepository = templateRepository;
            _auditRepository = auditRepository;
            _logger = logger;
            _configuration = configuration;
            _templateFileLoader = new TemplateFileLoader(environment);
            _imageLoader = new ImageResourceLoader(environment);
            _db = db;
            _appUrlService = appUrlService;
        }

        public async Task<DocumentResult> GenerateAsync(
            DocumentRequest request,
            CancellationToken cancellationToken = default)
        {
            try 
            {
                _logger.LogInformation(
                    "DIITRA DocumentEngine: Generando [{TemplateCode}] por [{User}] BlindMode={Blind}, DraftMode={Draft}",
                    request.TemplateCode, request.RequestedBy ?? "system", request.IsBlindMode, request.IsDraftMode);

                object renderData = request.Data ?? new { };

                // 0. Auto-completar campos colaborativos desde CoWork en BD (resiliencia ante ceguera de campos en Frontend)
                string? documentInstanceUuid = null;
                if (renderData != null)
                {
                    try
                    {
                        var rawText = renderData is System.Text.Json.JsonElement je 
                            ? je.GetRawText() 
                            : System.Text.Json.JsonSerializer.Serialize(renderData);

                        using var doc = System.Text.Json.JsonDocument.Parse(rawText);
                        if (doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object)
                        {
                            if (doc.RootElement.TryGetProperty("Uuid", out var uuidProp) ||
                                doc.RootElement.TryGetProperty("uuid", out uuidProp) ||
                                doc.RootElement.TryGetProperty("EntityUuid", out uuidProp) ||
                                doc.RootElement.TryGetProperty("entityUuid", out uuidProp) ||
                                doc.RootElement.TryGetProperty("id", out uuidProp) ||
                                doc.RootElement.TryGetProperty("Id", out uuidProp) ||
                                doc.RootElement.TryGetProperty("projectUuid", out uuidProp) ||
                                doc.RootElement.TryGetProperty("project_uuid", out uuidProp) ||
                                doc.RootElement.TryGetProperty("proyectoId", out uuidProp) ||
                                doc.RootElement.TryGetProperty("proyecto_id", out uuidProp))
                            {
                                documentInstanceUuid = uuidProp.GetString();
                            }
                        }
                    }
                    catch { }
                }

                if (string.IsNullOrEmpty(documentInstanceUuid))
                {
                    documentInstanceUuid = request.EntityUuid ?? request.ProjectUuid;
                }

                var targetUuids = new List<string>();
                if (!string.IsNullOrEmpty(documentInstanceUuid)) targetUuids.Add(documentInstanceUuid);
                if (!string.IsNullOrEmpty(request.EntityUuid)) targetUuids.Add(request.EntityUuid);
                if (!string.IsNullOrEmpty(request.ProjectUuid)) targetUuids.Add(request.ProjectUuid);

                if (renderData != null)
                {
                    try
                    {
                        var rawCheckText = renderData is System.Text.Json.JsonElement je 
                            ? je.GetRawText() 
                            : System.Text.Json.JsonSerializer.Serialize(renderData);

                        using var checkDoc = System.Text.Json.JsonDocument.Parse(rawCheckText);
                        if (checkDoc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object)
                        {
                            foreach (var pName in new[] { "Uuid", "uuid", "EntityUuid", "entityUuid", "ProjectUuid", "projectUuid", "proyectoId", "id", "Id" })
                            {
                                if (checkDoc.RootElement.TryGetProperty(pName, out var pVal) && pVal.ValueKind == System.Text.Json.JsonValueKind.String)
                                {
                                    var strVal = pVal.GetString()?.Trim();
                                    if (!string.IsNullOrEmpty(strVal) && !targetUuids.Contains(strVal))
                                    {
                                        targetUuids.Add(strVal);
                                    }
                                }
                            }
                        }
                    }
                    catch { }
                }

                targetUuids = targetUuids.Distinct().ToList();

                if (targetUuids.Count > 0)
                {
                    try
                    {
                        var coworkDocs = await _db.InvCoworkDocumentos
                            .AsNoTracking()
                            .Where(d => targetUuids.Contains(d.EntidadUuid) || targetUuids.Contains(d.Uuid))
                            .ToListAsync(cancellationToken);

                        var rawText = renderData is System.Text.Json.JsonElement je 
                            ? je.GetRawText() 
                            : System.Text.Json.JsonSerializer.Serialize(renderData);
                        
                        var dataDict = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object?>>(rawText) 
                            ?? new Dictionary<string, object?>();

                        bool IsHtmlEmpty(object? val)
                        {
                            if (val == null) return true;
                            var str = val.ToString()?.Trim();
                            if (string.IsNullOrWhiteSpace(str)) return true;
                            var clean = Regex.Replace(str, @"<[^>]*>", "", RegexOptions.None, TimeSpan.FromSeconds(2)).Trim();
                            return string.IsNullOrWhiteSpace(clean);
                        }

                        foreach (var doc in coworkDocs)
                        {
                            if (!string.IsNullOrEmpty(doc.CampoNombre) && !IsHtmlEmpty(doc.ContentHtml))
                            {
                                var htmlVal = doc.ContentHtml;
                                var key = doc.CampoNombre;
                                var pascalKey = key.Length > 0 && char.IsLower(key[0])
                                    ? char.ToUpper(key[0]) + key.Substring(1)
                                    : key;
                                var snakeKey = Regex.Replace(key, @"([A-Z])", "_$1", RegexOptions.None, TimeSpan.FromSeconds(2)).ToLower().TrimStart('_');

                                bool hasClientVal = !IsHtmlEmpty(dataDict.GetValueOrDefault(key)) ||
                                                     !IsHtmlEmpty(dataDict.GetValueOrDefault(pascalKey)) ||
                                                     !IsHtmlEmpty(dataDict.GetValueOrDefault(snakeKey));

                                var valToUse = hasClientVal
                                    ? (dataDict.GetValueOrDefault(key) ?? dataDict.GetValueOrDefault(pascalKey) ?? dataDict.GetValueOrDefault(snakeKey))
                                    : htmlVal;

                                dataDict[key] = valToUse;
                                dataDict[key.ToLower()] = valToUse;
                                dataDict[key.ToUpper()] = valToUse;
                                dataDict[pascalKey] = valToUse;
                                dataDict[snakeKey] = valToUse;

                                if (key.Equals("ObjetivosDesarrolloSostenible", StringComparison.OrdinalIgnoreCase) || key.Equals("ods", StringComparison.OrdinalIgnoreCase))
                                {
                                    dataDict["ods"] = valToUse;
                                    dataDict["ODS"] = valToUse;
                                    dataDict["objetivos_desarrollo_sostenible"] = valToUse;
                                    dataDict["ObjetivosDesarrolloSostenible"] = valToUse;
                                }

                                if (key.StartsWith("field_", StringComparison.OrdinalIgnoreCase))
                                {
                                    var upperField = "FIELD_" + key.Substring(6);
                                    dataDict[upperField] = valToUse;
                                    var lowerField = "field_" + key.Substring(6);
                                    dataDict[lowerField] = valToUse;
                                }
                            }
                        }

                        // Además, propagar llaves alternativas para cualquier propiedad enviada por el cliente que no esté en CoWork DB
                        var existingKeys = dataDict.Keys.ToList();
                        foreach (var k in existingKeys)
                        {
                            var val = dataDict[k];
                            if (!IsHtmlEmpty(val))
                            {
                                var pascalKey = k.Length > 0 && char.IsLower(k[0]) ? char.ToUpper(k[0]) + k.Substring(1) : k;
                                var snakeKey = Regex.Replace(k, @"([A-Z])", "_$1", RegexOptions.None, TimeSpan.FromSeconds(2)).ToLower().TrimStart('_');
                                if (!dataDict.ContainsKey(pascalKey)) dataDict[pascalKey] = val;
                                if (!dataDict.ContainsKey(snakeKey)) dataDict[snakeKey] = val;
                            }
                        }

                        renderData = dataDict;

                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "DIITRA DocumentEngine: Error al intentar fusionar contenidos colaborativos de CoWork para {Uuid}", documentInstanceUuid);
                    }
                }

                // 1. Obtener y Sincronizar Plantilla
                var templateDb = await _templateRepository.FindByCodeAsync(request.TemplateCode, cancellationToken);
                DocumentTemplate template;
                if (templateDb == null || !templateDb.IsActive)
                {
                    var seed = DocumentTemplateRegistry.GetByCode(request.TemplateCode);
                    if (seed != null)
                    {
                        _logger.LogWarning("DIITRA DocumentEngine: Plantilla '{Code}' no encontrada. Restaurando...", request.TemplateCode);
                        await _templateRepository.SaveAsync(seed, cancellationToken);
                        template = seed;
                    }
                    else throw new KeyNotFoundException($"Plantilla '{request.TemplateCode}' no disponible.");
                }
                else
                {
                    template = templateDb;
                }


                // 2. Validaciones
                if (request.IsBlindMode && !template.SupportsBlindMode)
                    throw new InvalidOperationException($"La plantilla '{template.Name}' no soporta Doble Ciego.");

                var traceabilityCode = GenerateTraceabilityCode(template.Category);

                // 3. HTML y CSS: Arquitectura de Resolución de Plantillas
                //    - Si se envía HTML/CSS personalizado en caliente (request.CustomHtmlContent), tiene máxima prioridad (modo diseñador/preview).
                //    - Si la plantilla fue editada y guardada en BD por un administrador (template.HtmlContent personalizado), se respeta con máxima prioridad para reflejar fielmente los cambios.
                //    - Si no ha sido editada en BD, se lee el archivo físico oficial de Git (desarrollador).
                //    - Fallback final a template.HtmlContent original.
                var fileHtml = await _templateFileLoader.LoadAsync(template.Code);
                var fileCss  = await _templateFileLoader.LoadCssAsync(template.Code);

                bool isDbCustomized = !string.IsNullOrWhiteSpace(template.HtmlContent)
                    && !template.HtmlContent.StartsWith("<!-- Cargado desde")
                    && template.UpdatedBy != "PHYSICAL_FILE_SYNC"
                    && template.UpdatedBy != "system"
                    && template.UpdatedBy != "seeder"
                    && template.UpdatedBy != "SEED"
                    && (!string.IsNullOrWhiteSpace(template.UpdatedBy) || template.Version >= 400);

                var htmlToRender = !string.IsNullOrWhiteSpace(request.CustomHtmlContent)
                    ? request.CustomHtmlContent
                    : (isDbCustomized
                        ? template.HtmlContent
                        : (!string.IsNullOrWhiteSpace(fileHtml) ? fileHtml : template.HtmlContent));

                var cssToUse = !string.IsNullOrWhiteSpace(request.CustomCss)
                    ? request.CustomCss
                    : (!string.IsNullOrWhiteSpace(template.CustomCss)
                        ? template.CustomCss
                        : (!string.IsNullOrWhiteSpace(fileCss) ? fileCss : null));


                // 4. Cargar imágenes desde disco e inyectar como variables extra en Handlebars
                //    Cada plantilla puede referenciar {{portada_base64}}, {{logo_base64}}, etc.
                var extraImageVars = new Dictionary<string, object?>();

                // Tema base estructurado (Schema-Driven): primero intentamos leer el tema global de la BD,
                // si no existe, usamos el fallback institucional de Traversari.
                var baseThemeDict = new Dictionary<string, object>();
                
                try
                {
                    var globalThemeEntry = await _db.InvConfigsGenerales
                        .AsNoTracking()
                        .FirstOrDefaultAsync(c => c.Clave == "Theme.GlobalConfigJson", cancellationToken);
                        
                    if (globalThemeEntry != null && !string.IsNullOrEmpty(globalThemeEntry.Valor))
                    {
                        var parsedGlobal = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(globalThemeEntry.Valor);
                        if (parsedGlobal != null)
                        {
                            baseThemeDict = parsedGlobal;
                        }
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "DIITRA DocumentEngine: Error al cargar el tema global desde inv_config_general. Usando fallback.");
                }

                // Fallback institucional en caso de que la BD esté vacía o tenga esquemas dañados
                if (baseThemeDict.Count == 0)
                {
                    baseThemeDict = new Dictionary<string, object>
                    {
                        { "colors", new Dictionary<string, string>
                            {
                                { "primary", "#222c57" },
                                { "secondary", "#c4a857" },
                                { "text", "#222c57" },
                                { "tableHeaderBg", "#222c57" },
                                { "tableHeaderColor", "#ffffff" }
                            }
                        },
                        { "typography", new Dictionary<string, string>
                            {
                                { "fontFamily", "'Calibri', 'Open Sans', Arial, sans-serif" },
                                { "baseSize", "10pt" },
                                { "lineHeight", "1.4" }
                            }
                        },
                        { "layout", new Dictionary<string, string>
                            {
                                { "marginTop", "3cm" },
                                { "marginBottom", "2cm" },
                                { "marginLeft", "2cm" },
                                { "marginRight", "2cm" }
                            }
                        },
                        { "brand", new Dictionary<string, object>() }
                    };
                }

                // Aplicar Overrides por Plantilla (si existen en BD)
                MergeThemeOverrides(baseThemeDict, template.ThemeConfigJson, template.Code);

                // Aplicar Overrides en Caliente (si se envían en el request de previsualización)
                if (!string.IsNullOrWhiteSpace(request.CustomThemeConfigJson))
                {
                    MergeThemeOverrides(baseThemeDict, request.CustomThemeConfigJson, template.Code);
                }

                extraImageVars["theme"] = baseThemeDict;
                extraImageVars["traceability_code"] = traceabilityCode;
                extraImageVars["codigo_verificacion"] = traceabilityCode;
                extraImageVars["TraceabilityCode"] = traceabilityCode;

                if (request.ExtraVariables != null)
                {
                    foreach (var kv in request.ExtraVariables)
                    {
                        extraImageVars[kv.Key] = kv.Value;
                    }
                }

                // CARGA DE PORTADA DESACOPLADA (Schema-driven desde Tema Global o Plantilla con Fallback Histórico)
                string? coverBase64 = null;
                string coverMime = "image/jpeg";
                bool isCoverConfigured = false;

                if (baseThemeDict.TryGetValue("brand", out var brandObj) && brandObj != null)
                {
                    try
                    {
                        string? rawVal = null;
                        if (brandObj is JsonElement brandEl && brandEl.ValueKind == JsonValueKind.Object)
                        {
                            if (brandEl.TryGetProperty("coverImage", out var cEl) || brandEl.TryGetProperty("cover_image", out cEl))
                            {
                                isCoverConfigured = true;
                                if (cEl.ValueKind == JsonValueKind.String) rawVal = cEl.GetString();
                            }
                        }
                        else if (brandObj is Dictionary<string, object> brandDict)
                        {
                            if (brandDict.TryGetValue("coverImage", out var cVal) || brandDict.TryGetValue("cover_image", out cVal))
                            {
                                isCoverConfigured = true;
                                rawVal = cVal?.ToString();
                            }
                        }

                        if (!string.IsNullOrEmpty(rawVal))
                        {
                            if (rawVal.StartsWith("repo:", StringComparison.OrdinalIgnoreCase))
                            {
                                var repoFileName = Path.GetFileName(rawVal.Substring(5).Trim());
                                if (!string.IsNullOrEmpty(repoFileName))
                                {
                                    var rawCover = await _imageLoader.LoadRawAsync(repoFileName);
                                    if (rawCover != null)
                                    {
                                        coverBase64 = Convert.ToBase64String(rawCover.Value.Bytes);
                                        coverMime = rawCover.Value.ContentType;
                                    }
                                }
                            }
                            else
                            {
                                if (rawVal.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
                                {
                                    var semiIdx = rawVal.IndexOf(';');
                                    if (semiIdx > 5)
                                    {
                                        coverMime = rawVal.Substring(5, semiIdx - 5);
                                    }
                                }
                                coverBase64 = rawVal.Contains(",") ? rawVal.Split(',')[1] : rawVal;
                            }
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Error decodificando coverImage del tema para la plantilla [{Code}].", template.Code);
                    }
                }

                // Cargar fallback de disco SOLO SI la portada no ha sido configurada explícitamente en el tema
                if (string.IsNullOrEmpty(coverBase64) && !isCoverConfigured)
                {
                    var codeUpper = template.Code.ToUpperInvariant();
                    string? mappedDefaultCover = codeUpper switch
                    {
                        "PROTOCOLO_INVESTIGACION" => "portada_innovacion.png",
                        "PROTOCOLO_INNOVACION" => "portada_proyecto.jpg",
                        _ => null
                    };

                    var possibleCoverNames = new[]
                    {
                        $"portada_{template.Code.ToLower()}",
                        mappedDefaultCover,
                        $"portada_{template.Category.ToString().ToLower()}"
                    }.Where(n => !string.IsNullOrEmpty(n)).Cast<string>();

                    foreach (var coverName in possibleCoverNames)
                    {
                        var rawCover = await _imageLoader.LoadRawAsync(coverName);
                        if (rawCover != null)
                        {
                            coverBase64 = Convert.ToBase64String(rawCover.Value.Bytes);
                            coverMime = rawCover.Value.ContentType;
                            break;
                        }
                    }
                }

                // Cargar fondo de hojas (stationary) antes de renderizar HTML/CSS para soportar referencias repo:
                // sin exponer URLs "repo:..." inválidas en el CSS renderizado por iText pdfHTML.
                ImageData? stationaryImage = null;
                bool isBackgroundConfigured = false;

                if (baseThemeDict.TryGetValue("brand", out var bgBrandObj) && bgBrandObj != null)
                {
                    try
                    {
                        string? rawBgVal = null;
                        if (bgBrandObj is JsonElement brandEl && brandEl.ValueKind == JsonValueKind.Object)
                        {
                            if (brandEl.TryGetProperty("backgroundImage", out var bgEl) || brandEl.TryGetProperty("background_image", out bgEl))
                            {
                                isBackgroundConfigured = true;
                                if (bgEl.ValueKind == JsonValueKind.String) rawBgVal = bgEl.GetString();
                            }

                            if (!string.IsNullOrEmpty(rawBgVal) && rawBgVal.StartsWith("repo:", StringComparison.OrdinalIgnoreCase))
                            {
                                var mutableBrand = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(brandEl.GetRawText()) ?? new Dictionary<string, object>();
                                if (mutableBrand.ContainsKey("backgroundImage")) mutableBrand["backgroundImage"] = string.Empty;
                                if (mutableBrand.ContainsKey("background_image")) mutableBrand["background_image"] = string.Empty;
                                baseThemeDict["brand"] = mutableBrand;
                            }
                        }
                        else if (bgBrandObj is Dictionary<string, object> brandDict)
                        {
                            if (brandDict.TryGetValue("backgroundImage", out var bgVal) || brandDict.TryGetValue("background_image", out bgVal))
                            {
                                isBackgroundConfigured = true;
                                rawBgVal = bgVal?.ToString();
                            }

                            // Evitar que "repo:..." pase como url('repo:...') en el CSS (.doc-watermark);
                            // DocumentEventHandler ya dibuja stationaryImage nativamente en cada hoja del PDF.
                            if (!string.IsNullOrEmpty(rawBgVal) && rawBgVal.StartsWith("repo:", StringComparison.OrdinalIgnoreCase))
                            {
                                if (brandDict.ContainsKey("backgroundImage")) brandDict["backgroundImage"] = string.Empty;
                                if (brandDict.ContainsKey("background_image")) brandDict["background_image"] = string.Empty;
                            }
                        }

                        if (!string.IsNullOrEmpty(rawBgVal))
                        {
                            if (rawBgVal.StartsWith("repo:", StringComparison.OrdinalIgnoreCase))
                            {
                                var repoFileName = Path.GetFileName(rawBgVal.Substring(5).Trim());
                                if (!string.IsNullOrEmpty(repoFileName))
                                {
                                    stationaryImage = await _imageLoader.LoadAsImageDataAsync(repoFileName);
                                }
                            }
                            else
                            {
                                var base64Data = rawBgVal.Contains(",") ? rawBgVal.Split(',')[1] : rawBgVal;
                                var bytes = Convert.FromBase64String(base64Data);
                                stationaryImage = ImageDataFactory.Create(bytes);
                            }
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Error decodificando backgroundImage del tema para la plantilla [{Code}].", template.Code);
                    }
                }

                // Cargar fallback de disco SOLO SI la propiedad no ha sido configurada explícitamente en el esquema del tema
                if (stationaryImage == null && !isBackgroundConfigured)
                {
                    var possibleBackgroundNames = new[]
                    {
                        $"fondo_{template.Code.ToLower()}",
                        $"fondo_hojas_{template.Code.ToLower()}",
                        $"fondo_hojas_{template.Category.ToString().ToLower()}",
                        "fondo_hojas_investigacion.jpg"
                    }.Where(n => !string.IsNullOrEmpty(n)).Cast<string>();

                    foreach (var bgName in possibleBackgroundNames)
                    {
                        var img = await _imageLoader.LoadAsImageDataAsync(bgName);
                        if (img != null)
                        {
                            stationaryImage = img;
                            break;
                        }
                    }
                }

                // Cargar fondo de hojas horizontal (landscape) independiente para hojas apaisadas
                ImageData? stationaryLandscapeImage = null;
                bool isLandscapeBackgroundConfigured = false;
                bool isLandscapeBackgroundExplicitlyCleared = false;

                if (baseThemeDict.TryGetValue("brand", out var bgLandscapeBrandObj) && bgLandscapeBrandObj != null)
                {
                    try
                    {
                        string? rawLandscapeBgVal = null;
                        if (bgLandscapeBrandObj is JsonElement brandEl && brandEl.ValueKind == JsonValueKind.Object)
                        {
                            if (brandEl.TryGetProperty("backgroundImageLandscape", out var bgEl) || brandEl.TryGetProperty("background_image_landscape", out bgEl))
                            {
                                isLandscapeBackgroundConfigured = true;
                                if (bgEl.ValueKind == JsonValueKind.String) rawLandscapeBgVal = bgEl.GetString();
                            }

                            if (!string.IsNullOrEmpty(rawLandscapeBgVal) && rawLandscapeBgVal.StartsWith("repo:", StringComparison.OrdinalIgnoreCase))
                            {
                                var mutableBrand = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(brandEl.GetRawText()) ?? new Dictionary<string, object>();
                                if (mutableBrand.ContainsKey("backgroundImageLandscape")) mutableBrand["backgroundImageLandscape"] = string.Empty;
                                if (mutableBrand.ContainsKey("background_image_landscape")) mutableBrand["background_image_landscape"] = string.Empty;
                                baseThemeDict["brand"] = mutableBrand;
                            }
                        }
                        else if (bgLandscapeBrandObj is Dictionary<string, object> brandDict)
                        {
                            if (brandDict.TryGetValue("backgroundImageLandscape", out var bgVal) || brandDict.TryGetValue("background_image_landscape", out bgVal))
                            {
                                isLandscapeBackgroundConfigured = true;
                                rawLandscapeBgVal = bgVal?.ToString();
                            }

                            if (!string.IsNullOrEmpty(rawLandscapeBgVal) && rawLandscapeBgVal.StartsWith("repo:", StringComparison.OrdinalIgnoreCase))
                            {
                                if (brandDict.ContainsKey("backgroundImageLandscape")) brandDict["backgroundImageLandscape"] = string.Empty;
                                if (brandDict.ContainsKey("background_image_landscape")) brandDict["background_image_landscape"] = string.Empty;
                            }
                        }

                        if (isLandscapeBackgroundConfigured && string.IsNullOrWhiteSpace(rawLandscapeBgVal))
                        {
                            isLandscapeBackgroundExplicitlyCleared = true;
                        }
                        else if (!string.IsNullOrEmpty(rawLandscapeBgVal))
                        {
                            if (rawLandscapeBgVal.StartsWith("repo:", StringComparison.OrdinalIgnoreCase))
                            {
                                var repoFileName = Path.GetFileName(rawLandscapeBgVal.Substring(5).Trim());
                                if (!string.IsNullOrEmpty(repoFileName))
                                {
                                    stationaryLandscapeImage = await _imageLoader.LoadAsImageDataAsync(repoFileName);
                                }
                            }
                            else
                            {
                                var base64Data = rawLandscapeBgVal.Contains(",") ? rawLandscapeBgVal.Split(',')[1] : rawLandscapeBgVal;
                                var bytes = Convert.FromBase64String(base64Data);
                                stationaryLandscapeImage = ImageDataFactory.Create(bytes);
                            }
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Error decodificando backgroundImageLandscape del tema para la plantilla [{Code}].", template.Code);
                    }
                }

                // Fallback de disco para fondo horizontal SOLO SI no fue configurado explícitamente en el tema
                if (stationaryLandscapeImage == null && !isLandscapeBackgroundConfigured)
                {
                    var possibleLandscapeBackgroundNames = new[]
                    {
                        $"fondo_horizontal_{template.Code.ToLower()}",
                        $"fondo_hojas_horizontal_{template.Code.ToLower()}",
                        $"fondo_hojas_horizontal_{template.Category.ToString().ToLower()}",
                        "fondo_hojas_horizontal"
                    }.Where(n => !string.IsNullOrEmpty(n)).Cast<string>();

                    foreach (var bgName in possibleLandscapeBackgroundNames)
                    {
                        var img = await _imageLoader.LoadAsImageDataAsync(bgName);
                        if (img != null)
                        {
                            stationaryLandscapeImage = img;
                            break;
                        }
                    }
                }

                if (coverBase64 != null)
                {
                    extraImageVars["portada_base64"] = coverBase64;
                    extraImageVars["PortadaBase64"] = coverBase64;
                    extraImageVars["portada_mime"] = coverMime;
                }

                // Carga global de logotipos institucionales para todas las plantillas
                var logoBase64 = await _imageLoader.LoadAsBase64Async("logo_istpet_negro.png");
                if (logoBase64 != null)
                {
                    extraImageVars["logo_base64"] = logoBase64;
                    extraImageVars["logo_negro_base64"] = logoBase64;
                }

                // Extracción de Código Normativo del Formato (Regulatory Code)
                // Fuente de la verdad de primer nivel: template.RegulatoryCode
                string? documentCode = template.RegulatoryCode;

                // Override opcional si el usuario personalizó el código en el tema
                if (baseThemeDict.TryGetValue("brand", out var brandDcObj) && brandDcObj != null)
                {
                    try
                    {
                        if (brandDcObj is JsonElement brandDcEl && brandDcEl.ValueKind == JsonValueKind.Object)
                        {
                            if (brandDcEl.TryGetProperty("documentCode", out var dcEl) || brandDcEl.TryGetProperty("document_code", out dcEl))
                            {
                                if (dcEl.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(dcEl.GetString()))
                                    documentCode = dcEl.GetString();
                            }
                        }
                        else if (brandDcObj is Dictionary<string, object> brandDcDict)
                        {
                            if (brandDcDict.TryGetValue("documentCode", out var dcVal) || brandDcDict.TryGetValue("document_code", out dcVal))
                            {
                                if (!string.IsNullOrWhiteSpace(dcVal?.ToString()))
                                    documentCode = dcVal.ToString();
                            }
                        }
                    }
                    catch { }
                }

                if (!string.IsNullOrWhiteSpace(documentCode))
                {
                    extraImageVars["document_code"] = documentCode;
                    extraImageVars["documentCode"] = documentCode;
                }

                if (template.Code == ProyectoInvestigacionTemplate.CODE)
                {

                    ProyectoDto? projectDto = renderData as ProyectoDto;
                    if (projectDto == null && renderData != null)
                    {
                        try
                        {
                            var rawText = renderData is System.Text.Json.JsonElement je 
                                ? je.GetRawText() 
                                : System.Text.Json.JsonSerializer.Serialize(renderData);

                            // Desempaquetar la envoltura "Data" / "data" si existe en el JSON
                            using var doc = System.Text.Json.JsonDocument.Parse(rawText);
                            if (doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object &&
                                (doc.RootElement.TryGetProperty("Data", out var dataProp) || 
                                 doc.RootElement.TryGetProperty("data", out dataProp)))
                            {
                                var nestedRaw = dataProp.GetRawText();
                                projectDto = System.Text.Json.JsonSerializer.Deserialize<ProyectoDto>(nestedRaw, ProyectoDto.DefaultDeserializerOptions);
                            }
                            else
                            {
                                var cleanedRaw = Diitra.Infrastructure.Common.Documents.Engine.HandlebarsTemplateEngine.CleanAndNormalizeJson(rawText);
                                projectDto = System.Text.Json.JsonSerializer.Deserialize<ProyectoDto>(cleanedRaw, ProyectoDto.DefaultDeserializerOptions);
                            }
                        }
                        catch (Exception ex)
                        {
                            _logger.LogWarning(ex, "DIITRA DocumentEngine: No se pudo deserializar request.Data a ProyectoDto para {Code}", template.Code);
                        }
                    }

                    if (projectDto != null)
                    {
                        if (projectDto.Investigadores != null && projectDto.Investigadores.Any())
                        {
                            var cedulas = projectDto.Investigadores
                                .Where(i => !string.IsNullOrEmpty(i.Cedula))
                                .Select(i => i.Cedula!.Trim())
                                .Distinct()
                                .ToList();

                            if (cedulas.Any())
                            {
                                var usersDb = await _db.Users
                                    .AsNoTracking()
                                    .Where(u => u.IdSigafi != null && cedulas.Contains(u.IdSigafi.Trim()))
                                    .Select(u => new { u.IdSigafi, u.IdUsuario })
                                    .ToListAsync(cancellationToken);

                                var uIds = usersDb.Select(u => u.IdUsuario).Distinct().ToList();
                                var metasDb = await _db.InvUsuariosMetadata
                                    .AsNoTracking()
                                    .Where(m => uIds.Contains(m.IdUsuario))
                                    .ToDictionaryAsync(m => m.IdUsuario, cancellationToken);

                                var metaByCedula = usersDb
                                    .Where(u => u.IdSigafi != null && metasDb.ContainsKey(u.IdUsuario))
                                    .GroupBy(u => u.IdSigafi!.Trim(), StringComparer.OrdinalIgnoreCase)
                                    .ToDictionary(g => g.Key, g => metasDb[g.First().IdUsuario], StringComparer.OrdinalIgnoreCase);

                                foreach (var inv in projectDto.Investigadores)
                                {
                                    if (!string.IsNullOrEmpty(inv.Cedula) && metaByCedula.TryGetValue(inv.Cedula.Trim(), out var m))
                                    {
                                        if (string.IsNullOrEmpty(inv.OrcidId)) inv.OrcidId = m.OrcidId;
                                        if (!inv.FirmaHabilitada.HasValue) inv.FirmaHabilitada = m.AceptoTerminosFirma;
                                        if (string.IsNullOrEmpty(inv.GradoAcademicoMaximo)) inv.GradoAcademicoMaximo = m.GradoAcademicoMaximo;
                                        if (string.IsNullOrEmpty(inv.Especialidad)) inv.Especialidad = m.Especialidad;
                                    }
                                }
                            }
                        }

                        var director = projectDto.Investigadores?.FirstOrDefault(i => i.EsDirector == true)
                                      ?? projectDto.Investigadores?.FirstOrDefault(i => i.Rol?.Contains("Director", StringComparison.OrdinalIgnoreCase) == true);
                        
                        var docentes = projectDto.Investigadores?.Where(i => i != director && 
                            (i.Rol?.Contains("Docente", StringComparison.OrdinalIgnoreCase) == true || 
                             i.Rol?.Contains("Co-Investigador", StringComparison.OrdinalIgnoreCase) == true || 
                             (i.NivelAcademico != "Pregrado" && i.NivelAcademico != "Estudiante"))).ToList();
                        
                        var estudiantes = projectDto.Investigadores?.Where(i => i != director && 
                            (i.Rol?.Contains("Estudiante", StringComparison.OrdinalIgnoreCase) == true || 
                             i.Rol?.Contains("Semillerista", StringComparison.OrdinalIgnoreCase) == true || 
                             i.Rol?.Contains("Alumno", StringComparison.OrdinalIgnoreCase) == true || 
                             i.NivelAcademico == "Pregrado" || 
                             (docentes != null && !docentes.Contains(i)))).ToList();

                        var principalCarrera = projectDto.Carrera?.Trim().ToLower();
                        var coejecutorasSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                        
                        if (projectDto.Investigadores != null)
                        {
                            foreach (var inv in projectDto.Investigadores)
                            {
                                if (inv.Activo == false || string.IsNullOrWhiteSpace(inv.Carrera)) continue;
                                var parts = inv.Carrera.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries);
                                foreach (var part in parts)
                                {
                                    var cleanPart = part.Trim();
                                    if (!string.IsNullOrEmpty(cleanPart) && 
                                        !cleanPart.Equals(principalCarrera, StringComparison.OrdinalIgnoreCase) &&
                                        !cleanPart.Equals("Docente", StringComparison.OrdinalIgnoreCase) &&
                                        !cleanPart.Equals("Estudiante", StringComparison.OrdinalIgnoreCase))
                                    {
                                        coejecutorasSet.Add(cleanPart.ToUpper());
                                    }
                                }
                            }
                        }

                        extraImageVars["investigador_director"] = director;
                        extraImageVars["investigadores_docentes"] = docentes;
                        extraImageVars["investigadores_estudiantes"] = estudiantes;
                        extraImageVars["carreras_coejecutoras"] = coejecutorasSet.ToList();
                    }
                }
                else if (template.Code == "OFICIO_APROBACION")
                {
                    // 1. Intentar resolver UUID del proyecto desde la solicitud o payload
                    string? targetProjectUuid = !string.IsNullOrEmpty(request.EntityUuid) && !request.EntityUuid.StartsWith("temp_")
                        ? request.EntityUuid
                        : (!string.IsNullOrEmpty(request.ProjectUuid) && !request.ProjectUuid.StartsWith("temp_") ? request.ProjectUuid : null);

                    if (string.IsNullOrEmpty(targetProjectUuid) && renderData != null)
                    {
                        try
                        {
                            var rawText = renderData is System.Text.Json.JsonElement je 
                                ? je.GetRawText() 
                                : System.Text.Json.JsonSerializer.Serialize(renderData);

                            using var doc = System.Text.Json.JsonDocument.Parse(rawText);
                            var root = doc.RootElement;
                            if (root.ValueKind == System.Text.Json.JsonValueKind.Object &&
                                (root.TryGetProperty("Data", out var dProp) || root.TryGetProperty("data", out dProp)) &&
                                dProp.ValueKind == System.Text.Json.JsonValueKind.Object)
                            {
                                root = dProp;
                            }

                            string[] possibleKeys = new[] { "Uuid", "uuid", "EntityUuid", "entity_uuid", "entityUuid", "ProyectoUuid", "proyectoUuid", "projectUuid", "DocumentUuid", "documentUuid" };
                            foreach (var key in possibleKeys)
                            {
                                if (root.TryGetProperty(key, out var val) && val.ValueKind == System.Text.Json.JsonValueKind.String)
                                {
                                    var strVal = val.GetString()?.Trim();
                                    if (!string.IsNullOrEmpty(strVal) && !strVal.StartsWith("temp_"))
                                    {
                                        targetProjectUuid = strVal;
                                        break;
                                    }
                                }
                            }
                        }
                        catch { }
                    }

                    // 2. Consultar directamente a la base de datos MySQL (inv_proyectos) para obtener datos oficiales y frescos
                    if (!string.IsNullOrEmpty(targetProjectUuid))
                    {
                        try
                        {
                            // Si targetProjectUuid es el UUID de una instancia de documento, resolver el EntityUuid del proyecto vinculado
                            var inst = await _db.DocumentInstances.AsNoTracking().FirstOrDefaultAsync(i => i.Uuid == targetProjectUuid, cancellationToken);
                            if (inst != null && !string.IsNullOrEmpty(inst.EntityUuid))
                            {
                                targetProjectUuid = inst.EntityUuid;
                            }

                            var dbProject = await _db.InvProyectos
                                .AsNoTracking()
                                .Include(p => p.IdSublineaNavigation)
                                    .ThenInclude(s => s != null ? s.IdLineaNavigation : null)
                                .Include(p => p.InvProyectoParticipantes)
                                    .ThenInclude(part => part.IdUsuarioNavigation)
                                .Include(p => p.InvProyectosCarreras)
                                    .ThenInclude(pc => pc.IdCarreraNavigation)
                                .FirstOrDefaultAsync(p => p.Uuid == targetProjectUuid, cancellationToken);

                            if (dbProject != null)
                            {
                                // Extraer metadatos desde MetadataCacesJson si existen
                                if (!string.IsNullOrEmpty(dbProject.MetadataCacesJson))
                                {
                                    try
                                    {
                                        var cleanedJson = Diitra.Infrastructure.Common.Documents.Engine.HandlebarsTemplateEngine.CleanAndNormalizeJson(dbProject.MetadataCacesJson);
                                        using var metaDoc = System.Text.Json.JsonDocument.Parse(cleanedJson);
                                        var rootMeta = metaDoc.RootElement;

                                        if (rootMeta.TryGetProperty("Titulo", out var tProp) || rootMeta.TryGetProperty("titulo", out tProp))
                                            extraImageVars["proyecto_titulo"] = tProp.GetString() ?? "";
                                        if (rootMeta.TryGetProperty("LineaInvestigacion", out var lProp) || rootMeta.TryGetProperty("linea_investigacion", out lProp))
                                            extraImageVars["linea_investigacion"] = lProp.GetString() ?? "";
                                        if (rootMeta.TryGetProperty("TiempoEjecucion", out var durProp) || rootMeta.TryGetProperty("tiempo_ejecucion", out durProp) || rootMeta.TryGetProperty("duracion_meses", out durProp))
                                            extraImageVars["duracion_meses"] = durProp.GetString() ?? "";
                                        if (rootMeta.TryGetProperty("FechaPresentacion", out var fpProp) || rootMeta.TryGetProperty("fecha_presentacion", out fpProp))
                                            extraImageVars["fecha_presentacion"] = fpProp.GetString() ?? "";
                                        if (rootMeta.TryGetProperty("FechaInicio", out var fiProp) || rootMeta.TryGetProperty("fecha_inicio", out fiProp))
                                            extraImageVars["fecha_inicio"] = fiProp.GetString() ?? "";
                                        if (rootMeta.TryGetProperty("FechaFin", out var ffProp) || rootMeta.TryGetProperty("fecha_fin", out ffProp))
                                            extraImageVars["fecha_fin"] = ffProp.GetString() ?? "";
                                        if (rootMeta.TryGetProperty("DirectorProyecto", out var dirProp) || rootMeta.TryGetProperty("director_nombre", out dirProp))
                                            extraImageVars["director_nombre"] = dirProp.GetString() ?? "";
                                        if (rootMeta.TryGetProperty("Carrera", out var carProp) || rootMeta.TryGetProperty("director_carrera", out carProp))
                                            extraImageVars["director_carrera"] = carProp.GetString() ?? "";
                                    }
                                    catch { }
                                }

                                if (!string.IsNullOrEmpty(dbProject.Titulo))
                                    extraImageVars["proyecto_titulo"] = dbProject.Titulo;

                                var lineaNombre = dbProject.IdSublineaNavigation?.IdLineaNavigation?.NombreLinea 
                                    ?? dbProject.IdSublineaNavigation?.Nombre;
                                if (!string.IsNullOrEmpty(lineaNombre))
                                    extraImageVars["linea_investigacion"] = lineaNombre;

                                if (!string.IsNullOrEmpty(dbProject.TiempoEjecucion))
                                    extraImageVars["duracion_meses"] = dbProject.TiempoEjecucion;

                                if (dbProject.FechaPresentacion.HasValue)
                                    extraImageVars["fecha_presentacion"] = dbProject.FechaPresentacion.Value.ToString("dd/MM/yyyy");
                                if (dbProject.FechaInicio.HasValue)
                                    extraImageVars["fecha_inicio"] = dbProject.FechaInicio.Value.ToString("dd/MM/yyyy");
                                if (dbProject.FechaFin.HasValue)
                                    extraImageVars["fecha_fin"] = dbProject.FechaFin.Value.ToString("dd/MM/yyyy");

                                var userIdsInDb = dbProject.InvProyectoParticipantes?
                                    .Where(part => part.IdUsuarioNavigation != null)
                                    .Select(part => part.IdUsuario)
                                    .Distinct()
                                    .ToList() ?? new List<int>();

                                var userMetasInDb = new Dictionary<int, InvUsuarioMetadata>();
                                if (userIdsInDb.Any())
                                {
                                    var metas = await _db.InvUsuariosMetadata
                                        .AsNoTracking()
                                        .Where(m => userIdsInDb.Contains(m.IdUsuario))
                                        .ToListAsync(cancellationToken);
                                    userMetasInDb = metas
                                        .GroupBy(m => m.IdUsuario)
                                        .ToDictionary(g => g.Key, g => g.First());
                                }

                                var directorPart = dbProject.InvProyectoParticipantes?.FirstOrDefault(p => p.EsDirector == true)
                                    ?? dbProject.InvProyectoParticipantes?.FirstOrDefault(p => p.Rol != null && p.Rol.Contains("Director", StringComparison.OrdinalIgnoreCase));

                                if (directorPart?.IdUsuarioNavigation != null)
                                {
                                    var directorUser = directorPart.IdUsuarioNavigation;
                                    if (!string.IsNullOrEmpty(directorUser.Nombre))
                                        extraImageVars["director_nombre"] = directorUser.Nombre;

                                    if (!string.IsNullOrEmpty(directorUser.IdSigafi))
                                        extraImageVars["director_cedula"] = directorUser.IdSigafi;

                                    if (!string.IsNullOrEmpty(directorUser.EmailInstitucional))
                                        extraImageVars["director_email"] = directorUser.EmailInstitucional;

                                    if (userMetasInDb.TryGetValue(directorUser.IdUsuario, out var dirMeta))
                                    {
                                        if (!string.IsNullOrEmpty(dirMeta.OrcidId))
                                            extraImageVars["director_orcid"] = dirMeta.OrcidId;
                                        extraImageVars["director_firma_habilitada"] = dirMeta.AceptoTerminosFirma;
                                        if (!string.IsNullOrEmpty(dirMeta.GradoAcademicoMaximo))
                                            extraImageVars["director_grado"] = dirMeta.GradoAcademicoMaximo;
                                        if (!string.IsNullOrEmpty(dirMeta.Especialidad))
                                            extraImageVars["director_especialidad"] = dirMeta.Especialidad;
                                    }
                                }

                                var carreraObj = dbProject.InvProyectosCarreras?.FirstOrDefault()?.IdCarreraNavigation;
                                if (carreraObj != null && !string.IsNullOrEmpty(carreraObj.Carrera1))
                                {
                                    extraImageVars["director_carrera"] = carreraObj.Carrera1;
                                }
                            }
                        }
                        catch (Exception ex)
                        {
                            _logger.LogWarning(ex, "DIITRA DocumentEngine: Error al consultar proyecto en MySQL para {Uuid}", targetProjectUuid);
                        }
                    }

                    // 3. Fallback de DTO o JSON inline de metadatos genéricos
                    ProyectoDto? projectDto = renderData as ProyectoDto;
                    if (projectDto == null && renderData != null)
                    {
                        try
                        {
                            var rawText = renderData is System.Text.Json.JsonElement je 
                                ? je.GetRawText() 
                                : System.Text.Json.JsonSerializer.Serialize(renderData);

                            using var doc = System.Text.Json.JsonDocument.Parse(rawText);
                            if (doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object)
                            {
                                var root = doc.RootElement;
                                if (root.TryGetProperty("Data", out var dataProp) || root.TryGetProperty("data", out dataProp))
                                {
                                    root = dataProp;
                                }

                                var cleanedRaw = Diitra.Infrastructure.Common.Documents.Engine.HandlebarsTemplateEngine.CleanAndNormalizeJson(root.GetRawText());
                                projectDto = System.Text.Json.JsonSerializer.Deserialize<ProyectoDto>(cleanedRaw, ProyectoDto.DefaultDeserializerOptions);

                                // Inyectar propiedades dinámicas de snapshot genérico si no estaban en extraImageVars
                                Action<string, string> addIfPresent = (jsonProp, varName) => {
                                    if (!extraImageVars.ContainsKey(varName)) {
                                        if (root.TryGetProperty(jsonProp, out var v) && v.ValueKind == System.Text.Json.JsonValueKind.String && !string.IsNullOrEmpty(v.GetString()))
                                            extraImageVars[varName] = v.GetString();
                                    }
                                };

                                addIfPresent("Titulo", "proyecto_titulo");
                                addIfPresent("titulo", "proyecto_titulo");
                                addIfPresent("LineaInvestigacion", "linea_investigacion");
                                addIfPresent("linea_investigacion", "linea_investigacion");
                                addIfPresent("DirectorProyecto", "director_nombre");
                                addIfPresent("director_proyecto", "director_nombre");
                                addIfPresent("Carrera", "director_carrera");
                                addIfPresent("carrera", "director_carrera");
                                addIfPresent("FechaInicio", "fecha_inicio");
                                addIfPresent("fecha_inicio", "fecha_inicio");
                                addIfPresent("FechaFin", "fecha_fin");
                                addIfPresent("fecha_fin", "fecha_fin");
                            }
                        }
                        catch (Exception ex)
                        {
                            _logger.LogWarning(ex, "DIITRA DocumentEngine: No se pudo deserializar request.Data a metadatos extendidos para {Code}", template.Code);
                        }
                    }

                    if (projectDto != null)
                    {
                        var director = projectDto.Investigadores?.FirstOrDefault(i => i.EsDirector == true)
                                      ?? projectDto.Investigadores?.FirstOrDefault(i => i.Rol?.Contains("Director", StringComparison.OrdinalIgnoreCase) == true);

                        if (!extraImageVars.ContainsKey("proyecto_titulo") && !string.IsNullOrEmpty(projectDto.Titulo))
                            extraImageVars["proyecto_titulo"] = projectDto.Titulo;
                        if (!extraImageVars.ContainsKey("linea_investigacion") && !string.IsNullOrEmpty(projectDto.LineaInvestigacion))
                            extraImageVars["linea_investigacion"] = projectDto.LineaInvestigacion;
                        if (!extraImageVars.ContainsKey("duracion_meses") && !string.IsNullOrEmpty(projectDto.TiempoEjecucion))
                            extraImageVars["duracion_meses"] = projectDto.TiempoEjecucion;
                        if (!extraImageVars.ContainsKey("director_nombre"))
                        {
                            if (director != null && !string.IsNullOrEmpty(director.Nombre)) extraImageVars["director_nombre"] = director.Nombre;
                            else if (!string.IsNullOrEmpty(projectDto.DirectorProyecto)) extraImageVars["director_nombre"] = projectDto.DirectorProyecto;
                        }
                        if (director != null)
                        {
                            if (!extraImageVars.ContainsKey("director_orcid") && !string.IsNullOrEmpty(director.OrcidId))
                                extraImageVars["director_orcid"] = director.OrcidId;
                            if (!extraImageVars.ContainsKey("director_firma_habilitada") && director.FirmaHabilitada.HasValue)
                                extraImageVars["director_firma_habilitada"] = director.FirmaHabilitada.Value;
                            if (!extraImageVars.ContainsKey("director_cedula") && !string.IsNullOrEmpty(director.Cedula))
                                extraImageVars["director_cedula"] = director.Cedula;
                            if (!extraImageVars.ContainsKey("director_email") && !string.IsNullOrEmpty(director.Email))
                                extraImageVars["director_email"] = director.Email;
                            if (!extraImageVars.ContainsKey("director_grado") && !string.IsNullOrEmpty(director.GradoAcademicoMaximo))
                                extraImageVars["director_grado"] = director.GradoAcademicoMaximo;
                            if (!extraImageVars.ContainsKey("director_especialidad") && !string.IsNullOrEmpty(director.Especialidad))
                                extraImageVars["director_especialidad"] = director.Especialidad;
                        }
                        if (!extraImageVars.ContainsKey("director_carrera") && !string.IsNullOrEmpty(projectDto.Carrera))
                            extraImageVars["director_carrera"] = projectDto.Carrera;
                        if (!extraImageVars.ContainsKey("fecha_presentacion") && !string.IsNullOrEmpty(projectDto.FechaPresentacion))
                            extraImageVars["fecha_presentacion"] = projectDto.FechaPresentacion;
                        if (!extraImageVars.ContainsKey("fecha_inicio") && !string.IsNullOrEmpty(projectDto.FechaInicio))
                            extraImageVars["fecha_inicio"] = projectDto.FechaInicio;
                        if (!extraImageVars.ContainsKey("fecha_fin") && !string.IsNullOrEmpty(projectDto.FechaFin))
                            extraImageVars["fecha_fin"] = projectDto.FechaFin;
                    }

                    if (!string.IsNullOrEmpty(htmlToRender) && htmlToRender.Contains("DIITRA_SECTIONS_JSON:"))
                    {
                        try
                        {
                            var match = System.Text.RegularExpressions.Regex.Match(htmlToRender, @"<!--\s*DIITRA_SECTIONS_JSON:\s*([A-Za-z0-9+/=]+)\s*-->", RegexOptions.None, TimeSpan.FromSeconds(2));
                            if (match.Success)
                            {
                                var base64 = match.Groups[1].Value;
                                var jsonBytes = Convert.FromBase64String(base64);
                                var jsonStr = System.Text.Encoding.UTF8.GetString(jsonBytes);
                                using var doc = System.Text.Json.JsonDocument.Parse(jsonStr);
                                if (doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Array)
                                {
                                    foreach (var element in doc.RootElement.EnumerateArray())
                                    {
                                        if (element.TryGetProperty("type", out var typeProp) && typeProp.GetString() == "project_approval_notice")
                                        {
                                            if (element.TryGetProperty("config", out var configProp) && configProp.ValueKind == System.Text.Json.JsonValueKind.Object)
                                            {
                                                if (configProp.TryGetProperty("coordinador_nombre", out var cNom) && !string.IsNullOrEmpty(cNom.GetString()))
                                                    extraImageVars["coordinador_nombre"] = cNom.GetString();
                                                if (configProp.TryGetProperty("coordinador_cargo", out var cCar) && !string.IsNullOrEmpty(cCar.GetString()))
                                                    extraImageVars["coordinador_cargo"] = cCar.GetString();
                                                if (configProp.TryGetProperty("firmante_institucion", out var fInst) && !string.IsNullOrEmpty(fInst.GetString()))
                                                    extraImageVars["firmante_institucion"] = fInst.GetString();
                                                if (configProp.TryGetProperty("ciudad_emision", out var cCiu) && !string.IsNullOrEmpty(cCiu.GetString()))
                                                    extraImageVars["ciudad_emision"] = cCiu.GetString();

                                                if (configProp.TryGetProperty("parrafo_aprobacion", out var pApr) && !string.IsNullOrEmpty(pApr.GetString()))
                                                    extraImageVars["parrafo_aprobacion"] = pApr.GetString();
                                                if (configProp.TryGetProperty("parrafo_fundamento", out var pFun) && !string.IsNullOrEmpty(pFun.GetString()))
                                                    extraImageVars["parrafo_fundamento"] = pFun.GetString();
                                                if (configProp.TryGetProperty("textoCACES", out var cTxt) && !string.IsNullOrEmpty(cTxt.GetString()))
                                                    extraImageVars["texto_caces"] = cTxt.GetString();
                                                if (configProp.TryGetProperty("parrafo_invitacion", out var pInv) && !string.IsNullOrEmpty(pInv.GetString()))
                                                    extraImageVars["parrafo_invitacion"] = pInv.GetString();
                                                if (configProp.TryGetProperty("frase_cierre", out var fCie) && !string.IsNullOrEmpty(fCie.GetString()))
                                                    extraImageVars["frase_cierre"] = fCie.GetString();
                                                if (configProp.TryGetProperty("frase_despedida", out var fDes) && !string.IsNullOrEmpty(fDes.GetString()))
                                                    extraImageVars["frase_despedida"] = fDes.GetString();

                                                if (configProp.TryGetProperty("mostrarLogoHeader", out var mLogo))
                                                    extraImageVars["mostrar_logo_header"] = mLogo.GetBoolean();
                                                if (configProp.TryGetProperty("mostrarCompromisosCACES", out var mCaces))
                                                    extraImageVars["mostrar_compromisos_caces"] = mCaces.GetBoolean();
                                                if (configProp.TryGetProperty("mostrarTablaFechas", out var mFech))
                                                    extraImageVars["mostrar_tabla_fechas"] = mFech.GetBoolean();
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        catch (Exception ex)
                        {
                            _logger.LogWarning(ex, "DIITRA DocumentEngine: No se pudo parsear DIITRA_SECTIONS_JSON para {Code}", template.Code);
                        }
                    }
                }
                else if (template.Code == "PLAN_APRENDIZAJE" || template.Code == "EVALUACION_PLAN_APRENDIZAJE")
                {
                    try
                    {
                        var rawText = renderData is System.Text.Json.JsonElement je 
                            ? je.GetRawText() 
                            : System.Text.Json.JsonSerializer.Serialize(renderData);

                        using var doc = System.Text.Json.JsonDocument.Parse(rawText);
                        var root = doc.RootElement;
                        if (root.ValueKind == System.Text.Json.JsonValueKind.Object &&
                            (root.TryGetProperty("Data", out var dProp) || root.TryGetProperty("data", out dProp)) &&
                            dProp.ValueKind == System.Text.Json.JsonValueKind.Object)
                        {
                            root = dProp;
                        }

                        // Pasar campos base
                        Action<string, string> mapProp = (src, dest) => {
                            if (root.TryGetProperty(src, out var v) && v.ValueKind == System.Text.Json.JsonValueKind.String) {
                                extraImageVars[dest] = v.GetString() ?? "";
                            }
                        };
                        mapProp("NombreProyecto", "NombreProyecto");
                        mapProp("nombre_proyecto", "NombreProyecto");
                        mapProp("Titulo", "NombreProyecto");
                        mapProp("titulo", "NombreProyecto");
                        mapProp("TituloProyecto", "NombreProyecto");
                        mapProp("LineaInvestigacion", "LineaInvestigacion");
                        mapProp("linea_investigacion", "LineaInvestigacion");
                        mapProp("SublineaInvestigacion", "SublineaInvestigacion");
                        mapProp("sublinea_investigacion", "SublineaInvestigacion");
                        mapProp("Carrera", "Carrera");
                        mapProp("carrera", "Carrera");
                        mapProp("DirectorProyecto", "DirectorProyecto");
                        mapProp("director_proyecto", "DirectorProyecto");
                        mapProp("PeriodoAcademico", "PeriodoAcademico");
                        mapProp("periodo_academico", "PeriodoAcademico");
                        mapProp("Periodo", "PeriodoAcademico");
                        mapProp("FechaAprobacion", "FechaAprobacion");
                        mapProp("FechaTerminacion", "FechaTerminacion");
                        mapProp("ObjetivoGeneral", "ObjetivoGeneral");
                        mapProp("objetivo_general", "ObjetivoGeneral");

                        // Extraer EstudiantesEvaluaciones si existe
                        JsonElement estArray = default;
                        if (root.TryGetProperty("EstudiantesEvaluaciones", out var e1) && e1.ValueKind == JsonValueKind.Array) estArray = e1;
                        else if (root.TryGetProperty("estudiantesEvaluaciones", out var e2) && e2.ValueKind == JsonValueKind.Array) estArray = e2;
                        else if (root.TryGetProperty("estudiantes_evaluaciones", out var e3) && e3.ValueKind == JsonValueKind.Array) estArray = e3;

                        if (estArray.ValueKind == JsonValueKind.Array && estArray.GetArrayLength() > 0)
                        {
                            extraImageVars["NumeroEstudiantes"] = estArray.GetArrayLength();
                            var student = estArray[0];
                            if (root.TryGetProperty("EstudianteActivoId", out var actIdProp) || root.TryGetProperty("estudianteActivoId", out actIdProp))
                            {
                                var actId = actIdProp.GetString();
                                foreach (var s in estArray.EnumerateArray())
                                {
                                    if (s.TryGetProperty("id", out var sid) && sid.GetString() == actId)
                                    {
                                        student = s;
                                        break;
                                    }
                                }
                            }

                            if (student.TryGetProperty("nombreEstudiante", out var nomEst) || student.TryGetProperty("NombreEstudiante", out nomEst))
                            {
                                extraImageVars["NombreEstudiante"] = nomEst.GetString() ?? "";
                                extraImageVars["nombre_estudiante"] = nomEst.GetString() ?? "";
                            }

                            // Prerrequisitos Cognitivos y Procedimentales
                            var cognitivos = new List<(string desc, int nivel)>();
                            var procedimentales = new List<(string desc, int nivel)>();

                            JsonElement cogArr = default;
                            if (student.TryGetProperty("prerrequisitosCognitivos", out var c1) && c1.ValueKind == JsonValueKind.Array) cogArr = c1;
                            else if (student.TryGetProperty("PrerrequisitosCognitivos", out var c2) && c2.ValueKind == JsonValueKind.Array) cogArr = c2;

                            if (cogArr.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var item in cogArr.EnumerateArray())
                                {
                                    string desc = item.TryGetProperty("descripcion", out var d) ? (d.GetString() ?? "") : (item.TryGetProperty("Descripcion", out var d2) ? (d2.GetString() ?? "") : "");
                                    int lvl = item.TryGetProperty("nivel", out var n) && n.TryGetInt32(out var nv) ? nv : 3;
                                    cognitivos.Add((desc, lvl));
                                }
                            }

                            JsonElement procArr = default;
                            if (student.TryGetProperty("prerrequisitosProcedimentales", out var p1) && p1.ValueKind == JsonValueKind.Array) procArr = p1;
                            else if (student.TryGetProperty("PrerrequisitosProcedimentales", out var p2) && p2.ValueKind == JsonValueKind.Array) procArr = p2;

                            if (procArr.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var item in procArr.EnumerateArray())
                                {
                                    string desc = item.TryGetProperty("descripcion", out var d) ? (d.GetString() ?? "") : (item.TryGetProperty("Descripcion", out var d2) ? (d2.GetString() ?? "") : "");
                                    int lvl = item.TryGetProperty("nivel", out var n) && n.TryGetInt32(out var nv) ? nv : 3;
                                    procedimentales.Add((desc, lvl));
                                }
                            }

                            // Generar PrerrequisitosFilas (zip)
                            var filasPrerreq = new List<Dictionary<string, object>>();
                            int maxRows = Math.Max(cognitivos.Count, procedimentales.Count);
                            for (int i = 0; i < maxRows; i++)
                            {
                                (string desc, int nivel) cog = i < cognitivos.Count ? cognitivos[i] : ("", 0);
                                (string desc, int nivel) proc = i < procedimentales.Count ? procedimentales[i] : ("", 0);
                                filasPrerreq.Add(new Dictionary<string, object>
                                {
                                    ["cognitivoDesc"] = cog.desc,
                                    ["cog4"] = cog.nivel == 4,
                                    ["cog3"] = cog.nivel == 3,
                                    ["cog2"] = cog.nivel == 2,
                                    ["cog1"] = cog.nivel == 1,
                                    ["procedimentalDesc"] = proc.desc,
                                    ["proc4"] = proc.nivel == 4,
                                    ["proc3"] = proc.nivel == 3,
                                    ["proc2"] = proc.nivel == 2,
                                    ["proc1"] = proc.nivel == 1,
                                });
                            }
                            extraImageVars["PrerrequisitosFilas"] = filasPrerreq;
                            extraImageVars["prerrequisitos_filas"] = filasPrerreq;
                            extraImageVars["PrerrequisitosCognitivos"] = cognitivos.Select(c => new { descripcion = c.desc, nivel = c.nivel }).ToList();
                            extraImageVars["PrerrequisitosProcedimentales"] = procedimentales.Select(p => new { descripcion = p.desc, nivel = p.nivel }).ToList();

                            // Actividades del Plan
                            JsonElement actArr = default;
                            if (student.TryGetProperty("actividadesPlan", out var a1) && a1.ValueKind == JsonValueKind.Array) actArr = a1;
                            else if (student.TryGetProperty("ActividadesPlan", out var a2) && a2.ValueKind == JsonValueKind.Array) actArr = a2;

                            var filasAct = new List<Dictionary<string, object>>();
                            var nivelesAct = new List<int>();

                            if (actArr.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var act in actArr.EnumerateArray())
                                {
                                    string obj = act.TryGetProperty("objetivoProyecto", out var op) ? (op.GetString() ?? "") : (act.TryGetProperty("ObjetivoProyecto", out var op2) ? (op2.GetString() ?? "") : "");
                                    string asig = act.TryGetProperty("asignatura", out var asg) ? (asg.GetString() ?? "") : (act.TryGetProperty("Asignatura", out var asg2) ? (asg2.GetString() ?? "") : "");
                                    string rda = act.TryGetProperty("resultadoAprendizaje", out var rd) ? (rd.GetString() ?? "") : (act.TryGetProperty("ResultadoAprendizaje", out var rd2) ? (rd2.GetString() ?? "") : "");
                                    string actText = act.TryGetProperty("actividad", out var ac) ? (ac.GetString() ?? "") : (act.TryGetProperty("Actividad", out var ac2) ? (ac2.GetString() ?? "") : "");
                                    string fecha = act.TryGetProperty("fecha", out var fc) ? (fc.GetString() ?? "") : (act.TryGetProperty("Fecha", out var fc2) ? (fc2.GetString() ?? "") : "");
                                    int lvl = act.TryGetProperty("nivel", out var n) && n.TryGetInt32(out var nv) ? nv : 3;
                                    string obs = act.TryGetProperty("observaciones", out var ob) ? (ob.GetString() ?? "") : (act.TryGetProperty("Observaciones", out var ob2) ? (ob2.GetString() ?? "") : "");

                                    nivelesAct.Add(lvl);
                                    filasAct.Add(new Dictionary<string, object>
                                    {
                                        ["objetivoProyecto"] = obj,
                                        ["asignatura"] = asig,
                                        ["resultadoAprendizaje"] = rda,
                                        ["actividad"] = actText,
                                        ["fecha"] = fecha,
                                        ["lvl4"] = lvl == 4,
                                        ["lvl3"] = lvl == 3,
                                        ["lvl2"] = lvl == 2,
                                        ["lvl1"] = lvl == 1,
                                        ["observaciones"] = obs
                                    });
                                }
                            }
                            extraImageVars["ActividadesPlanFilas"] = filasAct;
                            extraImageVars["actividades_plan_filas"] = filasAct;
                            extraImageVars["ActividadesPlan"] = filasAct;

                            // Promedios
                            string GetScaleLabel(double val)
                            {
                                if (val >= 3.5) return $"{val:0.00} - MUY ADECUADO (4)";
                                if (val >= 2.5) return $"{val:0.00} - ADECUADO (3)";
                                if (val >= 1.5) return $"{val:0.00} - POCO ADECUADO (2)";
                                if (val > 0) return $"{val:0.00} - NO ADECUADO (1)";
                                return "0.00 - SIN EVALUAR";
                            }

                            double promCog = cognitivos.Count > 0 ? cognitivos.Average(c => c.nivel) : 0;
                            double promProc = procedimentales.Count > 0 ? procedimentales.Average(p => p.nivel) : 0;
                            double promAct = nivelesAct.Count > 0 ? nivelesAct.Average() : 0;

                            extraImageVars["PromedioCognitivos"] = GetScaleLabel(promCog);
                            extraImageVars["PromedioProcedimentales"] = GetScaleLabel(promProc);
                            extraImageVars["PromedioActividades"] = GetScaleLabel(promAct);
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "DIITRA DocumentEngine: Error al formatear datos para {Code}", template.Code);
                    }
                }

                // 5. Inyectar datos + imágenes con Handlebars
                var renderedHtml = await _handlebarsEngine.RenderAsync(htmlToRender ?? string.Empty, renderData ?? new object(), extraImageVars.Count > 0 ? extraImageVars : null, request.IsBlindMode);

                // Resolver referencias repo:<archivo> y logos institucionales a data URI embebido para PDF
                renderedHtml = await ResolveRepoImagesInHtmlAsync(renderedHtml);

                // 5. Optimizar HTML (Inyectar estilos base y sanitizar imágenes)
                var optimizedHtml = ProcessAndOptimizeHtml(renderedHtml);

                // 6. Inyectar Cumplimiento Legal (Header/Footer, QR, Traceability)
                var finalHtml = _complianceInjector.InjectLegalFooter(optimizedHtml, template, traceabilityCode, request.IsBlindMode);

                var verificationBaseUrl = _appUrlService.GetFrontendUrl();

                // 7. Renderizado a PDF (stationaryImage ya fue resuelto previamente junto con el tema)

                // Renderizar el CSS asociado a través de Scriban para admitir variables dinámicas (ej: {{portada_base64}})
                string? renderedCss = null;
                if (!string.IsNullOrEmpty(cssToUse))
                {
                    renderedCss = await _handlebarsEngine.RenderAsync(
                        cssToUse,
                        renderData ?? new object(),
                        extraImageVars.Count > 0 ? extraImageVars : null,
                        request.IsBlindMode
                    );
                }

                var pdfBytes = await _pdfRenderer.RenderWithMetadataAsync(finalHtml, new DocumentRenderingMetadata
                {
                    TraceabilityCode = traceabilityCode,
                    IsDraft = request.IsDraftMode,
                    StationaryImageData = stationaryImage,
                    StationaryLandscapeImageData = stationaryLandscapeImage,
                    AllowPortraitFallbackOnLandscape = !isLandscapeBackgroundExplicitlyCleared,
                    VerificationBaseUrl = verificationBaseUrl,
                    IsBlindMode = request.IsBlindMode,
                    DocumentCode = documentCode
                }, renderedCss);

                // 6. Sello de Integridad (SHA-256)
                var fileHash = CalculateHash(pdfBytes);

                // 7. Auditoría Forense (Resiliencia CACES 2026)
                var fileName = $"DIITRA_{template.Code}_v{template.Version}_{DateTime.Now:yyyyMMdd-HHmm}.pdf";
                try 
                {
                    string? snapshot = null;
                    bool requiresSnapshot = template.Category is DocumentCategory.Protocolo 
                                            or DocumentCategory.ActaAprobacion 
                                            or DocumentCategory.InformeAvance 
                                            or DocumentCategory.InformeFinal;

                    if (renderData != null)
                    {
                        snapshot = System.Text.Json.JsonSerializer.Serialize(renderData);
                    }
                    else if (requiresSnapshot)
                    {
                        _logger.LogWarning("DIITRA Forensic: Se intenta generar [{Code}] sin datos de origen. El snapshot será nulo, comprometiendo la resiliencia.", template.Code);
                    }

                    if (!request.IsPreview)
                    {
                        var auditEntry = DocumentAuditEntry.Create(
                            traceabilityCode, template.Code, template.Version, template.Category,
                            request.RequestedBy ?? "sistema", request.IsBlindMode, fileName,
                            request.ProjectUuid, request.EntityUuid, fileHash, snapshot);

                        await _auditRepository.RegisterEmissionAsync(auditEntry, cancellationToken);
                        
                        if (snapshot != null)
                        {
                            _logger.LogInformation("DIITRA Forensic: Snapshot inyectado para [{Code}]. Integridad vinculada a Hash {Hash}.", template.Code, fileHash);
                        }
                    }
                }
                catch (Exception ex) { _logger.LogError(ex, "DIITRA DocumentEngine: Error crítico en el log de auditoría forense."); }

                return new DocumentResult
                {
                    PdfBytes = pdfBytes,
                    FileName = fileName,
                    TraceabilityCode = traceabilityCode,
                    TemplateVersion = template.Version,
                    WasBlindMode = request.IsBlindMode,
                    FileHash = fileHash
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "DIITRA DocumentEngine FAILURE.");
                throw;
            }
        }

        public async Task<byte[]> MergeDocumentsAsync(
            IEnumerable<byte[]> pdfDocuments,
            CancellationToken cancellationToken = default)
        {
            return await _mergerService.MergeAsync(pdfDocuments);
        }

        public async Task<IEnumerable<DocumentTemplate>> GetAvailableTemplatesAsync(
            CancellationToken cancellationToken = default)
        {
            return await _templateRepository.GetAllActiveAsync(cancellationToken);
        }

        public async Task ResetTemplateToDefaultAsync(
            string templateCode, string updatedBy,
            CancellationToken cancellationToken = default)
        {
            var template = await _templateRepository.FindByCodeAsync(templateCode, cancellationToken)
                ?? throw new KeyNotFoundException($"Plantilla '{templateCode}' no encontrada.");

            // Al restablecer a fábrica, se limpian las columnas de Override en la BD,
            // de modo que el motor vuelve a leer directamente los archivos físicos en disco.
            template.UpdateHtmlContentOnly(string.Empty);
            template.UpdateCustomCssOnly(null);

            await _templateRepository.SaveAsync(template, cancellationToken);
            _logger.LogInformation("DIITRA DocumentEngine: Plantilla [{Code}] restablecida a la versión por defecto de fábrica por [{User}].", templateCode, updatedBy);
        }

        public async Task UpdateTemplateAsync(
            string templateCode, string newHtmlContent,
            string? customCss, string? collaborativeFieldsJson, string? themeConfigJson, string updatedBy,
            string? regulatoryCode = null,
            CancellationToken cancellationToken = default)
        {
            var template = await _templateRepository.FindByCodeAsync(templateCode, cancellationToken)
                ?? throw new KeyNotFoundException($"Plantilla '{templateCode}' no encontrada.");

            template.UpdateContent(newHtmlContent, customCss, collaborativeFieldsJson, updatedBy);
            template.UpdateThemeConfig(themeConfigJson, updatedBy);
            if (regulatoryCode != null)
            {
                template.UpdateRegulatoryCode(regulatoryCode, updatedBy);
            }
            await _templateRepository.SaveAsync(template, cancellationToken);

            // Sincronización bidireccional en disco para mantener 100% de paridad con los archivos en caliente (.html/.css)
            await _templateFileLoader.SaveAsync(templateCode, newHtmlContent, customCss);

            _logger.LogInformation(
                "DIITRA DocumentEngine: Plantilla [{Code}] actualizada a v{Version} por [{User}] (BD + Disco).",
                templateCode, template.Version, updatedBy);
        }

        public async Task UpdateSignatureConfigAsync(
            string templateCode, bool requiresSignature,
            string signatureType, string updatedBy,
            CancellationToken cancellationToken = default)
        {
            var template = await _templateRepository.FindByCodeAsync(templateCode, cancellationToken)
                ?? throw new KeyNotFoundException($"Plantilla '{templateCode}' no encontrada.");

            template.UpdateSignatureConfig(requiresSignature, signatureType, updatedBy);
            await _templateRepository.SaveAsync(template, cancellationToken);

            _logger.LogInformation(
                "DIITRA DocumentEngine: Configuración de firma de plantilla [{Code}] actualizada por [{User}]: RequiresSignature={RequiresSignature}, Type={Type}.",
                templateCode, updatedBy, requiresSignature, signatureType);
        }

        /// <summary>
        /// Fusiona de manera recursiva/estructurada un JSON de tema sobre el diccionario base.
        /// </summary>
        private void MergeThemeOverrides(Dictionary<string, object> baseThemeDict, string? themeJson, string templateCode)
        {
            if (string.IsNullOrWhiteSpace(themeJson)) return;
            try
            {
                var overrideDict = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(themeJson);
                if (overrideDict != null)
                {
                    foreach (var categoryKey in overrideDict.Keys)
                    {
                        if (overrideDict[categoryKey] is System.Text.Json.JsonElement catVal && catVal.ValueKind == System.Text.Json.JsonValueKind.Object)
                        {
                            var categoryDict = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(catVal.GetRawText()) ?? new Dictionary<string, object>();
                            
                            if (baseThemeDict.TryGetValue(categoryKey, out var existingCategory) && existingCategory is Dictionary<string, object> baseCatDict)
                            {
                                foreach (var kv in categoryDict)
                                {
                                    baseCatDict[kv.Key] = kv.Value;
                                }
                            }
                            else if (baseThemeDict.TryGetValue(categoryKey, out var existingCategoryStrDict) && existingCategoryStrDict is Dictionary<string, string> baseCatStrDict)
                            {
                                foreach (var kv in categoryDict)
                                {
                                    baseCatStrDict[kv.Key] = kv.Value?.ToString() ?? "";
                                }
                            }
                            else
                            {
                                baseThemeDict[categoryKey] = categoryDict;
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "DIITRA DocumentEngine: Error al fusionar ThemeConfigJson para {Code}.", templateCode);
            }
        }

        /// <summary>
        /// Reemplaza referencias de imágenes institucionales ("repo:archivo.png" o rutas heredadas "/logo_*.png")
        /// en el HTML por data URIs Base64 cargados desde ImageResourceLoader para renderizado PDF sin dependencias HTTP.
        /// </summary>
        private async Task<string> ResolveRepoImagesInHtmlAsync(string html)
        {
            if (string.IsNullOrEmpty(html)) return html;

            var repoPattern = new Regex(@"(?:repo:|/(?=logo_(?:istpet_negro|istpet_blanco|negro)\.png))([A-Za-z0-9._-]+\.(?:png|jpe?g|webp))", RegexOptions.IgnoreCase, TimeSpan.FromSeconds(2));
            var matches = repoPattern.Matches(html);
            if (matches.Count == 0) return html;

            var replacements = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (Match m in matches)
            {
                var token = m.Value;
                if (replacements.ContainsKey(token)) continue;

                var fileName = m.Groups[1].Value;
                var raw = await _imageLoader.LoadRawAsync(fileName);
                if (raw != null)
                {
                    var b64 = Convert.ToBase64String(raw.Value.Bytes);
                    replacements[token] = $"data:{raw.Value.ContentType};base64,{b64}";
                }
            }

            if (replacements.Count == 0) return html;

            return repoPattern.Replace(html, m =>
                replacements.TryGetValue(m.Value, out var dataUri) ? dataUri : m.Value);
        }

        /// <summary>
        /// Sanitiza y optimiza el HTML antes del renderizado.
        /// - Fuerza a las imágenes a ser responsivas (max-width: 100%).
        /// - Detecta imágenes Base64 excesivamente grandes para alertar.
        /// </summary>
        private string ProcessAndOptimizeHtml(string html)
        {
            if (string.IsNullOrEmpty(html)) return html;

            // Saneamiento defensivo de porcentajes escapados (ej: "100\%" -> "100%")
            // Evita que parsers CSS estrictos (iText7) fallen con FormatException al interpretar dimensiones
            html = Regex.Replace(html, @"\\%", "%", RegexOptions.None, TimeSpan.FromSeconds(2));

            // 1. Inyectar estilos globales de seguridad para el PDF
            string globalStyles = @"<style>
                img { max-width: 100% !important; height: auto !important; display: block; margin: 10px 0; }
                table { width: 100% !important; border-collapse: collapse; }
                tr { page-break-inside: avoid; }
            </style>";

            // 2. Limitar tamaño de imágenes Base64 (Previene PDFs corruptos)
            // Si una imagen Base64 supera los 1MB (aprox 1.3M chars), lanzamos advertencia en log
            var matches = Regex.Matches(html, @"src=""data:image/[^;]+;base64,([^""]+)""", RegexOptions.None, TimeSpan.FromSeconds(2));
            foreach (Match match in matches)
            {
                if (match.Groups[1].Length > 1500000) // ~1.1 MB
                {
                    _logger.LogWarning("DIITRA Builder: Se detectó una imagen pesada (>1MB). El rendimiento del PDF puede verse afectado.");
                }
            }

            return globalStyles + html;
        }

        /// <summary>
        /// Genera un código de trazabilidad legible para el instituto:
        /// Formato: DIITRA-{CATEGORIA}-{AÑO}-{GUID_CORTO}
        /// Ej: DIITRA-PROTO-2026-A1B2C3D4
        /// </summary>
        private static string GenerateTraceabilityCode(DocumentCategory category)
        {
            var categoryPrefix = category switch
            {
                DocumentCategory.Protocolo => "PROTO",
                DocumentCategory.ActaAprobacion => "ACTA",
                DocumentCategory.InformeAvance => "IAVNC",
                DocumentCategory.InformeFinal => "IFNAL",
                DocumentCategory.TerminosDeReferencia => "TDR",
                DocumentCategory.ProtocoloBioetico => "ETICO",
                DocumentCategory.ConsentimientoInformado => "LOPD",
                DocumentCategory.CesionDerechos => "SNDI",
                DocumentCategory.MatrizIndicadoresCaces => "CACES",
                DocumentCategory.ConvenioMarco => "CONV",
                DocumentCategory.CertificadoParticipacion => "CERT",
                DocumentCategory.ReporteDistributivoCruce => "DISTR",
                DocumentCategory.ReporteAnaliticas => "ANLT",
                _ => "DOC"
            };

            var guid = Guid.NewGuid().ToString("N")[..8].ToUpper();
            return $"DIITRA-{categoryPrefix}-{DateTime.Now.Year}-{guid}";
        }
        
        private static string CalculateHash(byte[] content)
        {
            using var sha256 = SHA256.Create();
            var hash = sha256.ComputeHash(content);
            return Convert.ToHexString(hash).ToLower();
        }
    }
}
