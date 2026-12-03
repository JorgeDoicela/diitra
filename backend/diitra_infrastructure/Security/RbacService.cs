using System.Collections.Concurrent;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.data.models;
using diitra_application.Security;

namespace diitra_infrastructure.Security;

public class RbacService : IRbacService
{
    private readonly DiitraContext _context;
    private readonly string _superAdminCedula;

    private static readonly ConcurrentDictionary<string, bool> _seededDatabases = new(StringComparer.OrdinalIgnoreCase);
    private static readonly SemaphoreSlim _seedLock = new(1, 1);

    private static readonly HashSet<string> DocenteDefaultPermissions = new(StringComparer.OrdinalIgnoreCase)
    {
        "proyectos:ver",
        "proyectos:crear",
        "proyectos:editar",
        "proyectos:postular",
        "proyectos:gestionar",
        "proyectos:reportes",
        "configuracion:ver"
    };

    private static readonly HashSet<string> EstudianteDefaultPermissions = new(StringComparer.OrdinalIgnoreCase)
    {
        "proyectos:ver",
        "proyectos:postular"
    };

    private static readonly HashSet<string> RevisorExternoDefaultPermissions = new(StringComparer.OrdinalIgnoreCase)
    {
        "proyectos:ver",
        "proyectos:editar"
    };

    public RbacService(DiitraContext context, IConfiguration? configuration = null)
    {
        _context = context;
        _superAdminCedula = (configuration?["Security:SuperAdminCedula"] ?? string.Empty).Trim();
    }

    private bool IsConfiguredSuperAdmin(string? idSigafi)
        => !string.IsNullOrEmpty(_superAdminCedula)
        && !string.IsNullOrWhiteSpace(idSigafi)
        && string.Equals(idSigafi.Trim(), _superAdminCedula, StringComparison.OrdinalIgnoreCase);

    private string GetDatabaseSeedKey()
    {
        if (_context.Database.IsRelational())
        {
            return _context.Database.GetConnectionString() ?? "relational-default";
        }
        return _context.ContextId.InstanceId.ToString();
    }

