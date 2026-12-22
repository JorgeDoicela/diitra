using System.Text.Json;
using diitra_application.Signatures;
using diitra_domain.Signatures;
using diitra_infrastructure.data.models;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Common.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace diitra_infrastructure.Signatures.Subservices;

public class DiitraInternalSignerSubservice : IDiitraInternalSignerSubservice
{
    private readonly DiitraContext _context;
    private readonly SignatureHashService _hashService;
    private readonly SignatureStamper _stamper;
    private readonly IConfiguration _config;
    private readonly IFileStorageService _storageService;
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<DiitraInternalSignerSubservice> _logger;
    private readonly diitra_application.Common.IAppUrlService _appUrlService;

    public DiitraInternalSignerSubservice(
        DiitraContext context,
        SignatureHashService hashService,
        SignatureStamper stamper,
        IConfiguration config,
        IFileStorageService storageService,
        IServiceProvider serviceProvider,
        ILogger<DiitraInternalSignerSubservice> logger,
        diitra_application.Common.IAppUrlService appUrlService)
    {
        _context = context;
        _hashService = hashService;
        _stamper = stamper;
        _config = config;
        _storageService = storageService;
        _serviceProvider = serviceProvider;
        _logger = logger;
        _appUrlService = appUrlService;
    }

    public async Task<SignatureResultDto> SignDocumentAsync(
        int idUsuario,
        string ipAddress,
        string userAgent,
        SignDocumentDto dto)
    {
        // 1. Verificar usuario y re-autenticación opcional (si se proporciona contraseña)
        var user = await _context.Users.FirstOrDefaultAsync(u => u.IdUsuario == idUsuario)
            ?? throw new UnauthorizedAccessException("Usuario no encontrado.");

        var skipAuth = _config.GetValue<bool>("Firma:SkipCertificateValidation");
        if (skipAuth)
        {
            var env = _config["ASPNETCORE_ENVIRONMENT"] ?? _config["Environment"] ?? "Production";
            if (!env.Equals("Development", StringComparison.OrdinalIgnoreCase))
            {
                _logger.LogError("[DIITRA Firma] CRÍTICO: Firma:SkipCertificateValidation=true en entorno '{Env}'.", env);
                throw new InvalidOperationException("Configuración de seguridad inválida en producción. Contacte al administrador del sistema.");
            }
            _logger.LogWarning("[DIITRA Firma] ADVERTENCIA: Firma:SkipCertificateValidation=true en entorno Development.");
        }

        // Si se suministra contraseña, validarla formalmente; si se omite, se autoriza por sesión JWT activa.
        if (!skipAuth && !string.IsNullOrWhiteSpace(dto.Password))
        {
            if (string.IsNullOrWhiteSpace(user.Contrasenia))
                throw new UnauthorizedAccessException("El usuario no tiene contraseña configurada.");

            bool isPasswordCorrect = false;
            try
            {
                isPasswordCorrect = BCrypt.Net.BCrypt.Verify(dto.Password, user.Contrasenia);
            }
            catch (BCrypt.Net.SaltParseException)
            {
                if (user.Contrasenia == dto.Password)
                {
                    isPasswordCorrect = true;
                    user.Contrasenia = BCrypt.Net.BCrypt.HashPassword(dto.Password, 11);
                }
            }

            if (!isPasswordCorrect)
            {
                _logger.LogWarning("[DIITRA Firma] Intento de firma fallido — contraseña incorrecta. Usuario {Id}", idUsuario);
                _context.InvAuditAdmin.Add(new InvAuditAdmin
                {
                    IdUsuarioAdmin = idUsuario,
                    IdUsuarioAfectado = idUsuario,
                    Accion = SignatureAuditEvent.SignatureFailed.ToString(),
                    Modulo = "Signatures",
                    Detalle = $"Intento de firma fallido para el documento {dto.DocumentoUuid}: contraseña incorrecta.",
                    IpOrigen = ipAddress,
                    UserAgent = userAgent,
                    Fecha = DateTime.UtcNow
                });
                await _context.SaveChangesAsync();

                throw new UnauthorizedAccessException("Contraseña incorrecta. La firma requiere verificación de identidad.");
            }
        }

        var nombreUsuario = user.Nombre ?? user.IdSigafi ?? "Usuario DIITRA";
        var cedulaUsuario = user.IdSigafi;

        // 2. Verificar que el documento existe y es accesible (buscando por Uuid de Instancia o Uuid de Entidad + TemplateCode)
        var instancia = await _context.DocumentInstances
            .FirstOrDefaultAsync(d => d.Uuid == dto.DocumentoUuid)
            ?? await _context.DocumentInstances
            .FirstOrDefaultAsync(d => d.EntityUuid == dto.DocumentoUuid && (d.TemplateCode == "PROTOCOLO_INVESTIGACION" || d.TemplateCode == "PROTOCOLO_INNOVACION"))
            ?? throw new KeyNotFoundException($"Documento '{dto.DocumentoUuid}' no encontrado.");

        // 3. Verificar que el perfil de firma está configurado
        var perfilCheck = await _context.DocUserSignaturePerfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.IdUsuario == idUsuario);
        if (perfilCheck is null || !perfilCheck.EsConfigurado)
        {
            var failAudit = new InvAuditAdmin
            {
                IdUsuarioAdmin = idUsuario,
                IdUsuarioAfectado = idUsuario,
                Accion = SignatureAuditEvent.SignatureFailed.ToString(),
                Modulo = "Signatures",
                Detalle = $"Intento de firma fallido para el documento {dto.DocumentoUuid}: perfil de firma no configurado.",
                IpOrigen = ipAddress,
                UserAgent = userAgent,
                Fecha = DateTime.UtcNow
            };
            _context.InvAuditAdmin.Add(failAudit);
            await _context.SaveChangesAsync();

            throw new InvalidOperationException("El usuario no tiene un perfil de firma institucional configurado. Configure su cargo y trazo antes de firmar.");
        }

