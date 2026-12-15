import type { DraftEnvelope, DraftMeta } from './types';

export const DRAFT_STORAGE_PREFIX = 'diitra:draft:v1:';
export const DRAFT_CHANGED_EVENT = 'diitra:drafts-changed';
export const DEFAULT_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

const LEGACY_CLEANUP_FLAG = 'diitra:drafts:legacy_cleaned_v1';

const LEGACY_EXACT_KEYS = [
    'preproposal_form_draft',
    'preproposal_draft_metadata',
    'groups_draft_metadata',
    'new_group_form_draft',
    'convocatoria_draft_metadata',
    'new_convocatoria_form_draft',
    'user_metadata_draft_metadata',
    'external_draft_metadata',
    'new_external_form_draft',
];

const LEGACY_PREFIXES = [
    'edit_group_form_draft_',
    'edit_convocatoria_form_draft_',
    'edit_user_metadata_draft_',
    'diitra_peer_review_draft_',
];

export interface DraftUserLike {
    id_referencia?: string | null;
    id_sigafi?: string | null;
    idSigafi?: string | null;
    id_usuario?: number | null;
    id?: number | null;
}

export function resolveUserScope(user: DraftUserLike | null | undefined): string | null {
    if (!user) return null;
    const raw =
        user.id_referencia ||
        user.id_sigafi ||
        user.idSigafi ||
        (user.id_usuario != null ? String(user.id_usuario) : '') ||
        (user.id != null ? String(user.id) : '');

    const trimmed = String(raw).trim();
    return trimmed.length > 0 ? trimmed : null;
}

export function buildDraftKey(userScope: string, draftId: string): string {
    return `${DRAFT_STORAGE_PREFIX}${encodeURIComponent(userScope)}:${draftId}`;
}

export function buildUserPrefix(userScope: string): string {
    return `${DRAFT_STORAGE_PREFIX}${encodeURIComponent(userScope)}:`;
}

function emitDraftChanged(userScope: string, draftId: string): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
        new CustomEvent(DRAFT_CHANGED_EVENT, {
            detail: { userScope, draftId },
        })
    );
}

function safeGetStorage(): Storage | null {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        return window.localStorage;
    } catch {
        return null;
    }
}

/**
 * Comparación estructural profunda y determinista (ignora el orden de claves en objetos).
 */
export function stableEqual(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) return true;
    if (typeof a !== typeof b || a === null || b === null) return false;

    if (Array.isArray(a) || Array.isArray(b)) {
        if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
            if (!stableEqual(a[i], b[i])) return false;
        }
        return true;
    }

    if (typeof a === 'object' && typeof b === 'object') {
        const objA = a as Record<string, unknown>;
        const objB = b as Record<string, unknown>;
        const keysA = Object.keys(objA).filter(k => objA[k] !== undefined);
        const keysB = Object.keys(objB).filter(k => objB[k] !== undefined);
        if (keysA.length !== keysB.length) return false;
        for (const key of keysA) {
            if (!Object.prototype.hasOwnProperty.call(objB, key)) return false;
            if (!stableEqual(objA[key], objB[key])) return false;
        }
        return true;
    }

    return false;
}

function isValidEnvelope(raw: unknown): raw is DraftEnvelope<unknown> {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    return (
        typeof obj.version === 'number' &&
        typeof obj.draftId === 'string' &&
        typeof obj.userScope === 'string' &&
        typeof obj.label === 'string' &&
        typeof obj.timestamp === 'number' &&
        typeof obj.expiresAt === 'number' &&
        'data' in obj
    );
}

export function readDraft<T>(
    userScope: string | null,
    draftId: string,
    expectedVersion = 1,
    validate?: (raw: unknown) => raw is T
): DraftEnvelope<T> | null {
    if (!userScope) return null;
    const storage = safeGetStorage();
    if (!storage) return null;

    const key = buildDraftKey(userScope, draftId);
    const rawStr = storage.getItem(key);
    if (!rawStr) return null;

    try {
        const parsed: unknown = JSON.parse(rawStr);
        if (!isValidEnvelope(parsed)) {
            storage.removeItem(key);
            return null;
        }

        if (parsed.version !== expectedVersion || Date.now() > parsed.expiresAt) {
            storage.removeItem(key);
            return null;
        }

        if (validate && !validate(parsed.data)) {
            storage.removeItem(key);
            return null;
        }

        return parsed as DraftEnvelope<T>;
    } catch {
        storage.removeItem(key);
        return null;
    }
}

export function writeDraft<T>(
    userScope: string | null,
    draftId: string,
    payload: {
        data: T;
        label: string;
        version?: number;
        actionType?: 'new' | 'edit';
        entityId?: string;
        ttlMs?: number;
    }
): DraftEnvelope<T> | null {
    if (!userScope) return null;
    const storage = safeGetStorage();
    if (!storage) return null;

    const now = Date.now();
    const envelope: DraftEnvelope<T> = {
        version: payload.version ?? 1,
        draftId,
        userScope,
        label: payload.label.trim() || 'Borrador sin título',
        actionType: payload.actionType,
        entityId: payload.entityId,
        timestamp: now,
        expiresAt: now + (payload.ttlMs ?? DEFAULT_DRAFT_TTL_MS),
        data: payload.data,
    };

    const key = buildDraftKey(userScope, draftId);
    const serialized = JSON.stringify(envelope);

    try {
        storage.setItem(key, serialized);
        emitDraftChanged(userScope, draftId);
        return envelope;
    } catch {
        // Reintento defensivo ante QuotaExceededError: purgar expirados y el borrador más antiguo
        purgeExpiredDrafts();
        try {
            storage.setItem(key, serialized);
            emitDraftChanged(userScope, draftId);
            return envelope;
        } catch {
            evictOldestDraft(userScope, key);
            try {
                storage.setItem(key, serialized);
                emitDraftChanged(userScope, draftId);
                return envelope;
            } catch {
                return null;
            }
        }
    }
}

