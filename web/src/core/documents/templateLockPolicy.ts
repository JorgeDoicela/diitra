export type TemplateLockMode = 'admin_only' | 'nobody';

export interface FieldLockRule {
    locked: boolean;
    mode?: TemplateLockMode;
    reason?: string;
}

export type LockedFieldsMap = Record<string, boolean | FieldLockRule>;

export interface TemplateLockableConfig {
    lockedInWorkspace?: boolean;
    lockMode?: TemplateLockMode;
    lockReason?: string;
    lockedFields?: LockedFieldsMap;
    // Snake_case fallbacks from backend serialization
    locked_in_workspace?: boolean;
    lock_mode?: TemplateLockMode;
    lock_reason?: string;
    locked_fields?: LockedFieldsMap;
}

export interface GeneralSubfieldDef {
    fieldKey: string;
    label: string;
}

export interface GeneralCoreFieldGroup {
    coreKey: string;
    subfields: GeneralSubfieldDef[];
}

/**
 * Mapa de correspondencia entre las claves de grupo de ProjectGeneralProperties
 * y los fieldKeys reales renderizados en GeneralSection.
 * Permite bloquear tanto un grupo entero como cada subcampo individualmente.
 */
export const GENERAL_FIELD_GROUPS: Record<string, GeneralSubfieldDef[]> = {
    showTitulo: [{ fieldKey: 'Titulo', label: 'Nombre del Proyecto' }],
    showCodigo: [{ fieldKey: 'CodigoProyecto', label: 'Código del Proyecto' }],
    showPrograma: [{ fieldKey: 'Programa', label: 'Programa de Investigación' }],
    showGrupo: [
        { fieldKey: 'GrupoInvestigacionTipo', label: '¿Grupo de Investigación?' },
        { fieldKey: 'GrupoInvestigacionNombre', label: 'Grupo de Investigación vinculante' },
    ],
    showLinea: [
        { fieldKey: 'Dominio', label: 'Dominio Académico' },
        { fieldKey: 'LineaInvestigacion', label: 'Línea de Investigación' },
        { fieldKey: 'SublineaInvestigacion', label: 'Sublínea de Investigación' },
    ],
    showTipo: [{ fieldKey: 'TipoInvestigacion', label: 'Tipo de Investigación' }],
    showCaces: [
        { fieldKey: 'CampoAmplio', label: 'Campo Amplio' },
        { fieldKey: 'CampoEspecifico', label: 'Campo Específico' },
        { fieldKey: 'CampoDetallado', label: 'Campo Detallado' },
    ],
    showVinculacion: [{ fieldKey: 'VinculacionSociedad', label: 'Vinculación con la Sociedad' }],
    showCarrera: [{ fieldKey: 'IdCarrera', label: 'Carrera / Unidad Académica' }],
    showConvocatoria: [{ fieldKey: 'IdConvocatoria', label: 'Convocatoria Activa' }],
    showDirector: [{ fieldKey: 'DirectorProyecto', label: 'Director del Proyecto' }],
    showFechas: [
        { fieldKey: 'Periodo', label: 'Periodo Académico' },
        { fieldKey: 'FechaPresentacion', label: 'Fecha de Presentación' },
        { fieldKey: 'FechaInicio', label: 'Fecha de Inicio' },
        { fieldKey: 'FechaFin', label: 'Fecha de Finalización' },
        { fieldKey: 'TiempoEjecucion', label: 'Tiempo Estimado de Ejecución' },
    ],
};

function getLockedFieldsMap(config?: TemplateLockableConfig | null): LockedFieldsMap | undefined {
    if (!config) return undefined;
    return config.lockedFields ?? config.locked_fields;
}

function getSectionLockMode(config?: TemplateLockableConfig | null): TemplateLockMode {
    const mode = config?.lockMode ?? config?.lock_mode;
    return mode === 'nobody' ? 'nobody' : 'admin_only';
}

function normalizeRule(entry: boolean | FieldLockRule | undefined): FieldLockRule | null {
    if (entry === true) return { locked: true };
    if (entry && typeof entry === 'object' && entry.locked) return entry;
    return null;
}

/**
 * Determina si una sección completa está bloqueada por configuración de plantilla
 * para el usuario actual (respetando el modo admin_only vs nobody).
 */
export function isSectionTemplateLocked(
    config: TemplateLockableConfig | null | undefined,
    isAdmin: boolean
): boolean {
    if (!config) return false;
    const isLocked = Boolean(config.lockedInWorkspace ?? config.locked_in_workspace);
    if (!isLocked) return false;
    const mode = getSectionLockMode(config);
    return mode === 'nobody' ? true : !isAdmin;
}