        // 4. Verificar firma existente o permitir re-firma si el proyecto fue devuelto a corrección
        var existingFirmas = await _context.InvDocumentoFirmas
            .Where(f => (f.DocumentoUuid == instancia.Uuid || f.DocumentoUuid == instancia.EntityUuid)
                     && (f.FirmanteId == idUsuario.ToString() || f.FirmanteId == $"USR-{idUsuario}")
                     && f.TipoFirma == "DIITRA"
                     && f.EsValida)
            .ToListAsync();

        if (existingFirmas.Any())
        {
            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == instancia.EntityUuid);
            var stateLower = project?.Estado?.ToLower().Trim() ?? "";
            var isFinalLockedState = stateLower == "enviado" || stateLower == "aprobado" || stateLower == "en ejecución" || stateLower == "en ejecucion" || stateLower == "finalizado";
            var isCorrectionMode = !isFinalLockedState || stateLower.Contains("devuelt") || stateLower.Contains("correc") || stateLower.Contains("observac") || stateLower.Contains("edici");

            if (isCorrectionMode)
            {
                foreach (var f in existingFirmas)
                {
                    f.EsValida = false;
                }
                await _context.SaveChangesAsync();
            }
            else
            {
                var failAudit = new InvAuditAdmin
                {
                    IdUsuarioAdmin = idUsuario,
                    IdUsuarioAfectado = idUsuario,
                    Accion = SignatureAuditEvent.SignatureFailed.ToString(),
                    Modulo = "Signatures",
                    Detalle = $"Intento de firma fallido para el documento {dto.DocumentoUuid}: ya existe una firma activa de este usuario.",
                    IpOrigen = ipAddress,
                    UserAgent = userAgent,
                    Fecha = DateTime.UtcNow
                };
                _context.InvAuditAdmin.Add(failAudit);
                await _context.SaveChangesAsync();

                throw new InvalidOperationException("Ya existe una firma DIITRA válida de este usuario en el documento.");
            }
        }

        // 5. Obtener el PDF actual del documento
        var pdfBytes = await GetPdfBytesFromInstanceAsync(instancia);

        // 6. Calcular el hash del PDF
        var docHash = SignatureHashService.ComputeSha256(pdfBytes);
        var firmaCode = SignatureHashService.GenerateFirmaCode();
        var firmadoEn = DateTime.UtcNow;

        // 7. Calcular el HMAC
        var firmanteIdStr = $"USR-{idUsuario}";
        var hmacHash = _hashService.GenerateHmac(
            docHash, firmanteIdStr, firmadoEn, firmaCode);

        // 8. Resolver perfil efectivo vía ISignatureProfileSubservice (SSOT de elegibilidad RBAC de sello oficial)
        var profileSubservice = _serviceProvider.GetService<ISignatureProfileSubservice>();
        var effectiveProfile = profileSubservice != null
            ? await profileSubservice.GetProfileAsync(idUsuario)
            : null;

        string? cargoPerfil = effectiveProfile?.Cargo;
        string? deptoPerfil = effectiveProfile?.Departamento;
        string? rawTipoSello = effectiveProfile?.TipoSello;
        string? firmaImagenB64 = effectiveProfile?.FirmaImagenB64;

        if (effectiveProfile == null)
        {
            var perfil = await _context.DocUserSignaturePerfiles
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.IdUsuario == idUsuario);

            cargoPerfil = perfil?.Cargo;
            deptoPerfil = perfil?.Departamento;
            rawTipoSello = perfil?.TipoSello;
            firmaImagenB64 = await GetFirmaBase64Async(perfil?.FirmaImagenB64);
        }

        var estiloSello = SignatureStamper.ResolveEffectiveStampStyle(
            rawTipoSello,
            dto.RolFirmante,
            !string.IsNullOrWhiteSpace(firmaImagenB64));

        // 9. Estampar firmas válidas previas de otros roles (cascada) y luego la firma actual en el PDF
        var verificationUrl = _appUrlService.BuildFrontendUrl($"/verificacion/{firmaCode}");

        var pdfBaseConPrevias = await ReapplyPreviousValidSignaturesAsync(instancia.Uuid, pdfBytes);

        var pdfFirmado = _stamper.StampSignatureBlock(
            pdfBytes: pdfBaseConPrevias,
            nombreFirmante: nombreUsuario,
            cedula: cedulaUsuario,
            cargo: cargoPerfil ?? dto.RolFirmante,
            departamento: deptoPerfil,
            rolEnDocumento: dto.RolFirmante,
            firmaCode: firmaCode,
            firmaImagenB64: firmaImagenB64,
            verificationUrl: verificationUrl,
            firmadoEn: firmadoEn,
            estiloSello: estiloSello);

        // 10. Iniciar transacción explícita de EF Core
        using var transaction = await _context.Database.BeginTransactionAsync();
        string? pdfPath = null;

        try
        {
            // 11. Guardar el PDF firmado físicamente
            pdfPath = await SaveSignedPdfAsync(pdfFirmado, dto.DocumentoUuid, firmaCode);

            // 12. Actualizar la instancia del documento firmado
            instancia.Finalize(pdfPath: pdfPath, hash: docHash, traceabilityCode: firmaCode);

            // 13. Persistir el registro de firma
            var snapshotJson = JsonSerializer.Serialize(new
            {
                nombre = nombreUsuario,
                cedula = cedulaUsuario,
                cargo = cargoPerfil,
                departamento = deptoPerfil,
                rol = dto.RolFirmante,
                metodo = "DIITRA_BASIC_V1",
                tipo_sello = estiloSello,
            });

            var registroFirma = new InvDocumentoFirma
            {
                Uuid = Guid.NewGuid().ToString(),
                DocumentoUuid = instancia.Uuid,
                FirmanteId = firmanteIdStr,
                FirmanteRol = dto.RolFirmante ?? "Firmante",
                FechaFirma = firmadoEn,
                TipoFirma = "DIITRA",
                FirmaCode = firmaCode,
                HmacHash = hmacHash,
                DocHash = docHash,
                IpAddress = ipAddress,
                UserAgent = userAgent,
                FirmaMetadata = snapshotJson,
                ArchivoPdfFirmado = pdfPath,
                EsValida = true,
            };

            _context.InvDocumentoFirmas.Add(registroFirma);

            // Auditoría LOPDP
            var successAudit = new InvLopdpAuditoriaDatos
            {
                Uuid = Guid.NewGuid(),
                IdUsuarioActor = idUsuario,
                IdUsuarioAfectado = idUsuario,
                TablaAfectada = "doc_documentos_firmas",
                ColumnaAfectada = "firma_code",
                Operacion = "ESCRITURA",
                Motivo = $"Firma de documento exitosa. Código: {firmaCode}.",
                IpDireccion = ipAddress,
                UserAgent = userAgent,
                FechaAcceso = DateTime.UtcNow
            };
            _context.InvLopdpAuditoriaDatos.Add(successAudit);

            // Persistir cambios de la instancia y firma antes de evaluar transiciones de workflow en la base de datos
            await _context.SaveChangesAsync();

            // Transición de Estado de Workflow (Requiere envío conjunto de Protocolo y Plan de Aprendizaje)
            if (instancia.TemplateCode == "PROTOCOLO_INVESTIGACION" || instancia.TemplateCode == "PROTOCOLO_INNOVACION" || instancia.TemplateCode == "PLAN_APRENDIZAJE")
            {
                var isProtocolo = instancia.TemplateCode == "PROTOCOLO_INVESTIGACION" || instancia.TemplateCode == "PROTOCOLO_INNOVACION";
                var isPlan = instancia.TemplateCode == "PLAN_APRENDIZAJE";

                bool hasSignedProtocolo = isProtocolo || await _context.DocumentInstances.AnyAsync(d =>
                    d.EntityUuid == instancia.EntityUuid &&
                    (d.TemplateCode == "PROTOCOLO_INVESTIGACION" || d.TemplateCode == "PROTOCOLO_INNOVACION") &&
                    (d.State == DocumentState.Signed || !string.IsNullOrEmpty(d.FinalPdfPath)));

                bool hasSignedPlan = isPlan || await _context.DocumentInstances.AnyAsync(d =>
                    d.EntityUuid == instancia.EntityUuid &&
                    d.TemplateCode == "PLAN_APRENDIZAJE" &&
                    (d.State == DocumentState.Signed || !string.IsNullOrEmpty(d.FinalPdfPath)));

                if (hasSignedProtocolo && hasSignedPlan)
                {
                    var workflowService = _serviceProvider.GetRequiredService<Diitra.Application.Research.IWorkflowEngineService>();
                    await workflowService.TransicionarEstadoAsync(instancia.EntityUuid, "Enviado", 1, $"Firma Digital DIITRA de Protocolo y Plan de Aprendizaje - Hash: {docHash}");
                }
                else
                {
                    _logger.LogInformation(
                        "[DIITRA Firma] Documento {TemplateCode} firmado para el proyecto {EntityUuid}. Esperando firma del instrumento restante para habilitar revisión del Administrador.",
                        instancia.TemplateCode, instancia.EntityUuid);
                }
            }
            else if (instancia.TemplateCode == "INFORME_FINAL_INVESTIGACION" || instancia.TemplateCode == "INFORME_FINAL_INNOVACION")
            {
                var notifService = _serviceProvider.GetRequiredService<diitra_application.Common.Notifications.INotificationService>();
                var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == instancia.EntityUuid);
                if (project != null)
                {
                    project.FechaLimiteSubsanacionFinal = null;

                    var trazabilidad = new InvTrazabilidadProyecto
                    {
                        Uuid = Guid.NewGuid().ToString(),
                        IdProyecto = project.IdProyecto,
                        IdUsuario = idUsuario,
                        EstadoAnterior = project.Estado,
                        EstadoNuevo = project.Estado,
                        Observacion = $"Firma y postulación del Informe Final para revisión y dictamen institucional de cierre (Código: {firmaCode})",
                        FechaTransicion = DateTime.UtcNow
                    };
                    _context.InvTrazabilidadProyectos.Add(trazabilidad);

                    await notifService.NotifyByRoleCodesAsync(
                        "Informe Final Postulado",
                        $"El Director del proyecto '{project.Titulo}' ha firmado el Informe Final. Requiere revisión técnica y dictamen institucional de cierre.",
                        new[] { diitra_domain.Identity.Enums.RbacRoles.Admin },
                        $"/investigacion/mis-proyectos/workspace/protocolo-investigacion/{project.Uuid}"
                    );
                }
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            if (!string.IsNullOrEmpty(pdfPath))
            {
                try
                {
                    await _storageService.DeleteFileAsync(pdfPath);
                }
                catch (Exception deleteEx)
                {
                    _logger.LogError(deleteEx, "[DIITRA Firma] No se pudo limpiar el PDF huérfano en {Path} tras error en transacción", pdfPath);
                }
            }
            _logger.LogError(ex, "[DIITRA Firma] Error durante el proceso de firma del documento {DocUuid}", dto.DocumentoUuid);
            throw;
        }

        _logger.LogInformation(
            "[DIITRA Firma] Documento {DocUuid} firmado. Código: {Code} | Usuario: {UserId} | Hash: {Hash}",
            dto.DocumentoUuid, firmaCode, idUsuario, docHash[..16] + "…");

        return new SignatureResultDto
        {
            FirmaCode = firmaCode,
            HmacHash = hmacHash,
            DocHash = docHash,
            FirmadoEn = firmadoEn,
            VerificationUrl = verificationUrl,
        };
    }

    private async Task<byte[]> ReapplyPreviousValidSignaturesAsync(string instanciaUuid, byte[] basePdfBytes)
    {
        var previousFirmas = await _context.InvDocumentoFirmas
            .AsNoTracking()
            .Where(f => f.DocumentoUuid == instanciaUuid && f.EsValida)
            .OrderBy(f => f.FechaFirma)
            .ToListAsync();

        if (previousFirmas.Count == 0)
            return basePdfBytes;

        var currentBytes = basePdfBytes;
        var profileSubservice = _serviceProvider.GetService<ISignatureProfileSubservice>();

        foreach (var prev in previousFirmas)
        {
            string nombre = prev.FirmanteId;
            string? cedula = null;
            string? cargo = prev.FirmanteRol;
            string? departamento = null;
            string estiloSello = "completo";
            bool hasTipoSelloInMetadata = false;

            if (!string.IsNullOrWhiteSpace(prev.FirmaMetadata))
            {
                try
                {
                    using var meta = JsonDocument.Parse(prev.FirmaMetadata);
                    if (meta.RootElement.TryGetProperty("nombre", out var n) && !string.IsNullOrWhiteSpace(n.GetString()))
                        nombre = n.GetString()!;
                    if (meta.RootElement.TryGetProperty("cedula", out var c))
                        cedula = c.GetString();
                    if (meta.RootElement.TryGetProperty("cargo", out var cg) && !string.IsNullOrWhiteSpace(cg.GetString()))
                        cargo = cg.GetString();
                    if (meta.RootElement.TryGetProperty("departamento", out var dp))
                        departamento = dp.GetString();
                    if (meta.RootElement.TryGetProperty("tipo_sello", out var ts) && !string.IsNullOrWhiteSpace(ts.GetString()))
                    {
                        estiloSello = ts.GetString()!;
                        hasTipoSelloInMetadata = true;
                    }
                }
                catch (JsonException)
                {
                    // Metadatos legados no JSON: continuar con fallback
                }
            }

            string? firmaImagenB64 = null;
            int prevUid = 0;
            if (prev.FirmanteId.StartsWith("USR-", StringComparison.OrdinalIgnoreCase))
            {
                if (!int.TryParse(prev.FirmanteId[4..], out prevUid))
                    prevUid = 0;
            }
            else if (!int.TryParse(prev.FirmanteId, out prevUid))
            {
                prevUid = 0;
            }

            if (prevUid > 0 && profileSubservice != null)
            {
                var prevProfile = await profileSubservice.GetProfileAsync(prevUid);
                if (prevProfile != null)
                {
                    firmaImagenB64 = prevProfile.FirmaImagenB64;
                    if (!hasTipoSelloInMetadata && !string.IsNullOrWhiteSpace(prevProfile.TipoSello))
                        estiloSello = prevProfile.TipoSello;
                    cargo ??= prevProfile.Cargo;
                    departamento ??= prevProfile.Departamento;
                }
            }

            var prevCode = prev.FirmaCode ?? string.Empty;
            var prevVerifyUrl = _appUrlService.BuildFrontendUrl($"/verificacion/{prevCode}");

            currentBytes = _stamper.StampSignatureBlock(
                pdfBytes: currentBytes,
                nombreFirmante: nombre,
                cedula: cedula,
                cargo: cargo,
                departamento: departamento,
                rolEnDocumento: prev.FirmanteRol,
                firmaCode: prevCode,
                firmaImagenB64: firmaImagenB64,
                verificationUrl: prevVerifyUrl,
                firmadoEn: prev.FechaFirma,
                estiloSello: estiloSello);
        }

        return currentBytes;
    }

    private async Task<byte[]> GetPdfBytesFromInstanceAsync(Diitra.Domain.Common.Documents.DocumentInstance instancia)
    {
        var dataOrchestrator = _serviceProvider.GetRequiredService<Diitra.Application.Common.Documents.IDocumentDataOrchestrator>();
        var documentEngine = _serviceProvider.GetRequiredService<Diitra.Application.Common.Documents.IDocumentEngine>();

        var docRequest = await dataOrchestrator.PrepareRequestAsync(instancia.Uuid, "sistema", forceDraftMode: false);
        var buildResult = await documentEngine.GenerateAsync(docRequest);

        return buildResult.PdfBytes;
    }

    private async Task<string> SaveSignedPdfAsync(byte[] pdfBytes, string documentoUuid, string firmaCode)
    {
        var fileName = $"{documentoUuid}_{firmaCode}.pdf";
        return await _storageService.SaveFileAsync(fileName, pdfBytes, "firmas");
    }

    private async Task<string?> GetFirmaBase64Async(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return null;
        try
        {
            if (path.StartsWith("data:image/") || path.Length > 512)
            {
                return path;
            }

            var bytes = await _storageService.GetFileAsync(path);
            return $"data:image/png;base64,{Convert.ToBase64String(bytes)}";
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "[DIITRA Firma] No se pudo leer el archivo de firma desde {Path}", path);
            return null;
        }
    }
}
