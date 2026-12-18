using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using diitra_application.Common.Notifications;
using diitra_infrastructure.data.models;
using Microsoft.Extensions.Logging;
using diitra_domain.Identity.Entities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Configuration;

namespace diitra_infrastructure.Common.Notifications
{
    public class NotificationService : INotificationService
    {
        private readonly DiitraContext _context;
        private readonly IEnumerable<INotificationDriver> _drivers;
        private readonly ILogger<NotificationService> _logger;
        private readonly Microsoft.Extensions.DependencyInjection.IServiceScopeFactory _scopeFactory;
        private readonly IConfiguration _configuration;

        public NotificationService(
            DiitraContext context, 
            IEnumerable<INotificationDriver> drivers,
            ILogger<NotificationService> logger,
            Microsoft.Extensions.DependencyInjection.IServiceScopeFactory scopeFactory,
            IConfiguration configuration)
        {
            _context = context;
            _drivers = drivers;
            _logger = logger;
            _scopeFactory = scopeFactory;
            _configuration = configuration;
        }

        public async Task NotifyUserAsync(int userId, string title, string body, string category = "SISTEMA", string? url = null, Dictionary<string, string>? extraData = null)
        {
            var notif = new InvNotificacion
            {
                Uuid = Guid.NewGuid(),
                Destinatario = userId,
                Titulo = title,
                Mensaje = body,
                Categoria = category,
                UrlAccion = url,
                FechaEnvio = DateTime.UtcNow,
                Leido = false
            };

            _context.InvNotificaciones.Add(notif);
            await _context.SaveChangesAsync();

            var user = await _context.Users.FindAsync(userId);
            if (user != null)
            {
                extraData ??= new Dictionary<string, string>();
                if (!extraData.ContainsKey("Categoria")) extraData["Categoria"] = category;
                var resolved = await ResolveUserEmailAndNameAsync(user);
                DispatchToDriversBackground(userId, resolved.Email ?? "", resolved.Name, title, body, url, extraData);
            }
        }

        public async Task BroadcastAsync(string title, string body, string? role = null, string? url = null, Dictionary<string, string>? extraData = null)
        {
            _logger.LogInformation("Iniciando Broadcast: {Title} (Filtro Rol: {Role})", title, role ?? "TODOS");

            IQueryable<User> query = _context.Users;

            if (!string.IsNullOrEmpty(role))
            {
                var tablaSigafi = MapRoleToTablaSigafi(role);
                if (tablaSigafi != null)
                {
                    query = query.Where(u => u.TablaSigafi == tablaSigafi);
                }
                else
                {
                    _logger.LogWarning("Rol desconocido '{Role}' en Broadcast, se notificara a todos los usuarios", role);
                }
            }

            var recipients = await query.ToListAsync();

            if (recipients.Count == 0)
            {
                _logger.LogWarning("Broadcast sin destinatarios para rol: {Role}", role);
                return;
            }

            var notifications = recipients.Select(u => new InvNotificacion
            {
                Uuid = Guid.NewGuid(),
                Destinatario = u.IdUsuario,
                Titulo = title,
                Mensaje = body,
                Categoria = "INVESTIGACION",
                UrlAccion = url,
                FechaEnvio = DateTime.UtcNow,
                Leido = false
            }).ToList();

            _context.InvNotificaciones.AddRange(notifications);
            await _context.SaveChangesAsync();

            _logger.LogInformation("Notificaciones internas creadas para {Count} usuarios. Iniciando envio externo...", recipients.Count);

            var resolvedUsers = await ResolveUsersEmailAndNameBatchAsync(recipients);
            var failedCount = 0;
            foreach (var user in recipients)
            {
                try
                {
                    var resolved = resolvedUsers.TryGetValue(user.IdUsuario, out var info)
                        ? info
                        : (Email: (string?)null, Name: user.Nombre ?? "Usuario");
                    DispatchToDriversBackground(
                        user.IdUsuario,
                        resolved.Email ?? "",
                        resolved.Name,
                        title,
                        body,
                        url,
                        extraData);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error critico en broadcast para usuario {UserId}", user.IdUsuario);
                    failedCount++;
                }
            }

            _logger.LogInformation(
                "Broadcast completado: {Total} destinatarios, {Exitosos} exitosos, {Fallidos} con error",
                recipients.Count,
                recipients.Count - failedCount,
                failedCount);
        }