    public async Task SeedRbacStructureAsync()
    {
        var dbKey = GetDatabaseSeedKey();
        if (_seededDatabases.ContainsKey(dbKey)) return;

        await _seedLock.WaitAsync();
        try
        {
            if (_seededDatabases.ContainsKey(dbKey)) return;

            // 1. Asegurar sistema diitra en rbac_sistema (convención SIGAFI en minúsculas)
            var system = await _context.Systems
                .FirstOrDefaultAsync(s => s.Codigo.ToLower() == RbacRoles.SystemCode);

            if (system == null)
            {
                system = new SystemEntity
                {
                    Codigo = RbacRoles.SystemCode,
                    Detalle = RbacRoles.SystemDetail
                };
                _context.Systems.Add(system);
                await _context.SaveChangesAsync();
            }

            // 2. Extraer todos los módulos y operaciones definidos en Permissions (minúsculas)
            var permissions = typeof(Permissions)
                .GetFields(System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.FlattenHierarchy)
                .Where(f => f.IsLiteral && !f.IsInitOnly)
                .Select(f => f.GetValue(null)?.ToString() ?? "")
                .Where(p => p.Contains(':'))
                .Select(p =>
                {
                    var parts = p.Split(':', 2);
                    return new
                    {
                        Modulo = parts[0].Trim().ToLowerInvariant(),
                        Operacion = parts[1].Trim().ToLowerInvariant()
                    };
                })
                .Distinct()
                .ToList();

            if (permissions.Count == 0)
            {
                _seededDatabases[dbKey] = true;
                return;
            }

            // 3. Cargar módulos, operaciones y relaciones existentes del sistema diitra
            var existingModulesList = await _context.Modules
                .Where(m => m.IdSistema == system.IdSistema)
                .ToListAsync();
            var existingModules = existingModulesList
                .GroupBy(m => m.Nombre, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            var existingOperationsList = await _context.Operations.ToListAsync();
            var existingOperations = existingOperationsList
                .GroupBy(o => o.NombreOperacion, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            var existingRelations = await _context.ModuleOperations
                .Where(mo => mo.Module.IdSistema == system.IdSistema)
                .Select(mo => new { mo.IdModulos, mo.IdOperaciones })
                .ToListAsync();

            var relationSet = new HashSet<(int, int)>(
                existingRelations.Select(r => (r.IdModulos, r.IdOperaciones))
            );

            bool changesMade = false;

            foreach (var p in permissions)
            {
                if (!existingModules.TryGetValue(p.Modulo, out var module))
                {
                    module = new IdentityModule
                    {
                        Nombre = p.Modulo,
                        IdSistema = system.IdSistema,
                        EsActivo = true
                    };
                    _context.Modules.Add(module);
                    await _context.SaveChangesAsync();
                    existingModules[p.Modulo] = module;
                }

                if (!existingOperations.TryGetValue(p.Operacion, out var operation))
                {
                    operation = new IdentityOperation { NombreOperacion = p.Operacion };
                    _context.Operations.Add(operation);
                    await _context.SaveChangesAsync();
                    existingOperations[p.Operacion] = operation;
                }

                var relKey = (module.IdModulos, operation.IdOperaciones);
                if (!relationSet.Contains(relKey))
                {
                    _context.ModuleOperations.Add(new ModuleOperation
                    {
                        IdModulos = module.IdModulos,
                        IdOperaciones = operation.IdOperaciones,
                        EsActivo = true,
                        FechaCreacion = DateOnly.FromDateTime(DateTime.UtcNow)
                    });
                    changesMade = true;
                    relationSet.Add(relKey);
                }
            }

            if (changesMade)
            {
                await _context.SaveChangesAsync();
            }

            _seededDatabases[dbKey] = true;
        }
        finally
        {
            _seedLock.Release();
        }
    }

    public async Task SynchronizeUserRolesAsync(User user)
    {
        // 1. Consultar TODOS los registros de rbac_usuario_rol del usuario dentro del ámbito DIITRA
        //    (incluyendo inactivos/revocados esActivo = 0) para respetar decisiones administrativas en SIGAFI.
        var diitraUserRoles = await _context.UserRoles
            .Include(ur => ur.Role)
                .ThenInclude(r => r.RoleModuleOperations)
                    .ThenInclude(rmo => rmo.ModuleOperation)
                        .ThenInclude(mo => mo.Module)
                            .ThenInclude(m => m.Sistema)
            .Where(ur => ur.IdUsuario == user.IdUsuario)
            .ToListAsync();

        var existingDiitraEntries = diitraUserRoles
            .Where(ur => ur.Role != null && IsDiitraRole(ur.Role))
            .ToList();

        // 2. Si el usuario YA tiene cualquier historial de roles en DIITRA (activo o revocado por un admin),
        //    respetar la base de datos SIGAFI como Única Fuente de Verdad (SSOT) y NO re-asignar automáticamente.
        //    Los administradores (diitra_admin) se asignan exclusivamente desde rbac_usuario_rol en SIGAFI,
        //    igual que en grecuH, bien, gacad, gadmi y bita.
        if (existingDiitraEntries.Count > 0)
        {
            return;
        }

        // 3. Primer acceso JIT a DIITRA: asignar únicamente el rol base según tablaSigafi.
        //    Nunca elevar a diitra_admin por user.Administrador (bandera global de otros sistemas SIGAFI).
        var defaultRoleCode = user.TablaSigafi?.Trim().ToLowerInvariant() switch
        {
            "profesor" => RbacRoles.Docente,
            "alumno" => RbacRoles.Estudiante,
            "otros" => RbacRoles.RevisorExterno,
            _ => null
        };

        if (!string.IsNullOrEmpty(defaultRoleCode))
        {
            await EnsureUserHasActiveRoleAsync(user.IdUsuario, defaultRoleCode, existingDiitraEntries);
        }
    }

    private async Task EnsureUserHasActiveRoleAsync(int idUsuario, string roleCode, List<UserRole> existingEntries)
    {
        var normalizedCode = RbacRoles.NormalizeCode(roleCode);
        var existingActive = existingEntries.FirstOrDefault(ur =>
            string.Equals(RbacRoles.NormalizeCode(ur.Role.CodigoRol), normalizedCode, StringComparison.Ordinal) &&
            (ur.EsActivo ?? true));

        if (existingActive != null) return;

        var role = await _context.Roles
            .FirstOrDefaultAsync(r => r.CodigoRol.ToLower() == normalizedCode);

        if (role == null)
        {
            role = new Role
            {
                CodigoRol = normalizedCode,
                Nombre = RbacRoles.GetDisplayName(normalizedCode),
                EsActivo = true
            };
            _context.Roles.Add(role);
            await _context.SaveChangesAsync();

            await AssignDefaultPermissionsToRoleAsync(role);
        }
        else if (role.EsActivo == false)
        {
            // Respetar rol desactivado en rbac_rol de SIGAFI
            return;
        }

        var existingInactive = existingEntries.FirstOrDefault(ur => ur.IdRol == role.IdRol);
        if (existingInactive != null)
        {
            existingInactive.EsActivo = true;
            existingInactive.FechaModificacion = DateOnly.FromDateTime(DateTime.UtcNow);
        }
        else
        {
            var newEntry = new UserRole
            {
                IdUsuario = idUsuario,
                IdRol = role.IdRol,
                EsActivo = true,
                FechaCreacion = DateOnly.FromDateTime(DateTime.UtcNow)
            };
            _context.UserRoles.Add(newEntry);
            existingEntries.Add(newEntry);
        }

        await _context.SaveChangesAsync();
    }

    public async Task AssignDefaultPermissionsToRoleAsync(Role role)
    {
        var diitraSistemaId = await _context.Systems
            .AsNoTracking()
            .Where(s => s.Codigo.ToLower() == RbacRoles.SystemCode)
            .Select(s => s.IdSistema)
            .FirstOrDefaultAsync();

        if (diitraSistemaId == 0) return;

        var diitraOps = await _context.ModuleOperations
            .AsNoTracking()
            .Include(mo => mo.Module)
            .Include(mo => mo.Operation)
            .Where(mo => mo.Module.IdSistema == diitraSistemaId
                      && (mo.EsActivo ?? true)
                      && (mo.Module.EsActivo ?? true))
            .ToListAsync();

        var existingOpIds = await _context.RoleModuleOperations
            .AsNoTracking()
            .Where(rmo => rmo.IdRol == role.IdRol)
            .Select(rmo => rmo.IdModulosOperaciones)
            .ToHashSetAsync();

        var roleCodeLower = RbacRoles.NormalizeCode(role.CodigoRol);
        bool addedAny = false;

        foreach (var op in diitraOps)
        {
            if (existingOpIds.Contains(op.IdModulosOperaciones)) continue;

            var perm = $"{op.Module.Nombre}:{op.Operation.NombreOperacion}".ToLowerInvariant();

            bool shouldAssign = roleCodeLower switch
            {
                RbacRoles.Admin => true,
                RbacRoles.Docente => DocenteDefaultPermissions.Contains(perm),
                RbacRoles.Estudiante => EstudianteDefaultPermissions.Contains(perm),
                RbacRoles.RevisorExterno => RevisorExternoDefaultPermissions.Contains(perm),
                _ => false
            };

            if (shouldAssign)
            {
                _context.RoleModuleOperations.Add(new RoleModuleOperation
                {
                    IdRol = role.IdRol,
                    IdModulosOperaciones = op.IdModulosOperaciones,
                    EsActivo = true,
                    FechaAsignacion = DateOnly.FromDateTime(DateTime.UtcNow)
                });
                addedAny = true;
            }
        }

        if (addedAny)
        {
            await _context.SaveChangesAsync();
        }
    }

    public async Task<UserRbacContext> GetUserRbacContextAsync(int idUsuario)
    {
        var activeUserRoles = await _context.UserRoles
            .AsNoTracking()
            .AsSplitQuery()
            .Include(ur => ur.Role)
                .ThenInclude(r => r.RoleModuleOperations)
                    .ThenInclude(rmo => rmo.ModuleOperation)
                        .ThenInclude(mo => mo.Module)
                            .ThenInclude(m => m.Sistema)
            .Include(ur => ur.Role)
                .ThenInclude(r => r.RoleModuleOperations)
                    .ThenInclude(rmo => rmo.ModuleOperation)
                        .ThenInclude(mo => mo.Operation)
            .Where(ur => ur.IdUsuario == idUsuario
                      && (ur.EsActivo ?? true)
                      && ur.Role != null
                      && (ur.Role.EsActivo ?? true))
            .ToListAsync();

        // Todos los sistemas activos en SIGAFI a los que el usuario tiene acceso (para el claim SSO 'sistemas')
        var sistemas = activeUserRoles
            .SelectMany(ur => ur.Role.RoleModuleOperations)
            .Where(IsActiveRoleModuleOperation)
            .Select(rmo => rmo.ModuleOperation.Module.Sistema.Codigo)
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(c => c, StringComparer.OrdinalIgnoreCase)
            .ToList();

        // Filtrar estrictamente roles y permisos pertenecientes al sistema diitra
        var diitraRoles = activeUserRoles
            .Select(ur => ur.Role)
            .Where(IsDiitraRole)
            .GroupBy(r => r.IdRol)
            .Select(g => g.First())
            .OrderBy(r => RbacRoles.GetPriority(r.CodigoRol))
            .ThenBy(r => r.IdRol)
            .ToList();

        var diitraPermissions = diitraRoles
            .SelectMany(r => r.RoleModuleOperations)
            .Where(rmo => IsActiveRoleModuleOperation(rmo)
                       && string.Equals(rmo.ModuleOperation.Module.Sistema.Codigo, RbacRoles.SystemCode, StringComparison.OrdinalIgnoreCase))
            .Select(rmo => $"{rmo.ModuleOperation.Module.Nombre}:{rmo.ModuleOperation.Operation.NombreOperacion}".ToLowerInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
            .ToList();

        // Normalizar los códigos de rol a minúsculas para consistencia con [Authorize(Roles = RbacRoles.AdminRoles)]
        var roleCodes = diitraRoles
            .Select(r => RbacRoles.NormalizeCode(r.CodigoRol))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var roleNames = diitraRoles.Select(r => r.Nombre).ToList();
        var primaryRole = diitraRoles.FirstOrDefault();

        var isAdmin = roleCodes.Any(RbacRoles.IsAdminCode);

        return new UserRbacContext
        {
            RoleCodes = roleCodes,
            RoleNames = roleNames,
            PrimaryRoleCode = primaryRole != null ? RbacRoles.NormalizeCode(primaryRole.CodigoRol) : null,
            PrimaryRoleName = primaryRole?.Nombre ?? "Usuario",
            Permissions = diitraPermissions,
            Sistemas = sistemas,
            IsAdmin = isAdmin
        };
    }

    public async Task<bool> HasPermissionAsync(string idSigafi, string permission)
    {
        if (string.IsNullOrWhiteSpace(idSigafi) || string.IsNullOrWhiteSpace(permission))
            return false;

        var normalizedId = idSigafi.Trim();
        var normalizedPermission = permission.Trim().ToLowerInvariant();

        var parts = normalizedPermission.Split(':', 2);
        if (parts.Length != 2) return false;

        if (IsConfiguredSuperAdmin(normalizedId))
        {
            var isActiveSuperAdmin = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.Activo && u.IdSigafi == normalizedId);
            if (isActiveSuperAdmin) return true;
        }

        var targetModule = parts[0];
        var targetOperation = parts[1];

        return await _context.UserRoles
            .AsNoTracking()
            .Where(ur => ur.User != null
                      && ur.User.Activo
                      && ur.User.IdSigafi == normalizedId
                      && (ur.EsActivo ?? true)
                      && ur.Role != null
                      && (ur.Role.EsActivo ?? true))
            .SelectMany(ur => ur.Role.RoleModuleOperations)
            .Where(rmo => (rmo.EsActivo ?? true)
                       && rmo.ModuleOperation != null
                       && (rmo.ModuleOperation.EsActivo ?? true)
                       && rmo.ModuleOperation.Module != null
                       && (rmo.ModuleOperation.Module.EsActivo ?? true)
                       && rmo.ModuleOperation.Module.Sistema != null
                       && rmo.ModuleOperation.Module.Sistema.Codigo.ToLower() == RbacRoles.SystemCode
                       && rmo.ModuleOperation.Operation != null)
            .AnyAsync(rmo =>
                rmo.ModuleOperation.Module.Nombre.ToLower() == targetModule &&
                rmo.ModuleOperation.Operation.NombreOperacion.ToLower() == targetOperation);
    }

    public async Task<bool> IsDiitraAdminBySigafiIdAsync(string idSigafi)
    {
        if (string.IsNullOrWhiteSpace(idSigafi)) return false;
        var normalizedId = idSigafi.Trim();

        if (IsConfiguredSuperAdmin(normalizedId))
        {
            var isActiveSuperAdmin = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.Activo && u.IdSigafi == normalizedId);
            if (isActiveSuperAdmin) return true;
        }

        return await _context.UserRoles
            .AsNoTracking()
            .AnyAsync(ur => ur.User != null
                         && ur.User.Activo
                         && ur.User.IdSigafi == normalizedId
                         && (ur.EsActivo ?? true)
                         && ur.Role != null
                         && (ur.Role.EsActivo ?? true)
                         && ur.Role.CodigoRol.ToLower() == RbacRoles.Admin);
    }

    public async Task<string> GetPrimaryDiitraRoleCodeAsync(int idUsuario, string fallbackRoleCode = RbacRoles.Docente)
    {
        var context = await GetUserRbacContextAsync(idUsuario);
        return context.PrimaryRoleCode ?? fallbackRoleCode;
    }

    private static bool IsActiveRoleModuleOperation(RoleModuleOperation rmo)
        => (rmo.EsActivo ?? true)
        && rmo.ModuleOperation != null
        && (rmo.ModuleOperation.EsActivo ?? true)
        && rmo.ModuleOperation.Module != null
        && (rmo.ModuleOperation.Module.EsActivo ?? true)
        && rmo.ModuleOperation.Module.Sistema != null
        && rmo.ModuleOperation.Operation != null;

    private static bool IsDiitraRole(Role role)
    {
        if (role.RoleModuleOperations.Any(rmo =>
                IsActiveRoleModuleOperation(rmo) &&
                string.Equals(rmo.ModuleOperation.Module.Sistema.Codigo, RbacRoles.SystemCode, StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }

        // Fallback seguro para roles de DIITRA recién creados o cuya matriz de permisos esté vacía temporalmente
        return role.CodigoRol.StartsWith("diitra_", StringComparison.OrdinalIgnoreCase);
    }
}
