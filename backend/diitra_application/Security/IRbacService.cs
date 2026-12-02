using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;

namespace diitra_application.Security;

/// <summary>
/// Contexto RBAC efectivo de un usuario dentro del sistema DIITRA,
/// estrictamente aislado de otros sistemas registrados en SIGAFI.
/// </summary>
public sealed class UserRbacContext
{
    public List<string> RoleNames { get; init; } = new();
    public List<string> RoleCodes { get; init; } = new();
    public string PrimaryRoleName { get; init; } = "Usuario";
    public string? PrimaryRoleCode { get; init; }
    public List<string> Permissions { get; init; } = new();
    public List<string> Sistemas { get; init; } = new();
    public bool IsAdmin { get; init; }
}

public interface IRbacService
{
    Task SeedRbacStructureAsync();
    Task SynchronizeUserRolesAsync(User user);
    Task AssignDefaultPermissionsToRoleAsync(Role role);
    Task<UserRbacContext> GetUserRbacContextAsync(int idUsuario);
    Task<bool> HasPermissionAsync(string idSigafi, string permission);
    Task<bool> IsDiitraAdminBySigafiIdAsync(string idSigafi);
    Task<string> GetPrimaryDiitraRoleCodeAsync(int idUsuario, string fallbackRoleCode = RbacRoles.Docente);
}