        public async Task NotifyByRoleCodesAsync(string title, string body, IEnumerable<string> roleCodes, string? url = null, Dictionary<string, string>? extraData = null, int? excludeUserId = null)
        {
            var roleCodesList = roleCodes
                .Select(diitra_domain.Identity.Enums.RbacRoles.NormalizeCode)
                .Where(c => !string.IsNullOrEmpty(c))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            _logger.LogInformation("Iniciando NotifyByRoleCodes: {Title} (Roles: {Roles}, ExcludeUserId: {ExcludeUserId})", title, string.Join(", ", roleCodesList), excludeUserId?.ToString() ?? "Ninguno");

            var recipients = await _context.UserRoles
                .AsNoTracking()
                .Include(ur => ur.User)
                .Include(ur => ur.Role)
                .Where(ur => roleCodesList.Contains(ur.Role.CodigoRol.ToLower())
                          && (ur.EsActivo ?? true)
                          && (ur.Role.EsActivo ?? true)
                          && ur.User != null
                          && ur.User.Activo)
                .Select(ur => ur.User)
                .Distinct()
                .ToListAsync();

            var isLookingForAdminsOrSuper = roleCodesList.Any(r =>
                r.Contains("admin", StringComparison.OrdinalIgnoreCase)
                || r.Contains("super", StringComparison.OrdinalIgnoreCase));
            if (isLookingForAdminsOrSuper)
            {
                var superCedula = (_configuration?["Security:SuperAdminCedula"] ?? string.Empty).Trim();
                if (!string.IsNullOrEmpty(superCedula))
                {
                    var superUser = await _context.Users
                        .AsNoTracking()
                        .FirstOrDefaultAsync(u => u.Activo && u.IdSigafi == superCedula);
                    if (superUser != null && recipients.All(r => r.IdUsuario != superUser.IdUsuario))
                    {
                        recipients.Add(superUser);
                    }
                }
            }

            if (excludeUserId.HasValue)
            {
                recipients = recipients.Where(u => u.IdUsuario != excludeUserId.Value).ToList();
            }

            if (recipients.Count == 0)
            {
                _logger.LogWarning("NotifyByRoleCodes sin destinatarios para roles: {Roles}", string.Join(", ", roleCodesList));
                return;
            }

            var category = (extraData != null && extraData.TryGetValue("Categoria", out var catVal) && !string.IsNullOrWhiteSpace(catVal))
                ? catVal
                : "SISTEMA";

            var notifications = recipients.Select(u => new InvNotificacion
            {
                Uuid = Guid.NewGuid(),
                Destinatario = u.IdUsuario,
                Titulo = title,
                Mensaje = body,
                Categoria = category,
                UrlAccion = url,
                FechaEnvio = DateTime.UtcNow,
                Leido = false
            }).ToList();

            _context.InvNotificaciones.AddRange(notifications);
            await _context.SaveChangesAsync();

            _logger.LogInformation("Notificaciones internas creadas para {Count} usuarios. Iniciando envio externo...", recipients.Count);

            var resolvedUsers = await ResolveUsersEmailAndNameBatchAsync(recipients);
            foreach (var user in recipients)
            {
                try
                {
                    var resolved = resolvedUsers.TryGetValue(user.IdUsuario, out var info)
                        ? info
                        : (Email: (string?)null, Name: user.Nombre ?? "Usuario");
                    DispatchToDriversBackground(
                        user.IdUsuario,
                        resolved.Email ?? "",
                        resolved.Name,
                        title,
                        body,
                        url,
                        extraData);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error en NotifyByRoleCodes para usuario {UserId}", user.IdUsuario);
                }
            }
        }

