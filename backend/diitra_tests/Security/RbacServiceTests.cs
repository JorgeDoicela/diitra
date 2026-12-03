using System.Security.Claims;
using Xunit;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using diitra_infrastructure.Security;
using diitra_infrastructure.data.models;
using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;

namespace diitra_tests.Security;

/// <summary>
/// Tests unitarios para RbacService y PermissionHandler alineados al RBAC multi-sistema de SIGAFI.
/// </summary>
public class RbacServiceTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static RbacService CreateSut(DiitraContext context) =>
        new RbacService(context);

    // ─── Aislamiento multi-sistema SIGAFI ────────────────────────────────────

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task AislamientoCrossSystem_PermisoEnDosier_NoConcedePermisoEnDiitra()
    {
        await using var context = CreateInMemoryContext(nameof(AislamientoCrossSystem_PermisoEnDosier_NoConcedePermisoEnDiitra));
        var sut = CreateSut(context);

        await sut.SeedRbacStructureAsync();

        // Crear sistema externo DOSIER con módulo CONFIGURACION y operación editar (mismo nombre que en DIITRA)
        var dosierSystem = new SystemEntity { Codigo = "DOSIER", Detalle = "Sistema DOSIER" };
        context.Systems.Add(dosierSystem);
        await context.SaveChangesAsync();

        var dosierConfigMod = new IdentityModule { IdSistema = dosierSystem.IdSistema, Nombre = "CONFIGURACION", EsActivo = true };
        context.Modules.Add(dosierConfigMod);
        await context.SaveChangesAsync();

        var editarOp = await context.Operations.FirstAsync(o => o.NombreOperacion.ToUpper() == "EDITAR");
        var dosierModOp = new ModuleOperation { IdModulos = dosierConfigMod.IdModulos, IdOperaciones = editarOp.IdOperaciones, EsActivo = true };
        context.ModuleOperations.Add(dosierModOp);
        await context.SaveChangesAsync();

        var dosierAdminRole = new Role { CodigoRol = "DOSIER_ADMIN", Nombre = "Administrador DOSIER", EsActivo = true };
        var diitraDocenteRole = new Role { CodigoRol = RbacRoles.Docente, Nombre = RbacRoles.GetDisplayName(RbacRoles.Docente), EsActivo = true };
        context.Roles.AddRange(dosierAdminRole, diitraDocenteRole);
        await context.SaveChangesAsync();

        context.RoleModuleOperations.Add(new RoleModuleOperation
        {
            IdRol = dosierAdminRole.IdRol,
            IdModulosOperaciones = dosierModOp.IdModulosOperaciones,
            EsActivo = true
        });
        await context.SaveChangesAsync();
        await sut.AssignDefaultPermissionsToRoleAsync(diitraDocenteRole);

        var user = new User { IdSigafi = "1700000001", Nombre = "Docente Ejemplo", TablaSigafi = "profesor", Activo = true, Administrador = false };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        context.UserRoles.AddRange(
            new UserRole { IdUsuario = user.IdUsuario, IdRol = dosierAdminRole.IdRol, EsActivo = true },
            new UserRole { IdUsuario = user.IdUsuario, IdRol = diitraDocenteRole.IdRol, EsActivo = true }
        );
        await context.SaveChangesAsync();

        var rbac = await sut.GetUserRbacContextAsync(user.IdUsuario);

        // Solo debe ver su rol de DIITRA, NO DOSIER_ADMIN
        Assert.Single(rbac.RoleCodes);
        Assert.Contains(RbacRoles.Docente, rbac.RoleCodes);
        Assert.DoesNotContain("DOSIER_ADMIN", rbac.RoleCodes);
        Assert.False(rbac.IsAdmin);

        // NO debe heredar configuracion:editar desde DOSIER
        Assert.DoesNotContain("configuracion:editar", rbac.Permissions);
        Assert.False(await sut.HasPermissionAsync("1700000001", "configuracion:editar"));
        Assert.True(await sut.HasPermissionAsync("1700000001", "configuracion:ver"));

        // El claim SSO 'sistemas' sí refleja ambos sistemas activos en SIGAFI
        Assert.Contains("diitra", rbac.Sistemas);
        Assert.Contains("DOSIER", rbac.Sistemas);
    }

    // ─── Permisos estrictos por rol (sin escalación wildcard) ────────────────

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task AssignDefaultPermissions_Docente_NoRecibeAprobarNiAsignar()
    {
        await using var context = CreateInMemoryContext(nameof(AssignDefaultPermissions_Docente_NoRecibeAprobarNiAsignar));
        var sut = CreateSut(context);
        await sut.SeedRbacStructureAsync();

        var docenteRole = new Role { CodigoRol = RbacRoles.Docente, Nombre = "Docente Investigador DIITRA", EsActivo = true };
        context.Roles.Add(docenteRole);
        await context.SaveChangesAsync();

        await sut.AssignDefaultPermissionsToRoleAsync(docenteRole);

        var assignedPerms = await context.RoleModuleOperations
            .Include(rmo => rmo.ModuleOperation).ThenInclude(mo => mo.Module)
            .Include(rmo => rmo.ModuleOperation).ThenInclude(mo => mo.Operation)
            .Where(rmo => rmo.IdRol == docenteRole.IdRol && (rmo.EsActivo ?? true))
            .Select(rmo => (rmo.ModuleOperation.Module.Nombre + ":" + rmo.ModuleOperation.Operation.NombreOperacion).ToLower())
            .ToListAsync();

        Assert.Contains("proyectos:ver", assignedPerms);
        Assert.Contains("proyectos:crear", assignedPerms);
        Assert.Contains("proyectos:editar", assignedPerms);
        Assert.Contains("configuracion:ver", assignedPerms);

        // Permisos administrativos estrictamente prohibidos para docentes
        Assert.DoesNotContain("proyectos:aprobar", assignedPerms);
        Assert.DoesNotContain("proyectos:asignar", assignedPerms);
        Assert.DoesNotContain("convocatorias:crear", assignedPerms);
        Assert.DoesNotContain("usuarios:ver", assignedPerms);
        Assert.DoesNotContain("configuracion:editar", assignedPerms);
    }

    // ─── Bandera legacy usuarios.administrador NO escala privilegios ─────────

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task SynchronizeUserRoles_AdminLegacyDeOtroSistema_NoRecibeDiitraAdmin()
    {
        await using var context = CreateInMemoryContext(nameof(SynchronizeUserRoles_AdminLegacyDeOtroSistema_NoRecibeDiitraAdmin));
        var sut = CreateSut(context);
        await sut.SeedRbacStructureAsync();

        // Usuario con usuarios.administrador = true (ej. admin de GRECUH), pero sin rol DIITRA_ADMIN
        var user = new User
        {
            IdSigafi = "1700000002",
            Nombre = "Admin Grecuh Ejemplo",
            TablaSigafi = "profesor",
            Activo = true,
            Administrador = true
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        await sut.SynchronizeUserRolesAsync(user);
        var rbac = await sut.GetUserRbacContextAsync(user.IdUsuario);

        Assert.False(rbac.IsAdmin);
        Assert.DoesNotContain(RbacRoles.Admin, rbac.RoleCodes);
        Assert.Contains(RbacRoles.Docente, rbac.RoleCodes);
    }

    // ─── Respeto de revocación explícita en rbac_usuario_rol ─────────────────

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task SynchronizeUserRoles_RolRevocado_NoSeReasignaAutomaticamente()
    {
        await using var context = CreateInMemoryContext(nameof(SynchronizeUserRoles_RolRevocado_NoSeReasignaAutomaticamente));
        var sut = CreateSut(context);
        await sut.SeedRbacStructureAsync();

        var docenteRole = new Role { CodigoRol = RbacRoles.Docente, Nombre = "Docente Investigador DIITRA", EsActivo = true };
        var user = new User { IdSigafi = "1700000003", Nombre = "Usuario Revocado", TablaSigafi = "profesor", Activo = true };
        context.Roles.Add(docenteRole);
        context.Users.Add(user);
        await context.SaveChangesAsync();

        // Rol revocado explícitamente por un administrador (esActivo = false)
        context.UserRoles.Add(new UserRole { IdUsuario = user.IdUsuario, IdRol = docenteRole.IdRol, EsActivo = false });
        await context.SaveChangesAsync();

        await sut.SynchronizeUserRolesAsync(user);

        var allEntries = await context.UserRoles.Where(ur => ur.IdUsuario == user.IdUsuario).ToListAsync();
        Assert.Single(allEntries);
        Assert.False(allEntries[0].EsActivo);

        var rbac = await sut.GetUserRbacContextAsync(user.IdUsuario);
        Assert.Empty(rbac.RoleCodes);
        Assert.Empty(rbac.Permissions);
    }

    // ─── Cadena esActivo en SIGAFI ───────────────────────────────────────────

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task HasPermission_RolInactivoEnRbacRol_RetornaFalse()
    {
        await using var context = CreateInMemoryContext(nameof(HasPermission_RolInactivoEnRbacRol_RetornaFalse));
        var sut = CreateSut(context);
        await sut.SeedRbacStructureAsync();

        var inactiveRole = new Role { CodigoRol = RbacRoles.Admin, Nombre = "Admin Desactivado", EsActivo = false };
        var user = new User { IdSigafi = "1700000004", Nombre = "Usuario Test", TablaSigafi = "profesor", Activo = true };
        context.Roles.Add(inactiveRole);
        context.Users.Add(user);
        await context.SaveChangesAsync();

        await sut.AssignDefaultPermissionsToRoleAsync(inactiveRole);
        context.UserRoles.Add(new UserRole { IdUsuario = user.IdUsuario, IdRol = inactiveRole.IdRol, EsActivo = true });
        await context.SaveChangesAsync();

        Assert.False(await sut.HasPermissionAsync("1700000004", "proyectos:ver"));
        Assert.False(await sut.IsDiitraAdminBySigafiIdAsync("1700000004"));
    }

    // ─── PermissionHandler con ClaimTypes.Name != IdSigafi ───────────────────

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task PermissionHandler_ResuelvePorNameIdentifier_AunqueNameSeaNombreCompleto()
    {
        await using var context = CreateInMemoryContext(nameof(PermissionHandler_ResuelvePorNameIdentifier_AunqueNameSeaNombreCompleto));
        var sut = CreateSut(context);
        await sut.SeedRbacStructureAsync();

        var docenteRole = new Role { CodigoRol = RbacRoles.Docente, Nombre = "Docente Investigador DIITRA", EsActivo = true };
        var user = new User { IdSigafi = "1700000005", Nombre = "Docente Ejemplo Completo", TablaSigafi = "profesor", Activo = true };
        context.Roles.Add(docenteRole);
        context.Users.Add(user);
        await context.SaveChangesAsync();

        await sut.AssignDefaultPermissionsToRoleAsync(docenteRole);
        context.UserRoles.Add(new UserRole { IdUsuario = user.IdUsuario, IdRol = docenteRole.IdRol, EsActivo = true });
        await context.SaveChangesAsync();

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, "1700000005"),
            new Claim(ClaimTypes.Name, "Docente Ejemplo Completo")
        };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));

        var handler = new PermissionHandler(sut);

        // Permiso válido para docente
        var reqAllowed = new PermissionRequirement("proyectos:crear");
        var ctxAllowed = new AuthorizationHandlerContext(new[] { reqAllowed }, principal, null);
        await handler.HandleAsync(ctxAllowed);
        Assert.True(ctxAllowed.HasSucceeded);

        // Permiso prohibido para docente
        var reqDenied = new PermissionRequirement("proyectos:aprobar");
        var ctxDenied = new AuthorizationHandlerContext(new[] { reqDenied }, principal, null);
        await handler.HandleAsync(ctxDenied);
        Assert.False(ctxDenied.HasSucceeded);
    }

    // ─── Convención SIGAFI en minúsculas y compatibilidad case-insensitive ──

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task SeedRbacStructure_CreaSistemaModulosYOperacionesEnMinusculas()
    {
        await using var context = CreateInMemoryContext(nameof(SeedRbacStructure_CreaSistemaModulosYOperacionesEnMinusculas));
        var sut = CreateSut(context);

        await sut.SeedRbacStructureAsync();

        var system = await context.Systems.SingleAsync();
        Assert.Equal("diitra", system.Codigo);

        var modules = await context.Modules.Where(m => m.IdSistema == system.IdSistema).Select(m => m.Nombre).ToListAsync();
        Assert.All(modules, m => Assert.Equal(m.ToLowerInvariant(), m));
        Assert.Contains("proyectos", modules);
        Assert.Contains("convocatorias", modules);
        Assert.Contains("configuracion", modules);
        Assert.Contains("usuarios", modules);

        var ops = await context.Operations.Select(o => o.NombreOperacion).ToListAsync();
        Assert.All(ops, o => Assert.Equal(o.ToLowerInvariant(), o));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task GetUserRbacContext_RolAdminEnMayusculasLegacy_NormalizaADiitraAdmin()
    {
        await using var context = CreateInMemoryContext(nameof(GetUserRbacContext_RolAdminEnMayusculasLegacy_NormalizaADiitraAdmin));
        var sut = CreateSut(context);

        var legacySystem = new SystemEntity { Codigo = "DIITRA", Detalle = "DIITRA Legacy" };
        context.Systems.Add(legacySystem);
        await context.SaveChangesAsync();

        var legacyMod = new IdentityModule { IdSistema = legacySystem.IdSistema, Nombre = "PROYECTOS", EsActivo = true };
        var legacyOp = new IdentityOperation { NombreOperacion = "VER" };
        context.Modules.Add(legacyMod);
        context.Operations.Add(legacyOp);
        await context.SaveChangesAsync();

        var modOp = new ModuleOperation { IdModulos = legacyMod.IdModulos, IdOperaciones = legacyOp.IdOperaciones, EsActivo = true };
        var legacyAdminRole = new Role { CodigoRol = "DIITRA_ADMIN", Nombre = "Administrador DIITRA", EsActivo = true };
        var user = new User { IdSigafi = "1700000006", Nombre = "Admin Ejemplo", TablaSigafi = "profesor", Activo = true };
        context.ModuleOperations.Add(modOp);
        context.Roles.Add(legacyAdminRole);
        context.Users.Add(user);
        await context.SaveChangesAsync();

        context.RoleModuleOperations.Add(new RoleModuleOperation { IdRol = legacyAdminRole.IdRol, IdModulosOperaciones = modOp.IdModulosOperaciones, EsActivo = true });
        context.UserRoles.Add(new UserRole { IdUsuario = user.IdUsuario, IdRol = legacyAdminRole.IdRol, EsActivo = true });
        await context.SaveChangesAsync();

        var rbac = await sut.GetUserRbacContextAsync(user.IdUsuario);

        Assert.True(rbac.IsAdmin);
        Assert.Contains(RbacRoles.Admin, rbac.RoleCodes);
        Assert.Contains("proyectos:ver", rbac.Permissions);
        Assert.True(await sut.IsDiitraAdminBySigafiIdAsync("1700000006"));
        Assert.True(await sut.HasPermissionAsync("1700000006", "proyectos:ver"));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task SuperAdminConfigurado_SinRolEnBd_TieneAccesoYPermisosSiEstaActivo()
    {
        await using var context = CreateInMemoryContext(nameof(SuperAdminConfigurado_SinRolEnBd_TieneAccesoYPermisosSiEstaActivo));
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Security:SuperAdminCedula"] = "1700000099"
            })
            .Build();
        var sut = new RbacService(context, config);

        context.Users.Add(new User
        {
            IdSigafi = "1700000099",
            Nombre = "SuperAdmin Ejemplo",
            TablaSigafi = "profesor",
            Activo = true
        });
        await context.SaveChangesAsync();

        Assert.True(await sut.IsDiitraAdminBySigafiIdAsync("1700000099"));
        Assert.True(await sut.HasPermissionAsync("1700000099", "usuarios:ver"));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "RBAC")]
    public async Task SuperAdminConfigurado_UsuarioInactivo_RetornaFalse()
    {
        await using var context = CreateInMemoryContext(nameof(SuperAdminConfigurado_UsuarioInactivo_RetornaFalse));
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Security:SuperAdminCedula"] = "1700000098"
            })
            .Build();
        var sut = new RbacService(context, config);

        context.Users.Add(new User
        {
            IdSigafi = "1700000098",
            Nombre = "SuperAdmin Inactivo Ejemplo",
            TablaSigafi = "profesor",
            Activo = false
        });
        await context.SaveChangesAsync();

        Assert.False(await sut.IsDiitraAdminBySigafiIdAsync("1700000098"));
        Assert.False(await sut.HasPermissionAsync("1700000098", "usuarios:ver"));
    }
}