export function removeDraft(userScope: string | null, draftId: string): void {
    if (!userScope) return;
    const storage = safeGetStorage();
    if (!storage) return;

    const key = buildDraftKey(userScope, draftId);
    if (storage.getItem(key) !== null) {
        storage.removeItem(key);
        emitDraftChanged(userScope, draftId);
    }
}

export function listDraftsByPrefix(
    userScope: string | null,
    draftIdPrefix: string
): DraftMeta[] {
    if (!userScope) return [];
    const storage = safeGetStorage();
    if (!storage) return [];

    const fullPrefix = `${buildUserPrefix(userScope)}${draftIdPrefix}`;
    const results: DraftMeta[] = [];
    const keysToRemove: string[] = [];
    const now = Date.now();

    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key || !key.startsWith(fullPrefix)) continue;

        const rawStr = storage.getItem(key);
        if (!rawStr) continue;

        try {
            const parsed: unknown = JSON.parse(rawStr);
            if (!isValidEnvelope(parsed) || now > parsed.expiresAt) {
                keysToRemove.push(key);
                continue;
            }
            results.push({
                draftId: parsed.draftId,
                label: parsed.label,
                actionType: parsed.actionType,
                entityId: parsed.entityId,
                timestamp: parsed.timestamp,
            });
        } catch {
            keysToRemove.push(key);
        }
    }

    keysToRemove.forEach(k => storage.removeItem(k));

    return results.sort((a, b) => b.timestamp - a.timestamp);
}

export function purgeExpiredDrafts(): number {
    const storage = safeGetStorage();
    if (!storage) return 0;

    const now = Date.now();
    const toRemove: string[] = [];

    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key || !key.startsWith(DRAFT_STORAGE_PREFIX)) continue;

        const rawStr = storage.getItem(key);
        if (!rawStr) continue;

        try {
            const parsed: unknown = JSON.parse(rawStr);
            if (!isValidEnvelope(parsed) || now > parsed.expiresAt) {
                toRemove.push(key);
            }
        } catch {
            toRemove.push(key);
        }
    }

    toRemove.forEach(k => storage.removeItem(k));
    return toRemove.length;
}

function evictOldestDraft(userScope: string, excludeKey: string): void {
    const storage = safeGetStorage();
    if (!storage) return;

    const userPrefix = buildUserPrefix(userScope);
    let oldestKey: string | null = null;
    let oldestTs = Infinity;

    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key || !key.startsWith(userPrefix) || key === excludeKey) continue;

        try {
            const parsed = JSON.parse(storage.getItem(key) || '');
            const ts = typeof parsed?.timestamp === 'number' ? parsed.timestamp : 0;
            if (ts < oldestTs) {
                oldestTs = ts;
                oldestKey = key;
            }
        } catch {
            storage.removeItem(key);
            return;
        }
    }

    if (oldestKey) {
        storage.removeItem(oldestKey);
    }
}

/**
 * Limpia claves legacy sin namespace de usuario (una sola vez por navegador)
 * para evitar residuos antiguos tras la migración al motor unificado.
 */
export function purgeLegacyDraftKeysOnce(): void {
    const storage = safeGetStorage();
    if (!storage) return;

    if (storage.getItem(LEGACY_CLEANUP_FLAG) === '1') return;

    LEGACY_EXACT_KEYS.forEach(k => storage.removeItem(k));

    const prefixedToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key) continue;
        if (LEGACY_PREFIXES.some(prefix => key.startsWith(prefix))) {
            prefixedToRemove.push(key);
        }
    }
    prefixedToRemove.forEach(k => storage.removeItem(k));

    try {
        storage.setItem(LEGACY_CLEANUP_FLAG, '1');
    } catch {
        // Ignorar si el almacenamiento está lleno
    }
}

export function formatDraftTimestamp(timestamp?: number | null): string | null {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return null;

    const diffMs = Date.now() - timestamp;
    const timePart = date.toLocaleTimeString('es-EC', {
        hour: '2-digit',
        minute: '2-digit',
    });

    if (diffMs >= 0 && diffMs < 60_000) {
        return `Guardado automáticamente hace unos segundos (${timePart})`;
    }
    if (diffMs >= 60_000 && diffMs < 3_600_000) {
        const mins = Math.floor(diffMs / 60_000);
        return `Guardado automáticamente hace ${mins} min (${timePart})`;
    }

    const datePart = date.toLocaleDateString('es-EC');
    return `Guardado automáticamente el ${datePart} a las ${timePart}`;
}
