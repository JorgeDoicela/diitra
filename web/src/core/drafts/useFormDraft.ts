import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../api/AuthContext';
import {
    readDraft,
    writeDraft,
    removeDraft,
    resolveUserScope,
    stableEqual,
    purgeLegacyDraftKeysOnce,
} from './draftStorage';
import type { DraftMeta, DraftSaveStatus, UseFormDraftOptions, UseFormDraftResult } from './types';

export function useFormDraft<T>({
    draftId,
    data,
    baseline,
    onRestore,
    onReset,
    getLabel,
    validate,
    isDirty,
    version = 1,
    enabled = true,
    mode = 'prompt',
    restoreOnOpen = false,
    actionType,
    entityId,
    debounceMs = 400,
    ttlMs,
}: UseFormDraftOptions<T>): UseFormDraftResult {
    const { user } = useAuth();
    const userScope = resolveUserScope(user);

    const [pendingMeta, setPendingMeta] = useState<DraftMeta | null>(null);
    const [restoredMeta, setRestoredMeta] = useState<DraftMeta | null>(null);
    const [isRestored, setIsRestored] = useState(false);
    const [saveStatus, setSaveStatus] = useState<DraftSaveStatus>('idle');
    const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
    const [noticeDismissed, setNoticeDismissed] = useState(false);

    // Refs para evitar closures obsoletos y ciclos de guardado tras restauración
    const isInitializedRef = useRef(false);
    const skipNextSaveRef = useRef(false);
    const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingWriteFnRef = useRef<(() => void) | null>(null);

    const latestDataRef = useRef(data);
    latestDataRef.current = data;

    const latestCallbacksRef = useRef({
        onRestore,
        onReset,
        getLabel,
        validate,
        isDirty,
        baseline,
    });
    latestCallbacksRef.current = {
        onRestore,
        onReset,
        getLabel,
        validate,
        isDirty,
        baseline,
    };

    const evaluateDirty = useCallback((current: T, base: T): boolean => {
        const customIsDirty = latestCallbacksRef.current.isDirty;
        if (customIsDirty) {
            return customIsDirty(current, base);
        }
        return !stableEqual(current, base);
    }, []);

    const cancelPendingTimer = useCallback(() => {
        if (pendingTimerRef.current !== null) {
            clearTimeout(pendingTimerRef.current);
            pendingTimerRef.current = null;
        }
        pendingWriteFnRef.current = null;
    }, []);

    const flushPendingWrite = useCallback(() => {
        if (pendingTimerRef.current !== null) {
            clearTimeout(pendingTimerRef.current);
            pendingTimerRef.current = null;
        }
        if (pendingWriteFnRef.current) {
            const fn = pendingWriteFnRef.current;
            pendingWriteFnRef.current = null;
            fn();
        }
    }, []);

    // Limpiar claves legacy una sola vez
    useEffect(() => {
        purgeLegacyDraftKeysOnce();
    }, []);

    // Flush defensivo al recargar o cerrar pestaña para no perder escrituras pendientes en el debounce
    useEffect(() => {
        const handlePageExit = () => flushPendingWrite();
        window.addEventListener('beforeunload', handlePageExit);
        window.addEventListener('pagehide', handlePageExit);
        return () => {
            window.removeEventListener('beforeunload', handlePageExit);
            window.removeEventListener('pagehide', handlePageExit);
        };
    }, [flushPendingWrite]);

    // Ciclo de inicialización cuando cambia draftId, enabled o userScope
    useEffect(() => {
        if (!enabled || !draftId || !userScope) {
            flushPendingWrite();
            isInitializedRef.current = false;
            setPendingMeta(null);
            setRestoredMeta(null);
            setIsRestored(false);
            setSaveStatus('idle');
            setLastSavedAt(null);
            setNoticeDismissed(false);
            return;
        }

        const existing = readDraft<T>(
            userScope,
            draftId,
            version,
            latestCallbacksRef.current.validate
        );

        if (existing) {
            // Purgar borradores que no tengan cambios reales respecto al baseline
            if (!evaluateDirty(existing.data, latestCallbacksRef.current.baseline)) {
                removeDraft(userScope, draftId);
                setPendingMeta(null);
                setRestoredMeta(null);
                setIsRestored(false);
                setSaveStatus('idle');
                setLastSavedAt(null);
                setNoticeDismissed(false);
                isInitializedRef.current = true;
                return;
            }

            const meta: DraftMeta = {
                draftId: existing.draftId,
                label: existing.label,
                actionType: existing.actionType,
                entityId: existing.entityId,
                timestamp: existing.timestamp,
            };

            if (mode === 'auto' || restoreOnOpen) {
                skipNextSaveRef.current = !stableEqual(latestDataRef.current, existing.data);
                isInitializedRef.current = true;
                setPendingMeta(null);
                setRestoredMeta(meta);
                setIsRestored(true);
                setSaveStatus('saved');
                setLastSavedAt(existing.timestamp);
                setNoticeDismissed(false);
                latestCallbacksRef.current.onRestore(existing.data);
            } else {
                // En modo 'prompt', pausamos el autoguardado hasta que el usuario decida
                isInitializedRef.current = false;
                setPendingMeta(meta);
                setRestoredMeta(null);
                setIsRestored(false);
                setSaveStatus('idle');
                setLastSavedAt(null);
                setNoticeDismissed(false);
            }
        } else {
            setPendingMeta(null);
            setRestoredMeta(null);
            setIsRestored(false);
            setSaveStatus('idle');
            setLastSavedAt(null);
            setNoticeDismissed(false);
            isInitializedRef.current = true;
        }

        return () => {
            flushPendingWrite();
        };
    }, [enabled, draftId, userScope, version, mode, restoreOnOpen, evaluateDirty, flushPendingWrite]);

    const currentIsDirty = enabled
        ? isDirty
            ? isDirty(data, baseline)
            : !stableEqual(data, baseline)
        : false;

    // Autoguardado con debounce
    useEffect(() => {
        if (!enabled || !draftId || !userScope || !isInitializedRef.current) {
            return;
        }

        if (skipNextSaveRef.current) {
            skipNextSaveRef.current = false;
            return;
        }

        const dirty = evaluateDirty(data, latestCallbacksRef.current.baseline);

        const performPersist = () => {
            if (dirty) {
                const written = writeDraft<T>(userScope, draftId, {
                    data,
                    label: latestCallbacksRef.current.getLabel(data),
                    version,
                    actionType,
                    entityId,
                    ttlMs,
                });
                if (written) {
                    setSaveStatus('saved');
                    setLastSavedAt(written.timestamp);
                } else {
                    setSaveStatus('error');
                }
            } else {
                removeDraft(userScope, draftId);
                setSaveStatus('idle');
                setLastSavedAt(null);
            }
        };

        cancelPendingTimer();

        if (debounceMs <= 0) {
            performPersist();
            return;
        }

        if (dirty) {
            setSaveStatus('saving');
        }

        pendingWriteFnRef.current = performPersist;
        pendingTimerRef.current = setTimeout(() => {
            pendingTimerRef.current = null;
            pendingWriteFnRef.current = null;
            performPersist();
        }, debounceMs);

        return () => {
            if (pendingTimerRef.current !== null) {
                clearTimeout(pendingTimerRef.current);
                pendingTimerRef.current = null;
            }
        };
    }, [
        data,
        enabled,
        draftId,
        userScope,
        version,
        actionType,
        entityId,
        debounceMs,
        ttlMs,
        evaluateDirty,
        cancelPendingTimer,
    ]);

    const restore = useCallback(() => {
        if (!userScope || !draftId) return;
        const existing = readDraft<T>(
            userScope,
            draftId,
            version,
            latestCallbacksRef.current.validate
        );
        if (existing) {
            skipNextSaveRef.current = !stableEqual(latestDataRef.current, existing.data);
            isInitializedRef.current = true;
            setPendingMeta(null);
            setRestoredMeta({
                draftId: existing.draftId,
                label: existing.label,
                actionType: existing.actionType,
                entityId: existing.entityId,
                timestamp: existing.timestamp,
            });
            setIsRestored(true);
            setSaveStatus('saved');
            setLastSavedAt(existing.timestamp);
            setNoticeDismissed(false);
            latestCallbacksRef.current.onRestore(existing.data);
        } else {
            setPendingMeta(null);
            isInitializedRef.current = true;
        }
    }, [userScope, draftId, version]);

    const clear = useCallback(() => {
        cancelPendingTimer();
        if (userScope && draftId) {
            removeDraft(userScope, draftId);
        }
        setPendingMeta(null);
        setRestoredMeta(null);
        setIsRestored(false);
        setSaveStatus('idle');
        setLastSavedAt(null);
        setNoticeDismissed(false);
        isInitializedRef.current = true;
    }, [userScope, draftId, cancelPendingTimer]);

    const discard = useCallback(() => {
        cancelPendingTimer();
        if (userScope && draftId) {
            removeDraft(userScope, draftId);
        }
        skipNextSaveRef.current = !stableEqual(
            latestDataRef.current,
            latestCallbacksRef.current.baseline
        );
        isInitializedRef.current = true;
        setPendingMeta(null);
        setRestoredMeta(null);
        setIsRestored(false);
        setSaveStatus('idle');
        setLastSavedAt(null);
        setNoticeDismissed(false);
        if (latestCallbacksRef.current.onReset) {
            latestCallbacksRef.current.onReset();
        } else {
            latestCallbacksRef.current.onRestore(latestCallbacksRef.current.baseline);
        }
    }, [userScope, draftId, cancelPendingTimer]);

    const dismissNotice = useCallback(() => {
        setNoticeDismissed(true);
    }, []);

    return {
        hasPendingDraft: pendingMeta !== null,
        draftMeta: pendingMeta ?? restoredMeta,
        isRestored,
        isDirty: currentIsDirty,
        saveStatus,
        lastSavedAt,
        noticeDismissed,
        restore,
        discard,
        clear,
        flush: flushPendingWrite,
        dismissNotice,
    };
}