        private async Task<Dictionary<int, (string? Email, string Name)>> ResolveUsersEmailAndNameBatchAsync(List<User> recipients)
        {
            var result = new Dictionary<int, (string? Email, string Name)>(recipients.Count);
            var profIdsToLookup = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var alumIdsToLookup = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var pendingLookup = new List<(User User, string SigafiId)>();

            foreach (var user in recipients)
            {
                var name = user.Nombre ?? "Usuario";
                var email = user.EmailInstitucional?.Trim();
                if (!string.IsNullOrEmpty(email) && email.Contains('@'))
                {
                    result[user.IdUsuario] = (email, name);
                    continue;
                }

                var sigafiId = user.IdSigafi?.Trim() ?? "";
                if (user.TablaSigafi == "profesor" && !string.IsNullOrEmpty(sigafiId))
                {
                    profIdsToLookup.Add(sigafiId);
                    pendingLookup.Add((user, sigafiId));
                }
                else if (user.TablaSigafi == "alumno" && !string.IsNullOrEmpty(sigafiId))
                {
                    alumIdsToLookup.Add(sigafiId);
                    pendingLookup.Add((user, sigafiId));
                }
                else if (user.TablaSigafi == "otros" && sigafiId.Contains('@'))
                {
                    result[user.IdUsuario] = (sigafiId, name);
                }
                else
                {
                    result[user.IdUsuario] = (null, name);
                }
            }

            Dictionary<string, (string? Email, string Name)> profMap = new(StringComparer.OrdinalIgnoreCase);
            if (profIdsToLookup.Count > 0)
            {
                var profList = await _context.Profesores
                    .AsNoTracking()
                    .Where(p => profIdsToLookup.Contains(p.IdProfesor))
                    .Select(p => new { p.IdProfesor, p.EmailInstitucional, p.Email, p.PrimerNombre, p.PrimerApellido })
                    .ToListAsync();

                foreach (var p in profList)
                {
                    var key = p.IdProfesor.Trim();
                    var pEmail = (p.EmailInstitucional ?? p.Email)?.Trim();
                    var pName = $"{p.PrimerNombre} {p.PrimerApellido}".Replace("  ", " ").Trim();
                    profMap[key] = (pEmail, pName);
                }
            }

            Dictionary<string, (string? Email, string Name)> alumMap = new(StringComparer.OrdinalIgnoreCase);
            if (alumIdsToLookup.Count > 0)
            {
                var alumList = await _context.Alumnos
                    .AsNoTracking()
                    .Where(a => alumIdsToLookup.Contains(a.IdAlumno))
                    .Select(a => new { a.IdAlumno, a.EmailInstitucional, a.Email, a.PrimerNombre, a.ApellidoPaterno })
                    .ToListAsync();

                foreach (var a in alumList)
                {
                    var key = a.IdAlumno.Trim();
                    var aEmail = (a.EmailInstitucional ?? a.Email)?.Trim();
                    var aName = $"{a.PrimerNombre} {a.ApellidoPaterno}".Replace("  ", " ").Trim();
                    alumMap[key] = (aEmail, aName);
                }
            }

            foreach (var (user, sigafiId) in pendingLookup)
            {
                var name = user.Nombre ?? "Usuario";
                string? email = null;

                if (user.TablaSigafi == "profesor" && profMap.TryGetValue(sigafiId, out var pInfo))
                {
                    email = pInfo.Email;
                    if (!string.IsNullOrWhiteSpace(pInfo.Name)) name = pInfo.Name;
                }
                else if (user.TablaSigafi == "alumno" && alumMap.TryGetValue(sigafiId, out var aInfo))
                {
                    email = aInfo.Email;
                    if (!string.IsNullOrWhiteSpace(aInfo.Name)) name = aInfo.Name;
                }

                result[user.IdUsuario] = (!string.IsNullOrEmpty(email) && email.Contains('@'))
                    ? (email, name)
                    : (null, name);
            }

            return result;
        }

