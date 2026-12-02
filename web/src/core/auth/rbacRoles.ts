/**
 * Única fuente de verdad (SSOT) para el sistema DIITRA y sus códigos de rol en el RBAC de SIGAFI.
 * Convención institucional SIGAFI: minúsculas en snake_case (grecuh_admin, bien_admin, gacad_admin, bita_admin, diitra_admin).
 */
export const RBAC_SYSTEM_CODE = 'diitra' as const;

export const RBAC_ROLES = {
    ADMIN: 'diitra_admin',
    DOCENTE: 'diitra_docente',
    ESTUDIANTE: 'diitra_estudiante',
    REVISOR_EXTERNO: 'diitra_revisor_externo',
} as const;

export type DiitraRoleCode = (typeof RBAC_ROLES)[keyof typeof RBAC_ROLES];

export function normalizeRoleCode(role?: string | null): string {
    return (role ?? '').trim().toLowerCase();
}

export function hasRoleCode(roles: readonly string[] | undefined | null, target: string): boolean {
    if (!roles || roles.length === 0) return false;
    const normalizedTarget = normalizeRoleCode(target);
    return roles.some(r => normalizeRoleCode(r) === normalizedTarget);
}

export function isAdminRole(role?: string | null): boolean {
    return normalizeRoleCode(role) === RBAC_ROLES.ADMIN;
}
