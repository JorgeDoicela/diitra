using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using diitra_application.Security;
using diitra_application.Security.DTOs;
using diitra_infrastructure.data.models;
using diitra_application.Common.Notifications;

namespace diitra_infrastructure.Security;

public class LopdpService : ILopdpService
{
    private readonly DiitraContext _context;
    private readonly ILogger<LopdpService> _logger;
    private readonly INotificationService _notificationService;
    private static readonly SemaphoreSlim _semaphore = new SemaphoreSlim(1, 1);

    public LopdpService(DiitraContext context, INotificationService notificationService, ILogger<LopdpService> logger)
    {
        _context = context;
        _notificationService = notificationService;
        _logger = logger;
    }

    public async Task<TerminoVigenteDto?> GetTerminoVigenteAsync()
    {
        try
        {
            var termino = await _context.PdTerminosCondiciones
                .AsNoTracking()
                .Where(t => t.EsVigente == 1)
                .OrderByDescending(t => t.IdTermino)
                .FirstOrDefaultAsync()
                ?? await _context.PdTerminosCondiciones
                    .AsNoTracking()
                    .OrderByDescending(t => t.IdTermino)
                    .FirstOrDefaultAsync();

            if (termino == null) return null;

            return new TerminoVigenteDto
            {
                IdTermino = termino.IdTermino,
                VersionTermino = termino.VersionTermino ?? "1.0",
                Contenido = termino.Contenido,
                FechaPublicacion = termino.FechaPublicacion,
                EsVigente = termino.EsVigente == 1
            };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error al obtener término vigente de LOPDP desde pd_terminos_condiciones");
            return null;
        }
    }

    public async Task RegistrarConsentimientoAsync(int idUsuario, string versionPolitica, string? ip, string? userAgent)
    {
        await _semaphore.WaitAsync();
        try
        {
            var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IdUsuario == idUsuario);
            var idSigafi = user?.IdSigafi?.Trim() ?? idUsuario.ToString();

            var termino = await _context.PdTerminosCondiciones
                .AsNoTracking()
                .Where(t => t.EsVigente == 1)
                .OrderByDescending(t => t.IdTermino)
                .FirstOrDefaultAsync();
            var idTermino = termino?.IdTermino ?? 1;

            var yaAceptoEnSigafi = await _context.PdAceptacionesUsuarios
                .AnyAsync(a => a.IdUsuario == idSigafi && a.IdTermino == idTermino && a.Sistema == "DIITRA");

            if (!yaAceptoEnSigafi)
            {
                _context.PdAceptacionesUsuarios.Add(new PdAceptacionUsuario
                {
                    IdUsuario = idSigafi,
                    IdTermino = idTermino,
                    Sistema = "DIITRA",
                    FechaRegistro = DateTime.Now,
                    IpOrigen = ip,
                    Dispositivo = userAgent != null && userAgent.Length > 200 ? userAgent[..200] : userAgent
                });
            }

            // Si es consentimiento para LOPDP general o firma electrónica, actualizamos la tabla de metadata del usuario
            if (versionPolitica.Equals("LOPDP_GENERAL", StringComparison.OrdinalIgnoreCase) ||
                versionPolitica.Equals("FIRMA_ELECTRONICA", StringComparison.OrdinalIgnoreCase) ||
                versionPolitica.Equals("FIRMA", StringComparison.OrdinalIgnoreCase))
            {
                var metadata = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == idUsuario);
                if (metadata == null)
                {
                    metadata = new InvUsuarioMetadata
                    {
                        IdUsuario = idUsuario,
                        Uuid = Guid.NewGuid(),
                        Version = 1
                    };
                    _context.InvUsuariosMetadata.Add(metadata);
                }

                metadata.AceptoTerminosFirma = true;
                metadata.FechaConsentimientoFirma = DateTime.Now;
                metadata.Version++;
            }

