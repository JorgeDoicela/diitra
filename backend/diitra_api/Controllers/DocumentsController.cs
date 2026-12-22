using Microsoft.AspNetCore.Mvc;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;
using System.Linq;

namespace diitra_api.Controllers
{
    /// <summary>
    /// NÚCLEO DIITRA BUILDER - CONTROLADOR UNIVERSAL DE DOCUMENTACIÓN
    /// -------------------------------------------------------------------------
    /// ARQUITECTURA PROFESIONAL: Este controlador implementa el patrón "Agnostic Document Engine".
    /// No debe contener lógica de negocio específica de ninguna entidad (Proyectos, Actas, etc).
    /// 
    /// GUÍA PARA FUTUROS DOCUMENTOS:
    /// 1. Crear la plantilla HTML en BD (vía Seed o UI Administrativa).
    /// 2. Definir el DTO de datos en el Frontend.
    /// 3. Invocar este endpoint 'render' pasando el TemplateCode.
    /// 4. El motor Scriban inyectará las propiedades del JSON directamente en el HTML.
    /// </summary>
    [ApiController]
    [Route("api/documents")]
    public class DocumentsController : ControllerBase
    {
        private readonly IDocumentEngine _documentEngine;
        private readonly ILogger<DocumentsController> _logger;

        public DocumentsController(IDocumentEngine documentEngine, ILogger<DocumentsController> logger)
        {
            _documentEngine = documentEngine;
            _logger = logger;
        }

        private bool IsCurrentUserSuperAdmin()
        {
            if (User?.Identity == null || !User.Identity.IsAuthenticated)
                return false;

            return User.FindFirst("es_super_admin")?.Value == "true"
                || User.FindFirst("es_superadmin")?.Value == "true";
        }

