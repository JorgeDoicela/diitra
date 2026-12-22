export interface ProjectCollaborationProfile {
    isCollaborative: boolean;
    hasMultipleResearchers: boolean;
    hasResearchGroup: boolean;
    activeResearchersCount: number;
}

export type CollaborationChatVisibilityReason =
    | 'admin_direct_channel'
    | 'team_or_group'
    | 'admin_messages_present'
    | 'solo_author';

export interface CollaborationChatVisibilityContext {
    isAdmin: boolean;
    formData?: Record<string, unknown> | null;
    hasExistingChatMessages?: boolean;
}

export interface CollaborationChatVisibilityResult extends ProjectCollaborationProfile {
    visible: boolean;
    reason: CollaborationChatVisibilityReason;
}

const AUDIT_COMMENT_PATTERN = /^\[([^\]\r\n]*)\][ \t]*\(([^)\r\n]*)\):[^\r\n]*$/;

/**
 * Determina si un comentario pertenece al flujo estructurado de auditoría/correcciones
 * en lugar del chat conversacional.
 */
export function isAuditCommentContent(content: unknown): boolean {
    return typeof content === 'string' && AUDIT_COMMENT_PATTERN.test(content);
}

/**
 * Verifica si una lista de comentarios contiene al menos un mensaje conversacional de chat.
 */
export function hasConversationalChatMessages(comments: unknown): boolean {
    if (!Array.isArray(comments)) return false;
    return comments.some((item) => {
        if (!item || typeof item !== 'object') return false;
        const record = item as Record<string, unknown>;
        const text = record.contenido ?? record.Contenido;
        return typeof text === 'string' && text.trim().length > 0 && !isAuditCommentContent(text);
    });
}

function isResearcherActive(entry: unknown): boolean {
    if (!entry || typeof entry !== 'object') return false;
    const record = entry as Record<string, unknown>;
    if (record.Activo === false || record.activo === false) {
        return false;
    }
    return true;
}

function getActiveResearchersCount(formData?: Record<string, unknown> | null): number {
    if (!formData) return 0;
    const rawList = formData.Investigadores ?? formData.investigadores;
    if (!Array.isArray(rawList)) return 0;
    return rawList.filter(isResearcherActive).length;
}

function detectResearchGroup(formData?: Record<string, unknown> | null): boolean {
    if (!formData) return false;

    const rawTipo = formData.GrupoInvestigacionTipo ?? formData.grupo_investigacion_tipo ?? formData.grupoInvestigacionTipo;
    if (typeof rawTipo === 'string') {
        const normalized = rawTipo.trim().toUpperCase();
        if (normalized === 'SI' || normalized === 'SÍ') return true;
        if (normalized === 'NO') return false;
    }

    const hasFlag = formData.TieneGrupoInvestigacion ?? formData.tiene_grupo_investigacion ?? formData.tieneGrupoInvestigacion;
    if (hasFlag === true) return true;

    const rawUuid = formData.GrupoInvestigacionUuid ?? formData.grupo_investigacion_uuid ?? formData.grupoInvestigacionUuid;
    if (typeof rawUuid === 'string' && rawUuid.trim().length > 0) return true;

    return false;
}

/**
 * Única Fuente de Verdad (SSOT) para determinar si un proyecto/documento
 * opera en modalidad colaborativa (más de un investigador activo o vinculado a un grupo).
 */
export function resolveProjectCollaborationProfile(
    formData?: Record<string, unknown> | null
): ProjectCollaborationProfile {
    const activeResearchersCount = getActiveResearchersCount(formData);
    const hasMultipleResearchers = activeResearchersCount > 1;
    const hasResearchGroup = detectResearchGroup(formData);

    return {
        isCollaborative: hasMultipleResearchers || hasResearchGroup,
        hasMultipleResearchers,
        hasResearchGroup,
        activeResearchersCount,
    };
}

/**
 * Determina la visibilidad exclusiva de la pestaña de Chat dentro del panel de colaboración,
 * manteniendo siempre disponibles las demás herramientas (Estado, Actividad, Correcciones):
 * - Visible para administradores (canal directo con el investigador o equipo).
 * - Visible cuando el proyecto tiene equipo (>1 investigador activo) o grupo de investigación.
 * - Visible para el autor individual únicamente si existen mensajes conversacionales (ej. enviados por un admin).
 * - Oculta cuando el autor trabaja solo y no hay mensajes de chat.
 */
export function resolveCollaborationChatVisibility(
    context: CollaborationChatVisibilityContext
): CollaborationChatVisibilityResult {
    const profile = resolveProjectCollaborationProfile(context.formData);

    if (context.isAdmin) {
        return {
            ...profile,
            visible: true,
            reason: 'admin_direct_channel',
        };
    }

    if (profile.isCollaborative) {
        return {
            ...profile,
            visible: true,
            reason: 'team_or_group',
        };
    }

    if (context.hasExistingChatMessages) {
        return {
            ...profile,
            visible: true,
            reason: 'admin_messages_present',
        };
    }

    return {
        ...profile,
        visible: false,
        reason: 'solo_author',
    };
}
