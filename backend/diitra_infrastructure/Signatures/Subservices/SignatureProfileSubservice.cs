using diitra_application.Common.Academic;
using diitra_application.Signatures;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;
using Diitra.Infrastructure.Common.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace diitra_infrastructure.Signatures.Subservices;

public class SignatureProfileSubservice : ISignatureProfileSubservice
{
    private static readonly string[] OfficialStampRoleCodes =
    {
        RbacRoles.Admin,
        "dosier_admin",
        "dosier_vicerrector",
        "dosier_coord_acad",
        "dosier_coord_carrera",
        "admin",
        "administrador"
    };

    private readonly DiitraContext _context;
    private readonly IFileStorageService _storageService;
    private readonly ILogger<SignatureProfileSubservice> _logger;
    private readonly ISigafiDirectoryService _sigafiDirectoryService;

    public SignatureProfileSubservice(
        DiitraContext context,
        IFileStorageService storageService,
        ILogger<SignatureProfileSubservice> logger,
        ISigafiDirectoryService? sigafiDirectoryService = null)
    {
        _context = context;
        _storageService = storageService;
        _logger = logger;
        _sigafiDirectoryService = sigafiDirectoryService ?? new SigafiDirectoryService(context);
    }

    public async Task<UserSignatureProfileDto?> GetProfileAsync(int idUsuario)
    {
        var perfil = await _context.DocUserSignaturePerfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.IdUsuario == idUsuario);

        UserSignatureProfileDto? dto = null;
        bool canUseOfficialStamp = await UserCanUseOfficialStampAsync(idUsuario);

