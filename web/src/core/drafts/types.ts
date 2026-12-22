export type DraftRestoreMode = 'prompt' | 'auto';

export type DraftActionType = 'new' | 'edit';

export type DraftSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface DraftEnvelope<T> {
    version: number;
    draftId: string;
    userScope: string;
    label: string;
    actionType?: DraftActionType;
    entityId?: string;
    timestamp: number;
    expiresAt: number;
    data: T;
}

export interface DraftMeta {
    draftId: string;
    label: string;
    actionType?: DraftActionType;
    entityId?: string;
    timestamp: number;
}

export interface UseFormDraftOptions<T> {
    /** Identificador único y estable del borrador (ej. 'preproposal:new', 'group:edit:uuid') */
    draftId: string | null;
    /** Estado actual del formulario */
    data: T;
    /** Estado base/inicial contra el cual se evalúa si existen cambios reales */
    baseline: T;
    /** Callback para aplicar los datos restaurados al formulario */
    onRestore: (restored: T) => void;
    /** Callback opcional para resetear el formulario al descartar (por defecto llama onRestore(baseline)) */
    onReset?: () => void;
    /** Etiqueta legible para mostrar en los banners (ej. título de la propuesta o grupo) */
    getLabel: (data: T) => string;
    /** Validador opcional para rechazar estructuras corruptas o incompatibles */
    validate?: (raw: unknown) => raw is T;
    /** Comparador personalizado de cambios respecto al baseline */
    isDirty?: (current: T, baseline: T) => boolean;
    /** Versión de esquema del borrador (default: 1) */
    version?: number;
    /** Controla si el hook está activo (ej. isOpen && !loading && !readOnly) */
    enabled?: boolean;
    /** 'prompt' muestra aviso para restaurar/descartar; 'auto' restaura automáticamente y muestra aviso */
    mode?: DraftRestoreMode;
    /** Fuerza la restauración inmediata al activarse (útil al abrir desde un banner externo) */
    restoreOnOpen?: boolean;
    /** Tipo de operación para distinguir creación vs edición en banners externos */
    actionType?: DraftActionType;
    /** UUID o identificador de la entidad editada (si aplica) */
    entityId?: string;
    /** Tiempo de espera (ms) antes de persistir cambios en localStorage (default: 400) */
    debounceMs?: number;
    /** Tiempo de vida del borrador en ms (default: 7 días) */
    ttlMs?: number;
}

export interface UseFormDraftResult {
    /** Existe un borrador pendiente de decisión (solo en modo 'prompt') */
    hasPendingDraft: boolean;
    /** Metadatos del borrador pendiente o restaurado */
    draftMeta: DraftMeta | null;
    /** Indica si el borrador fue restaurado en el formulario actual */
    isRestored: boolean;
    /** Indica si el estado actual del formulario difiere del baseline */
    isDirty: boolean;
    /** Estado real del ciclo de autoguardado local */
    saveStatus: DraftSaveStatus;
    /** Timestamp (ms) del último autoguardado exitoso en esta sesión */
    lastSavedAt: number | null;
    /** Indica si el usuario ocultó visualmente el aviso de borrador restaurado */
    noticeDismissed: boolean;
    /** Restaura el borrador guardado en el formulario */
    restore: () => void;
    /** Descarta el borrador y restablece el formulario al baseline */
    discard: () => void;
    /** Limpia el borrador del almacenamiento sin resetear el formulario (usar tras guardar en backend) */
    clear: () => void;
    /** Fuerza la escritura inmediata de cualquier cambio pendiente en el debounce */
    flush: () => void;
    /** Oculta el aviso de borrador restaurado sin descartar los datos */
    dismissNotice: () => void;
}