        private async Task<(string? Email, string Name)> ResolveUserEmailAndNameAsync(User user)
        {
            var name = user.Nombre ?? "Usuario";
            var email = user.EmailInstitucional?.Trim();
            if (!string.IsNullOrEmpty(email) && email.Contains('@'))
                return (email, name);

            var sigafiId = user.IdSigafi?.Trim() ?? "";
            if (user.TablaSigafi == "profesor" && !string.IsNullOrEmpty(sigafiId))
            {
                var p = await _context.Profesores.AsNoTracking()
                    .FirstOrDefaultAsync(x => x.IdProfesor == sigafiId);
                if (p != null)
                {
                    email = (p.EmailInstitucional ?? p.Email)?.Trim();
                    var profName = $"{p.PrimerNombre} {p.PrimerApellido}".Replace("  ", " ").Trim();
                    if (!string.IsNullOrWhiteSpace(profName)) name = profName;
                }
            }
            else if (user.TablaSigafi == "alumno" && !string.IsNullOrEmpty(sigafiId))
            {
                var a = await _context.Alumnos.AsNoTracking()
                    .FirstOrDefaultAsync(x => x.IdAlumno == sigafiId);
                if (a != null)
                {
                    email = (a.EmailInstitucional ?? a.Email)?.Trim();
                    var alumName = $"{a.PrimerNombre} {a.ApellidoPaterno}".Replace("  ", " ").Trim();
                    if (!string.IsNullOrWhiteSpace(alumName)) name = alumName;
                }
            }
            else if (user.TablaSigafi == "otros" && sigafiId.Contains('@'))
            {
                email = sigafiId;
            }

            if (!string.IsNullOrEmpty(email) && email.Contains('@'))
                return (email, name);

            return (null, name);
        }