        if (perfil != null && (perfil.EsConfigurado || !string.IsNullOrWhiteSpace(perfil.FirmaImagenB64) || !string.IsNullOrWhiteSpace(perfil.Cargo)))
        {
            dto = await MapToProfileDtoAsync(perfil, canUseOfficialStamp);
            if (!string.IsNullOrWhiteSpace(dto.Cargo) && !string.IsNullOrWhiteSpace(dto.Departamento))
            {
                return dto;
            }
        }

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.IdUsuario == idUsuario);

        if (user == null) return dto;

        string? cargoAuto = dto?.Cargo;
        string? deptoAuto = dto?.Departamento;

        if (user.TablaSigafi == "profesor" && !string.IsNullOrEmpty(user.IdSigafi))
        {
            if (string.IsNullOrWhiteSpace(cargoAuto) || string.IsNullOrWhiteSpace(deptoAuto))
            {
                var primaryContracts = await _sigafiDirectoryService.GetPrimaryContractsAsync(new[] { user.IdSigafi });
                if (primaryContracts.TryGetValue(user.IdSigafi.Trim(), out var contrato))
                {
                    if (string.IsNullOrWhiteSpace(cargoAuto))
                        cargoAuto = contrato.CargoInstituto;

                    if (string.IsNullOrWhiteSpace(deptoAuto))
                        deptoAuto = contrato.Departamento;
                }
            }
        }
        else if (user.TablaSigafi == "alumno" && !string.IsNullOrEmpty(user.IdSigafi))
        {
            if (string.IsNullOrWhiteSpace(cargoAuto))
                cargoAuto = "Estudiante";

            if (string.IsNullOrWhiteSpace(deptoAuto))
            {
                var alumCarrera = await _context.AlumnosCarreras
                    .AsNoTracking()
                    .FirstOrDefaultAsync(ac => ac.IdAlumno == user.IdSigafi);

                if (alumCarrera != null)
                {
                    var carrera = await _context.Carreras
                        .AsNoTracking()
                        .FirstOrDefaultAsync(c => c.IdCarrera == alumCarrera.IdCarrera);

                    deptoAuto = carrera?.Carrera1;
                }
            }
        }

        string? iniciales = dto?.Iniciales;
        if (string.IsNullOrWhiteSpace(iniciales) && !string.IsNullOrWhiteSpace(user.Nombre))
        {
            var parts = user.Nombre.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            iniciales = string.Concat(parts.Take(2).Select(p => char.ToUpper(p[0])));
        }

        return new UserSignatureProfileDto
        {
            IdUsuario = idUsuario,
            EsConfigurado = dto?.EsConfigurado ?? false,
            FirmaImagenB64 = dto?.FirmaImagenB64,
            Iniciales = iniciales,
            Cargo = cargoAuto,
            Departamento = deptoAuto,
            TipoSello = NormalizeTipoSelloForEligibility(
                dto?.TipoSello,
                canUseOfficialStamp,
                !string.IsNullOrWhiteSpace(dto?.FirmaImagenB64)),
            ActualizadoEn = dto?.ActualizadoEn ?? DateTime.UtcNow
        };
    }

    public async Task<UserSignatureProfileDto> UpsertProfileAsync(int idUsuario, UpdateSignatureProfileDto dto)
    {
        const int MaxBase64Length = 307_200; // 300 KB
        string? firmaDataUri = null;

        if (!string.IsNullOrWhiteSpace(dto.FirmaImagenB64))
        {
            var rawB64 = dto.FirmaImagenB64.Contains(',')
                ? dto.FirmaImagenB64.Split(',')[1]
                : dto.FirmaImagenB64;

            if (rawB64.Length > MaxBase64Length)
                throw new ArgumentException(
                    "La imagen de firma excede el tamaño máximo permitido (300 KB). " +
                    "Reduzca la resolución o use la función de recorte antes de guardar.");

            try
            {
                _ = Convert.FromBase64String(rawB64);
                firmaDataUri = $"data:image/png;base64,{rawB64}";
            }
            catch (FormatException ex)
            {
                _logger.LogError(ex, "[DIITRA Firma] Base64 inválido en firma de usuario {IdUsuario}", idUsuario);
                throw new ArgumentException("La imagen de firma no tiene un formato Base64 válido.");
            }
        }

        bool canUseOfficialStamp = await UserCanUseOfficialStampAsync(idUsuario);
        bool hasDocenteRole = await UserHasDocenteRoleAsync(idUsuario);

        string? requestedTipoSello = null;
        if (!string.IsNullOrWhiteSpace(dto.TipoSello))
        {
            var cleanTipo = dto.TipoSello.Trim().ToLowerInvariant();
            requestedTipoSello = cleanTipo switch
            {
                "solo_sello" or "sello_sin_firma" => "solo_sello",
                "sello_y_firma" or "sello_institucional" or "sello_vectorial" or "sello_oficial" => "sello_y_firma",
                "solo_firma" or "firma" or "trazo" => "solo_firma",
                _ => "completo"
            };

            if (!canUseOfficialStamp && SignatureStamper.IsOfficialStampStyle(requestedTipoSello))
            {
                throw new ArgumentException(
                    "El sello oficial institucional está habilitado únicamente para Administración DIITRA y autoridades institucionales.");
            }
        }

        var perfil = await _context.DocUserSignaturePerfiles
            .FirstOrDefaultAsync(p => p.IdUsuario == idUsuario);

        bool isNew = perfil is null;

        if (isNew)
        {
            perfil = new DocUserSignaturePerfil
            {
                Uuid = Guid.NewGuid().ToString(),
                IdUsuario = idUsuario,
                CreadoEn = DateTime.UtcNow,
            };
            _context.DocUserSignaturePerfiles.Add(perfil);
        }

        if (!isNew && firmaDataUri != null && !string.IsNullOrWhiteSpace(perfil!.FirmaImagenB64)
            && !perfil.FirmaImagenB64.StartsWith("data:image/")
            && perfil.FirmaImagenB64.Length <= 512)
        {
            try
            {
                await _storageService.DeleteFileAsync(perfil.FirmaImagenB64);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "[DIITRA Firma] No se pudo eliminar la firma antigua en {Path}", perfil.FirmaImagenB64);
            }
        }

        var finalFirmaValue = firmaDataUri ?? perfil!.FirmaImagenB64;
        perfil!.FirmaImagenB64 = finalFirmaValue;
        perfil.Iniciales = dto.Iniciales?.Trim().ToUpper();
        perfil.Cargo = dto.Cargo?.Trim();
        perfil.Departamento = dto.Departamento?.Trim();

        if (requestedTipoSello != null)
        {
            perfil.TipoSello = requestedTipoSello;
        }
        else if (!canUseOfficialStamp && SignatureStamper.IsOfficialStampStyle(perfil.TipoSello))
        {
            perfil.TipoSello = "solo_firma";
        }

        if (perfil.TipoSello == "solo_sello" && hasDocenteRole && string.IsNullOrWhiteSpace(finalFirmaValue))
        {
            throw new ArgumentException(
                "Como también posee rol Docente Investigador, debe registrar su firma personal para poder firmar sus propios proyectos.");
        }

        bool firmaRequerida = perfil.TipoSello != "solo_sello" || hasDocenteRole;
        perfil.EsConfigurado = !string.IsNullOrWhiteSpace(dto.Cargo)
                              && !string.IsNullOrWhiteSpace(dto.Departamento)
                              && (!firmaRequerida || !string.IsNullOrWhiteSpace(finalFirmaValue));
        perfil.ActualizadoEn = DateTime.UtcNow;

        var audit = new InvLopdpAuditoriaDatos
        {
            Uuid = Guid.NewGuid(),
            IdUsuarioActor = idUsuario,
            IdUsuarioAfectado = idUsuario,
            TablaAfectada = "doc_user_signature_profiles",
            ColumnaAfectada = "firma_imagen_b64",
            Operacion = "ESCRITURA",
            Motivo = isNew ? "Creación de perfil de firma institucional." : "Actualización de perfil de firma institucional.",
            FechaAcceso = DateTime.UtcNow
        };
        _context.InvLopdpAuditoriaDatos.Add(audit);

        await _context.SaveChangesAsync();

        _logger.LogInformation("[DIITRA Firma] Perfil de firma actualizado para usuario {Id} (tipo_sello={TipoSello})", idUsuario, perfil.TipoSello);
        return await MapToProfileDtoAsync(perfil, canUseOfficialStamp);
    }

    private async Task<bool> UserCanUseOfficialStampAsync(int idUsuario)
    {
        return await _context.Users
            .AsNoTracking()
            .Where(u => u.IdUsuario == idUsuario)
            .AnyAsync(u =>
                u.Administrador ||
                u.UserRoles.Any(ur =>
                    (ur.EsActivo ?? true) &&
                    ur.Role != null &&
                    OfficialStampRoleCodes.Contains(ur.Role.CodigoRol.ToLower())));
    }

    private async Task<bool> UserHasDocenteRoleAsync(int idUsuario)
    {
        return await _context.Users
            .AsNoTracking()
            .Where(u => u.IdUsuario == idUsuario)
            .AnyAsync(u => u.UserRoles.Any(ur =>
                (ur.EsActivo ?? true) &&
                ur.Role != null &&
                string.Equals(ur.Role.CodigoRol, RbacRoles.Docente, StringComparison.OrdinalIgnoreCase)));
    }

    private static string NormalizeTipoSelloForEligibility(string? rawTipo, bool canUseOfficialStamp, bool hasFirma)
    {
        var tipo = string.IsNullOrWhiteSpace(rawTipo) ? "completo" : rawTipo.Trim();
        if (!canUseOfficialStamp && SignatureStamper.IsOfficialStampStyle(tipo))
        {
            return hasFirma ? "solo_firma" : "completo";
        }
        return tipo;
    }

    private async Task<UserSignatureProfileDto> MapToProfileDtoAsync(DocUserSignaturePerfil p, bool canUseOfficialStamp)
    {
        var firmaB64 = await GetFirmaBase64Async(p.FirmaImagenB64);
        return new UserSignatureProfileDto
        {
            IdUsuario = p.IdUsuario,
            EsConfigurado = p.EsConfigurado,
            FirmaImagenB64 = firmaB64,
            Iniciales = p.Iniciales,
            Cargo = p.Cargo,
            Departamento = p.Departamento,
            TipoSello = NormalizeTipoSelloForEligibility(p.TipoSello, canUseOfficialStamp, !string.IsNullOrWhiteSpace(firmaB64)),
            ActualizadoEn = p.ActualizadoEn,
        };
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