            await _context.SaveChangesAsync();
            _logger.LogInformation("Consentimiento LOPDP registrado para Usuario={IdUsuario} (IdSigafi={IdSigafi}) en pd_aceptaciones_usuarios", idUsuario, idSigafi);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error registrando consentimiento LOPDP para Usuario={IdUsuario}", idUsuario);
            throw;
        }
        finally
        {
            _semaphore.Release();
        }
    }


    public async Task<List<ConsentimientoResponse>> GetAllConsentimientosAsync()
    {
        try
        {
            var usersMap = await _context.Users.AsNoTracking()
                .Where(u => u.IdSigafi != null)
                .Select(u => new { u.IdUsuario, IdSigafi = u.IdSigafi!.Trim(), u.Nombre })
                .GroupBy(u => u.IdSigafi)
                .ToDictionaryAsync(g => g.Key, g => g.First());

            var query = await _context.PdAceptacionesUsuarios
                .AsNoTracking()
                .OrderByDescending(a => a.FechaRegistro)
                .Take(500)
                .ToListAsync();

            return query.Select(a =>
            {
                var key = a.IdUsuario?.Trim();
                var userInfo = key != null && usersMap.TryGetValue(key, out var u) ? u : null;
                return new ConsentimientoResponse
                {
                    IdConsentimiento = a.IdAceptacionUsuario,
                    Uuid = Guid.Empty,
                    IdUsuario = userInfo?.IdUsuario ?? 0,
                    NombreUsuario = userInfo?.Nombre ?? a.IdUsuario ?? "Sin identificar",
                    VersionPolitica = a.Sistema ?? "SIGAFI",
                    Canal = a.Sistema ?? "Web",
                    FechaConsentimiento = a.FechaRegistro ?? DateTime.Now,
                    IpDireccion = a.IpOrigen,
                    UserAgent = a.Dispositivo,
                    Estado = "Otorgado"
                };
            }).ToList();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error al obtener consentimientos desde pd_aceptaciones_usuarios");
            throw;
        }
    }

    public async Task AuditoriaAccesoDatosAsync(int? idUsuarioActor, int idUsuarioAfectado, string tablaAfectada, string? columnaAfectada, string operacion, string? motivo, string? ip, string? userAgent)
    {
        try
        {
            var auditoria = new InvLopdpAuditoriaDatos
            {
                IdUsuarioActor = idUsuarioActor,
                IdUsuarioAfectado = idUsuarioAfectado,
                TablaAfectada = tablaAfectada,
                ColumnaAfectada = columnaAfectada,
                Operacion = operacion,
                Motivo = motivo,
                IpDireccion = ip,
                UserAgent = userAgent,
                FechaAcceso = DateTime.Now
            };

            _context.InvLopdpAuditoriaDatos.Add(auditoria);
            await _context.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogCritical(ex, "CONTINGENCIA_LOPDP: Fallo en base de datos al registrar auditoría de datos sensibles. " +
                "Actor={Actor}, Afectado={Afectado}, Tabla={Tabla}, Columna={Columna}, Operacion={Operacion}, Motivo={Motivo}, IP={IP}, UserAgent={UA}, Timestamp={Timestamp}",
                idUsuarioActor, idUsuarioAfectado, tablaAfectada, columnaAfectada, operacion, motivo, ip, userAgent, DateTime.UtcNow.ToString("O"));
            // No propagamos la excepción en auditoría para evitar interrumpir la operación principal
        }
    }

    public async Task<PerfilLopdpDto?> GetPerfilAsync(int idUsuario)
    {
        try
        {
            var meta = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == idUsuario);
            if (meta == null)
            {
                meta = new InvUsuarioMetadata
                {
                    IdUsuario = idUsuario,
                    Uuid = Guid.NewGuid(),
                    Version = 1
                };
                _context.InvUsuariosMetadata.Add(meta);
                await _context.SaveChangesAsync();
            }

            return new PerfilLopdpDto
            {
                OrcidId = meta.OrcidId,
                ScopusId = meta.ScopusId,
                GoogleScholarUrl = meta.GoogleScholarUrl,
                ResearchGateUrl = meta.ResearchGateUrl,
                Especialidad = meta.Especialidad,
                GradoAcademicoMaximo = meta.GradoAcademicoMaximo,
                AceptoTerminosFirma = meta.AceptoTerminosFirma,
                FechaConsentimientoFirma = meta.FechaConsentimientoFirma,
                HasP12Certificate = false
            };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error al obtener perfil LOPDP para Usuario={IdUsuario}", idUsuario);
            throw;
        }
    }

    public async Task UpdatePerfilAsync(int idUsuario, ActualizarPerfilRequest request)
    {
        try
        {
            var user = await _context.Users.FindAsync(idUsuario);
            if (user != null && user.TablaSigafi == "alumno")
            {
                throw new InvalidOperationException("Los estudiantes no poseen perfil científico de investigador (CACES/SENESCYT).");
            }

            var meta = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == idUsuario);
            if (meta == null)
            {
                meta = new InvUsuarioMetadata
                {
                    IdUsuario = idUsuario,
                    Uuid = Guid.NewGuid(),
                    Version = 1
                };
                _context.InvUsuariosMetadata.Add(meta);
            }

            meta.OrcidId = request.OrcidId;
            meta.ScopusId = request.ScopusId;
            meta.GoogleScholarUrl = request.GoogleScholarUrl;
            meta.ResearchGateUrl = request.ResearchGateUrl;
            meta.Especialidad = request.Especialidad;
            meta.GradoAcademicoMaximo = request.GradoAcademicoMaximo;
            meta.Version++;

            await _context.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error al actualizar perfil LOPDP para Usuario={IdUsuario}", idUsuario);
            throw;
        }
    }

    public async Task RevocarConsentimientoAsync(int idUsuario, string? ip, string? userAgent)
    {
        await _semaphore.WaitAsync();
        try
        {
            var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IdUsuario == idUsuario);
            if (user != null && !string.IsNullOrEmpty(user.IdSigafi))
            {
                var idSigafi = user.IdSigafi.Trim();
                var aceptaciones = await _context.PdAceptacionesUsuarios
                    .Where(a => a.IdUsuario == idSigafi && a.Sistema == "DIITRA")
                    .ToListAsync();
                _context.PdAceptacionesUsuarios.RemoveRange(aceptaciones);
            }

            var metadata = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == idUsuario);
            if (metadata != null)
            {
                metadata.AceptoTerminosFirma = false;
                metadata.FechaConsentimientoFirma = null;
                metadata.Version++;
            }

            await _context.SaveChangesAsync();
            _logger.LogInformation("Evidencia de revocación LOPDP registrada para el Usuario={IdUsuario}", idUsuario);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error al registrar revocación LOPDP para el Usuario={IdUsuario}", idUsuario);
            throw;
        }
        finally
        {
            _semaphore.Release();
        }
    }
}