        /// <summary>
        /// RENDERIZADO UNIVERSAL (Punto de entrada único para digitalización masiva)
        /// -------------------------------------------------------------------------
        /// Recibe cualquier objeto JSON y lo plasma en el PDF oficial del ISTPET.
        /// Soporta: Modo Borrador (Marca de agua) y Modo Doble Ciego (Anonimización).
        /// </summary>
        [HttpPost("render")]
        public async Task<IActionResult> Render([FromBody] JsonElement rawData, [FromQuery] string templateCode, [FromQuery] bool isDraft = true, [FromQuery] bool isBlind = false)
        {
            try 
            {
                _logger.LogInformation("[DIITRA CORE] Solicitud de renderizado universal para plantilla: {Code}", templateCode);

                // Control de privilegios institucionales:
                // Solo Super Administradores (o revisores autorizados en evaluación técnica) pueden emitir vistas sin marca de agua o en modo ciego ad-hoc.
                var isSuperAdmin = IsCurrentUserSuperAdmin();
                if (!isSuperAdmin)
                {
                    var isRevisor = User.FindAll(ClaimTypes.Role)
                        .Select(c => c.Value)
                        .Union(User.FindAll("roles").Select(c => c.Value))
                        .Any(r => r.Contains("REVISOR", System.StringComparison.OrdinalIgnoreCase));

                    if (!isRevisor)
                    {
                        isDraft = true;
                        isBlind = false;
                    }
                }

                // IMPORTANTE: Scriban procesa mejor objetos anónimos o Dictionaries. 
                // JsonSerializer deserializa el rawText a una estructura dinámica compatible.
                var data = JsonSerializer.Deserialize<object>(rawData.GetRawText()) ?? new { };

                var request = new DocumentRequest
                {
                    TemplateCode = templateCode,
                    Data = data,
                    IsDraftMode = isDraft,
                    IsBlindMode = isBlind,
                    RequestedBy = User.Identity?.Name ?? "Sistema DIITRA (Universal Render)"
                };

                var result = await _documentEngine.GenerateAsync(request);
                var currentBytes = result.PdfBytes;

                if (!isDraft)
                {
                    string? docUuid = null;
                    if ((rawData.TryGetProperty("uuid", out var u) || rawData.TryGetProperty("Uuid", out u)) && u.ValueKind == JsonValueKind.String)
                        docUuid = u.GetString();
                    if (string.IsNullOrEmpty(docUuid) && (rawData.TryGetProperty("entityUuid", out var eu) || rawData.TryGetProperty("EntityUuid", out eu) || rawData.TryGetProperty("entity_uuid", out eu)) && eu.ValueKind == JsonValueKind.String)
                        docUuid = eu.GetString();

                    if (!string.IsNullOrEmpty(docUuid))
                    {
                        var signatureService = HttpContext.RequestServices.GetService<diitra_application.Signatures.IDiitraSignatureService>();
                        var stamper = HttpContext.RequestServices.GetService<diitra_infrastructure.Signatures.SignatureStamper>();
                        var appUrlService = HttpContext.RequestServices.GetService<diitra_application.Common.IAppUrlService>();

                        if (signatureService != null && stamper != null && appUrlService != null)
                        {
                            var firmas = await signatureService.GetByDocumentAsync(docUuid);
                            var firmasValidas = firmas
                                .Where(f => f.Estado == diitra_domain.Signatures.SignatureState.Valid)
                                .OrderBy(f => f.FechaFirma)
                                .ToList();

                            var sigProfileSub = HttpContext.RequestServices.GetService<diitra_infrastructure.Signatures.Subservices.ISignatureProfileSubservice>();
                            var dbCtx = HttpContext.RequestServices.GetService<diitra_infrastructure.data.models.DiitraContext>();

                            foreach (var firma in firmasValidas)
                            {
                                string estiloSello = "completo";
                                bool hasTipoSelloInMetadata = false;
                                string? firmaImagenB64 = null;
                                string? cargoFirmante = null;
                                string? deptoFirmante = null;

                                var dbFirma = dbCtx != null
                                    ? await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.FirstOrDefaultAsync(
                                        Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.AsNoTracking(dbCtx.InvDocumentoFirmas),
                                        df => df.FirmaCode == firma.FirmaCode)
                                    : null;

                                if (dbFirma != null && !string.IsNullOrEmpty(dbFirma.FirmaMetadata))
                                {
                                    try
                                    {
                                        using var mDoc = JsonDocument.Parse(dbFirma.FirmaMetadata);
                                        if (mDoc.RootElement.TryGetProperty("tipo_sello", out var ts) && !string.IsNullOrWhiteSpace(ts.GetString()))
                                        {
                                            estiloSello = ts.GetString()!;
                                            hasTipoSelloInMetadata = true;
                                        }
                                        if (mDoc.RootElement.TryGetProperty("cargo", out var cg))
                                            cargoFirmante = cg.GetString();
                                        if (mDoc.RootElement.TryGetProperty("departamento", out var dp))
                                            deptoFirmante = dp.GetString();
                                    }
                                    catch (JsonException)
                                    {
                                        // Metadatos legados no JSON: continuar con fallback de perfil
                                    }
                                }

                                int uid = 0;
                                if (dbFirma?.FirmanteId?.StartsWith("USR-") == true)
                                {
                                    if (!int.TryParse(dbFirma.FirmanteId[4..], out uid))
                                        uid = 0;
                                }
                                else if (!string.IsNullOrEmpty(dbFirma?.FirmanteId) && !int.TryParse(dbFirma.FirmanteId, out uid))
                                {
                                    uid = 0;
                                }

                                if (uid > 0 && sigProfileSub != null)
                                {
                                    var pDto = await sigProfileSub.GetProfileAsync(uid);
                                    if (pDto != null)
                                    {
                                        firmaImagenB64 = pDto.FirmaImagenB64;
                                        if (!hasTipoSelloInMetadata || string.IsNullOrWhiteSpace(estiloSello))
                                            estiloSello = pDto.TipoSello ?? estiloSello;
                                        cargoFirmante ??= pDto.Cargo;
                                        deptoFirmante ??= pDto.Departamento;
                                    }
                                }

                                cargoFirmante ??= firma.FirmanteRol;
                                var verificationUrl = appUrlService.BuildFrontendUrl($"/verificacion/{firma.FirmaCode}");

                                currentBytes = stamper.StampSignatureBlock(
                                    pdfBytes: currentBytes,
                                    nombreFirmante: firma.FirmanteNombre,
                                    cedula: null,
                                    cargo: cargoFirmante,
                                    departamento: deptoFirmante,
                                    rolEnDocumento: firma.FirmanteRol,
                                    firmaCode: firma.FirmaCode,
                                    firmaImagenB64: firmaImagenB64,
                                    verificationUrl: verificationUrl,
                                    firmadoEn: firma.FechaFirma,
                                    estiloSello: estiloSello);
                            }
                        }
                    }
                }

                return File(currentBytes, "application/pdf", result.FileName);
            }
            catch (System.Exception ex)
            {
                _logger.LogError(ex, "[DIITRA CORE] Error crítico en renderizado universal");
                return BadRequest(new { error = ex.Message });
            }
        }