        private void DispatchToDriversBackground(
            int userId,
            string recipientContact,
            string recipientName,
            string title,
            string body,
            string? url,
            Dictionary<string, string>? extraData)
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    using (var scope = _scopeFactory.CreateScope())
                    {
                        var scopedDrivers = scope.ServiceProvider.GetServices<INotificationDriver>();
                        foreach (var driver in scopedDrivers)
                        {
                            try
                            {
                                string contact = driver.Name == "Email" ? recipientContact : userId.ToString();

                                if (string.IsNullOrEmpty(contact) && driver.Name == "Email")
                                {
                                    continue;
                                }

                                await driver.SendAsync(contact, title, body, url, recipientName, extraData);
                            }
                            catch (Exception ex)
                            {
                                _logger.LogError(ex, "Error enviando notificacion via driver {Driver} a usuario {UserId} en segundo plano", driver.Name, userId);
                            }
                        }
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error critico al despachar notificaciones en segundo plano para usuario {UserId}", userId);
                }
            });
        }

        private static string? MapRoleToTablaSigafi(string role)
        {
            return role.ToUpperInvariant() switch
            {
                "DOCENTE" => "profesor",
                "ESTUDIANTE" => "alumno",
                "EXTERNO" => "otros",
                _ => null
            };
        }

        public async Task<WelcomeNotificationResult> TriggerWelcomeNotificationAsync(int userId)
        {
            try
            {
                // 1. Verificar si el usuario ya recibió o descartó la notificación de bienvenida previamente
                var meta = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == userId);
                if (meta != null && !string.IsNullOrEmpty(meta.Configuracion))
                {
                    try
                    {
                        using var doc = System.Text.Json.JsonDocument.Parse(meta.Configuracion);
                        if (doc.RootElement.TryGetProperty("welcome_notif_sent", out var sentProp) && sentProp.GetBoolean())
                        {
                            return new WelcomeNotificationResult { Sent = false };
                        }
                    }
                    catch
                    {
                        // JSON corrupto o vacío, continuar verificación
                    }
                }

                // 2. Verificar si ya existe actualmente en la bandeja
                var hasWelcome = await _context.InvNotificaciones
                    .AnyAsync(n => n.Destinatario == userId && n.Categoria == "SISTEMA" && n.Titulo.StartsWith("¡Bienvenido a DIITRA"));

                if (hasWelcome)
                {
                    // Si ya existe en la bandeja pero no estaba marcado en metadata, registrarlo para evitar recreaciones futuras
                    await MarkWelcomeSentInMetadataAsync(userId, meta);
                    await _context.SaveChangesAsync();
                    return new WelcomeNotificationResult { Sent = false };
                }

                // 3. Crear notificación inicial de bienvenida por única vez y notificar al usuario
                var user = await _context.Users.FindAsync(userId);
                if (user != null)
                {
                    var nombre = user.Nombre ?? "Docente";
                    var primerNombre = nombre.Trim().Split(' ')[0];
                    if (!string.IsNullOrEmpty(primerNombre))
                    {
                        primerNombre = char.ToUpper(primerNombre[0]) + primerNombre.Substring(1).ToLower();
                    }

                    var titulo = $"¡Bienvenido a DIITRA, {primerNombre}!";
                    var mensaje = "Este es tu centro oficial de notificaciones. Aquí recibirás avisos sobre convocatorias, estados de tus proyectos, asignaciones de arbitraje y fechas límite institucionales.";
                    string? url = null;

                    var extraData = new Dictionary<string, string>
                    {
                        { "SkipEmail", "true" },
                        { "Categoria", "SISTEMA" }
                    };

                    await NotifyUserAsync(userId, titulo, mensaje, "SISTEMA", url, extraData);
                    await MarkWelcomeSentInMetadataAsync(userId, meta);
                    await _context.SaveChangesAsync();

                    return new WelcomeNotificationResult
                    {
                        Sent = true,
                        Titulo = titulo,
                        Mensaje = mensaje,
                        UrlAccion = url
                    };
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "No se pudo procesar la notificación inicial de bienvenida para el usuario {UserId}", userId);
            }

            return new WelcomeNotificationResult { Sent = false };
        }

        private async Task MarkWelcomeSentInMetadataAsync(int userId, InvUsuarioMetadata? meta)
        {
            try
            {
                if (meta == null)
                {
                    meta = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == userId);
                }

                if (meta == null)
                {
                    meta = new InvUsuarioMetadata
                    {
                        Uuid = Guid.NewGuid(),
                        IdUsuario = userId,
                        Configuracion = "{\"welcome_notif_sent\":true}",
                        Version = 1
                    };
                    _context.InvUsuariosMetadata.Add(meta);
                }
                else
                {
                    var dict = !string.IsNullOrEmpty(meta.Configuracion)
                        ? System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(meta.Configuracion) ?? new()
                        : new Dictionary<string, object>();
                    dict["welcome_notif_sent"] = true;
                    meta.Configuracion = System.Text.Json.JsonSerializer.Serialize(dict);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "No se pudo guardar marca de bienvenida en metadata para el usuario {UserId}", userId);
            }
        }

        public async Task<IEnumerable<object>> GetMyNotificationsAsync(int userId)
        {
            return await _context.InvNotificaciones
                .Where(n => n.Destinatario == userId)
                .OrderByDescending(n => n.FechaEnvio)
                .Select(n => new
                {
                    uuid = n.Uuid,
                    titulo = n.Titulo,
                    mensaje = n.Mensaje,
                    categoria = n.Categoria,
                    fecha_envio = n.FechaEnvio,
                    leido = n.Leido,
                    url_accion = (n.Categoria == "SISTEMA" && n.Titulo.StartsWith("¡Bienvenido a DIITRA")) ? null : n.UrlAccion
                })
                .ToListAsync();
        }

        public async Task<bool> MarkAsReadAsync(string uuid)
        {
            if (!Guid.TryParse(uuid, out var guid)) return false;
            
            var notif = await _context.InvNotificaciones.FirstOrDefaultAsync(n => n.Uuid == guid);
            if (notif == null) return false;

            notif.Leido = true;
            notif.FechaLectura = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return true;
        }

        public async Task MarkAllAsReadAsync(int userId)
        {
            var unread = await _context.InvNotificaciones
                .Where(n => n.Destinatario == userId && !n.Leido)
                .ToListAsync();

            foreach (var notif in unread)
            {
                notif.Leido = true;
                notif.FechaLectura = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();
        }

        public async Task<bool> DeleteNotificationAsync(string uuid)
        {
            if (!Guid.TryParse(uuid, out var guid)) return false;

            var notif = await _context.InvNotificaciones.FirstOrDefaultAsync(n => n.Uuid == guid);
            if (notif == null) return false;

            // Si el usuario está eliminando la notificación de bienvenida, asegurar que quede registrada para no recrearla nunca
            if (notif.Categoria == "SISTEMA" && notif.Titulo.StartsWith("¡Bienvenido a DIITRA"))
            {
                await MarkWelcomeSentInMetadataAsync(notif.Destinatario, null);
            }

            _context.InvNotificaciones.Remove(notif);
            await _context.SaveChangesAsync();
            return true;
        }

        public async Task ClearReadNotificationsAsync(int userId)
        {
            var readNotifs = await _context.InvNotificaciones
                .Where(n => n.Destinatario == userId && n.Leido)
                .ToListAsync();

            if (readNotifs.Any())
            {
                _context.InvNotificaciones.RemoveRange(readNotifs);
                await _context.SaveChangesAsync();
            }
        }
        
        public async Task SubscribeUserAsync(int userId, string deviceToken, string plataforma)
        {
            // 1. Limpieza de tokens obsoletos (dispositivos inactivos por más de 30 días)
            // Esto asegura que la base de datos se mantenga limpia de forma autogestionada
            var limiteInactividad = DateTime.UtcNow.AddDays(-30);
            var tokensObsoletos = await _context.InvDispositivosTokens
                .Where(t => t.UltimaSincronizacion < limiteInactividad)
                .ToListAsync();

            if (tokensObsoletos.Any())
            {
                _logger.LogInformation("Limpiando {Count} tokens de push obsoletos sin sincronización por más de 30 días", tokensObsoletos.Count);
                _context.InvDispositivosTokens.RemoveRange(tokensObsoletos);
            }

            // 2. Registrar o reasignar el token del dispositivo activo
            var existing = await _context.InvDispositivosTokens
                .FirstOrDefaultAsync(t => t.DeviceToken == deviceToken);

            if (existing != null)
            {
                // Si el dispositivo ya existía pero estaba asignado a otro usuario (ej: prestaron la laptop)
                // reasignamos el token de forma segura al nuevo usuario activo y actualizamos la sincronización
                existing.IdUsuario = userId;
                existing.UltimaSincronizacion = DateTime.UtcNow;
                existing.Plataforma = plataforma;
            }
            else
            {
                // Si es un dispositivo o navegador completamente nuevo, lo registramos normalmente
                var token = new InvDispositivoToken
                {
                    IdUsuario = userId,
                    DeviceToken = deviceToken,
                    Plataforma = plataforma,
                    UltimaSincronizacion = DateTime.UtcNow
                };
                _context.InvDispositivosTokens.Add(token);
            }

            await _context.SaveChangesAsync();
        }

        public async Task UnsubscribeUserAsync(int userId, string deviceToken)
        {
            var tokens = await _context.InvDispositivosTokens
                .Where(t => t.IdUsuario == userId && t.DeviceToken == deviceToken)
                .ToListAsync();

            if (tokens.Any())
            {
                _context.InvDispositivosTokens.RemoveRange(tokens);
                await _context.SaveChangesAsync();
            }
        }
    }
}
