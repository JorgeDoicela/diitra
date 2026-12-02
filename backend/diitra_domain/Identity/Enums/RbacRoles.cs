namespace diitra_domain.Identity.Enums;

/// <summary>
/// Única fuente de verdad (SSOT) para el sistema DIITRA y sus códigos de rol en el RBAC de SIGAFI.
/// Convención institucional SIGAFI: minúsculas en snake_case (grecuh_admin, bien_admin, gacad_admin, bita_admin, diitra_admin).
/// </summary>
public static class RbacRoles
{
    public const string SystemCode = "diitra";
    public const string SystemDetail = "Dpto. Investigación e Innovación Traversari";

    public const string Admin = "diitra_admin";
    public const string Docente = "diitra_docente";
    public const string Estudiante = "diitra_estudiante";
    public const string RevisorExterno = "diitra_revisor_externo";

    /// <summary>
    /// Cadena lista para [Authorize(Roles = RbacRoles.AdminRoles)].
    /// Al igual que los demás sistemas de SIGAFI, existe un único rol de administración del sistema (diitra_admin).
    /// </summary>
    public const string AdminRoles = Admin;

    public static readonly IReadOnlyList<string> AdminRoleCodes = new[]
    {
        Admin
    };

    public static readonly IReadOnlyList<string> AllRoleCodes = new[]
    {
        Admin,
        Docente,
        RevisorExterno,
        Estudiante
    };

    public static string NormalizeCode(string? roleCode)
        => string.IsNullOrWhiteSpace(roleCode) ? string.Empty : roleCode.Trim().ToLowerInvariant();

    public static bool IsAdminCode(string? roleCode)
        => string.Equals(NormalizeCode(roleCode), Admin, StringComparison.Ordinal);

    public static string GetDisplayName(string roleCode) => NormalizeCode(roleCode) switch
    {
        Admin => "Administrador DIITRA",
        Docente => "Docente Investigador DIITRA",
        Estudiante => "Estudiante DIITRA",
        RevisorExterno => "Revisor Externo DIITRA",
        _ => roleCode ?? string.Empty
    };

    /// <summary>
    /// Prioridad jerárquica para resolver el rol principal dentro de DIITRA.
    /// Menor valor numérico = mayor prioridad.
    /// </summary>
    public static int GetPriority(string roleCode) => NormalizeCode(roleCode) switch
    {
        Admin => 1,
        Docente => 2,
        RevisorExterno => 3,
        Estudiante => 4,
        _ => 100
    };
}