        /// <summary>
        /// Obtiene la lista de plantillas disponibles en el catálogo institucional.
        /// </summary>
        [HttpGet("templates")]
        public async Task<IActionResult> GetTemplates()
        {
            var templates = await _documentEngine.GetAvailableTemplatesAsync();
            return Ok(templates);
        }

        /// <summary>
        /// VALIDADOR PÚBLICO DE TRAZABILIDAD E INTEGRIDAD DE DOCUMENTOS (CACES Compliance)
        /// -------------------------------------------------------------------------
        /// Permite a cualquier persona u organismo externo (CACES) verificar la validez 
        /// y autenticidad de un documento mediante su código de trazabilidad único.
        /// </summary>
        [HttpGet("verify/{code}")]
        [AllowAnonymous]
        public async Task<IActionResult> Verify(
            string code, 
            [FromServices] IDocumentAuditRepository auditRepository, 
            [FromServices] IDocumentTemplateRepository templateRepository,
            [FromServices] diitra_infrastructure.data.models.DiitraContext context,
            System.Threading.CancellationToken ct)
        {
            _logger.LogInformation("[DIITRA CORE] Solicitud de verificación pública de trazabilidad para código: {Code}", code);

            if (string.IsNullOrWhiteSpace(code))
            {
                return BadRequest(new { error = "El código de verificación es requerido." });
            }

            code = code.Trim();

            // 1. Intentar buscar por código de trazabilidad del documento original
            var auditEntry = await auditRepository.FindByTraceabilityCodeAsync(code, ct);
            
            // 1.1 Si no está en auditEntry, buscar en instancias de documentos emitidos (Certificados / DocumentInstances)
            DocumentInstance? docInstance = null;
            if (auditEntry == null)
            {
                docInstance = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.FirstOrDefaultAsync(
                    context.DocumentInstances, d => d.TraceabilityCode == code || d.Uuid == code, ct);
            }

            // 2. Si no se encuentra, intentar buscar por un código de firma (DFRM-*)
            diitra_infrastructure.data.models.InvDocumentoFirma? firmaBusqueda = null;
            if (auditEntry == null && docInstance == null)
            {
                firmaBusqueda = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.FirstOrDefaultAsync(
                    context.InvDocumentoFirmas, f => f.FirmaCode == code, ct);

                if (firmaBusqueda != null && !string.IsNullOrWhiteSpace(firmaBusqueda.DocumentoUuid))
                {
                    auditEntry = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.FirstOrDefaultAsync(
                        context.DocumentAuditEntries, e => e.EntityUuid == firmaBusqueda.DocumentoUuid, ct);
                }
            }

            if (auditEntry == null && docInstance == null && firmaBusqueda == null)
            {
                return NotFound(new { error = "El código de trazabilidad o firma no es válido, o el documento no ha sido emitido oficialmente." });
            }

            string templateName = "Documento Oficial DIITRA";
            string templateCodeFound = auditEntry?.TemplateCode ?? docInstance?.TemplateCode ?? "DFRM-VERIFY";

            try 
            {
                var template = await templateRepository.FindByCodeAsync(templateCodeFound, ct);
                if (template != null)
                {
                    templateName = template.Name;
                }
                else if (docInstance != null && !string.IsNullOrWhiteSpace(docInstance.Title))
                {
                    templateName = docInstance.Title;
                }
            }
            catch (System.Exception ex)
            {
                _logger.LogWarning(ex, "[DIITRA CORE] No se pudo obtener el nombre de la plantilla {Code}", templateCodeFound);
            }

            // 3. Obtener todas las firmas asociadas a este documento ordenadas por fecha (cascada de firmas)
            var firmasDb = new System.Collections.Generic.List<diitra_infrastructure.data.models.InvDocumentoFirma>();
            var docUuidsToSearch = new[]
                {
                    auditEntry?.EntityUuid,
                    docInstance?.Uuid,
                    docInstance?.EntityUuid,
                    firmaBusqueda?.DocumentoUuid
                }
                .Where(u => !string.IsNullOrWhiteSpace(u))
                .Select(u => u!.Trim())
                .Distinct(System.StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (docUuidsToSearch.Count > 0)
            {
                firmasDb = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToListAsync(
                    Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.AsNoTracking(
                        System.Linq.Queryable.OrderBy(
                            System.Linq.Queryable.Where(context.InvDocumentoFirmas, f => f.DocumentoUuid != null && docUuidsToSearch.Contains(f.DocumentoUuid)),
                            f => f.FechaFirma
                        )
                    ),
                    ct
                );
            }

            if (firmasDb.Count == 0 && firmaBusqueda != null)
            {
                firmasDb.Add(firmaBusqueda);
            }

            var firmasList = firmasDb
                .GroupBy(f => f.FirmaCode ?? f.IdFirma.ToString(), System.StringComparer.OrdinalIgnoreCase)
                .Select(g => g.First())
                .Select(f =>
                {
                    string firmanteNombre = f.FirmanteId;
                    try
                    {
                        using var doc = JsonDocument.Parse(f.FirmaMetadata ?? "{}");
                        firmanteNombre = doc.RootElement.TryGetProperty("nombre", out var n)
                            ? n.GetString() ?? f.FirmanteId
                            : f.FirmanteId;
                    }
                    catch (JsonException)
                    {
                        // Usar FirmanteId si el JSON de metadatos no es válido
                    }

                    return new
                    {
                        FirmaCode = f.FirmaCode,
                        FirmanteNombre = firmanteNombre,
                        FirmanteRol = f.FirmanteRol,
                        FechaFirma = f.FechaFirma,
                        DocHash = f.DocHash,
                        EsValida = f.EsValida,
                        RevocadaEn = f.RevocadaEn,
                        MotivoRevocacion = f.MotivoRevocacion
                    };
                })
                .ToList();

            string generatedBy = auditEntry?.GeneratedBy ?? docInstance?.CreatedBy ?? "Sistema DIITRA";
            if (auditEntry == null && docInstance != null && !string.IsNullOrEmpty(docInstance.DataSnapshotJson))
            {
                try
                {
                    using var snap = JsonDocument.Parse(docInstance.DataSnapshotJson);
                    if (snap.RootElement.TryGetProperty("RecipientName", out var rn) && !string.IsNullOrWhiteSpace(rn.GetString()))
                    {
                        generatedBy = rn.GetString()!;
                    }
                }
                catch { }
            }
            else if (auditEntry == null && firmaBusqueda != null && firmasList.Count > 0)
            {
                generatedBy = firmasList[0].FirmanteNombre;
            }

            return Ok(new
            {
                TemplateCode = templateCodeFound,
                TemplateName = templateName,
                TemplateVersion = auditEntry != null ? auditEntry.TemplateVersion.ToString() : (docInstance?.TemplateVersion.ToString() ?? "1.0"),
                Category = auditEntry != null ? auditEntry.Category.ToString() : "DocumentVerification",
                GeneratedBy = generatedBy,
                GeneratedAt = auditEntry?.GeneratedAt ?? docInstance?.CreatedAt ?? firmaBusqueda?.FechaFirma ?? System.DateTime.UtcNow,
                FileHash = auditEntry?.FileHash ?? docInstance?.FileHash ?? firmaBusqueda?.DocHash ?? "N/A",
                FileName = auditEntry?.FileName ?? (docInstance != null ? $"Certificado_{docInstance.TraceabilityCode ?? docInstance.Uuid}.pdf" : $"Firma_{firmaBusqueda?.FirmaCode}.pdf"),
                Signatures = firmasList
            });
        }
    }
}