/**
 * Obtiene el motivo descriptivo configurado para el bloqueo de una sección.
 */
export function getSectionTemplateLockReason(
    config: TemplateLockableConfig | null | undefined
): string | undefined {
    if (!config) return undefined;
    const reason = (config.lockReason ?? config.lock_reason)?.trim();
    return reason || undefined;
}

/**
 * Determina si un campo específico (o su grupo contenedor) está bloqueado por
 * configuración de plantilla para el usuario actual.
 */
export function isFieldTemplateLocked(
    config: TemplateLockableConfig | null | undefined,
    fieldKey: string,
    isAdmin: boolean,
    groupKey?: string
): boolean {
    if (!config) return false;
    if (isSectionTemplateLocked(config, isAdmin)) return true;

    const map = getLockedFieldsMap(config);
    if (!map) return false;

    const directRule = normalizeRule(map[fieldKey]);
    const groupRule = groupKey ? normalizeRule(map[groupKey]) : null;
    const activeRule = directRule ?? groupRule;

    if (!activeRule || !activeRule.locked) return false;

    const effectiveMode = activeRule.mode ?? getSectionLockMode(config);
    return effectiveMode === 'nobody' ? true : !isAdmin;
}

/**
 * Obtiene el texto explicativo (tooltip) para un campo bloqueado por plantilla.
 */
export function getFieldTemplateLockReason(
    config: TemplateLockableConfig | null | undefined,
    fieldKey: string,
    groupKey?: string
): string {
    const map = getLockedFieldsMap(config);
    const directRule = map ? normalizeRule(map[fieldKey]) : null;
    const groupRule = map && groupKey ? normalizeRule(map[groupKey]) : null;
    const customReason = directRule?.reason?.trim() || groupRule?.reason?.trim() || getSectionTemplateLockReason(config);

    if (customReason) return customReason;
    return 'Campo protegido por configuración de la plantilla institucional';
}

/**
 * Verifica si un item con propiedad `locked` (ej. TechnicalSubsection, ImpactCategory,
 * IdentificationField) está bloqueado para el usuario actual.
 */
export function isItemTemplateLocked(
    item: { locked?: boolean; lockMode?: TemplateLockMode } | null | undefined,
    sectionConfig: TemplateLockableConfig | null | undefined,
    isAdmin: boolean
): boolean {
    if (isSectionTemplateLocked(sectionConfig, isAdmin)) return true;
    if (!item?.locked) return false;
    const mode = item.lockMode ?? getSectionLockMode(sectionConfig);
    return mode === 'nobody' ? true : !isAdmin;
}

/**
 * Consulta para la UI del Editor de Plantillas: verifica si un fieldKey está marcado como bloqueado.
 */
export function isFieldConfiguredLocked(
    config: TemplateLockableConfig | null | undefined,
    fieldKey: string
): boolean {
    const map = getLockedFieldsMap(config);
    if (!map) return false;
    return Boolean(normalizeRule(map[fieldKey])?.locked);
}

/**
 * Consulta para la UI del Editor de Plantillas: estado de bloqueo de un grupo de campos
 * ('none' | 'partial' | 'all').
 */
export function getGroupLockState(
    config: TemplateLockableConfig | null | undefined,
    coreKey: string
): 'none' | 'partial' | 'all' {
    const subfields = GENERAL_FIELD_GROUPS[coreKey];
    if (!subfields || subfields.length === 0) {
        return isFieldConfiguredLocked(config, coreKey) ? 'all' : 'none';
    }
    const lockedCount = subfields.filter(sf => isFieldConfiguredLocked(config, sf.fieldKey)).length;
    if (lockedCount === 0) return 'none';
    if (lockedCount === subfields.length) return 'all';
    return 'partial';
}

/**
 * Devuelve una copia inmutable del mapa `lockedFields` activando o desactivando
 * uno o varios fieldKeys sin mutar el objeto original.
 */
export function setFieldsLockState(
    currentMap: LockedFieldsMap | undefined,
    fieldKeys: string[],
    locked: boolean
): LockedFieldsMap {
    const next: LockedFieldsMap = { ...(currentMap || {}) };
    for (const key of fieldKeys) {
        if (locked) {
            next[key] = true;
        } else {
            delete next[key];
        }
    }
    return next;
}
