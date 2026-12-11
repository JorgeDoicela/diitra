import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../api/AuthContext';
import {
    DRAFT_CHANGED_EVENT,
    listDraftsByPrefix,
    removeDraft,
    resolveUserScope,
    purgeLegacyDraftKeysOnce,
} from './draftStorage';
import type { DraftMeta } from './types';

export interface UseExternalDraftResult {
    /** Borrador más reciente que coincide con el prefijo (o null si no existe ninguno) */
    latestDraft: DraftMeta | null;
    /** Todos los borradores vigentes que coinciden con el prefijo, ordenados del más reciente al más antiguo */
    drafts: DraftMeta[];
    /** Elimina un borrador específico por su draftId */
    discardDraft: (draftId?: string) => void;
    /** Elimina todos los borradores que coinciden con el prefijo */
    discardAll: () => void;
    /** Fuerza una relectura manual */
    refresh: () => void;
}

/**
 * Hook ligero para páginas contenedoras (ej. MyProjectsPage, GroupsPage, ConvocatoriasPage)
 * que necesitan detectar en tiempo real borradores guardados en modales o drawers.
 */
export function useExternalDraft(
    draftIdOrPrefix: string,
    enabled = true
): UseExternalDraftResult {
    const { user } = useAuth();
    const userScope = resolveUserScope(user);
    const [drafts, setDrafts] = useState<DraftMeta[]>([]);

    const refresh = useCallback(() => {
        if (!enabled || !userScope) {
            setDrafts([]);
            return;
        }
        setDrafts(listDraftsByPrefix(userScope, draftIdOrPrefix));
    }, [enabled, userScope, draftIdOrPrefix]);

    useEffect(() => {
        purgeLegacyDraftKeysOnce();
        refresh();

        if (!enabled || !userScope) return;

        const handleCustomEvent = () => refresh();
        const handleStorageEvent = (e: StorageEvent) => {
            if (!e.key || e.key.includes(draftIdOrPrefix)) {
                refresh();
            }
        };

        window.addEventListener(DRAFT_CHANGED_EVENT, handleCustomEvent);
        window.addEventListener('storage', handleStorageEvent);

        return () => {
            window.removeEventListener(DRAFT_CHANGED_EVENT, handleCustomEvent);
            window.removeEventListener('storage', handleStorageEvent);
        };
    }, [enabled, userScope, draftIdOrPrefix, refresh]);

    const discardDraft = useCallback(
        (targetDraftId?: string) => {
            if (!userScope) return;
            const idToRemove = targetDraftId ?? drafts[0]?.draftId;
            if (!idToRemove) return;
            removeDraft(userScope, idToRemove);
        },
        [userScope, drafts]
    );

    const discardAll = useCallback(() => {
        if (!userScope) return;
        drafts.forEach(d => removeDraft(userScope, d.draftId));
    }, [userScope, drafts]);

    return {
        latestDraft: drafts[0] ?? null,
        drafts,
        discardDraft,
        discardAll,
        refresh,
    };
}
