import { useState, useEffect, useCallback, useRef } from 'react';
import {
    CATALOG_CHANGED_EVENT,
    fetchCatalog,
    normalizeCatalogKey,
} from './catalogsService';
import type { KnownCatalogKey } from './catalogsService';

export interface UseCatalogOptions {
    enabled?: boolean;
    ttlMs?: number;
}

export interface UseCatalogResult<T> {
    data: T;
    loading: boolean;
    refresh: () => Promise<T>;
}

export function useCatalog<T = any[]>(
    key: KnownCatalogKey,
    initialValue: T,
    options?: UseCatalogOptions
): UseCatalogResult<T> {
    const enabled = options?.enabled ?? true;
    const ttlMs = options?.ttlMs;
    const normalizedKey = normalizeCatalogKey(key);

    const [data, setData] = useState<T>(initialValue);
    const [loading, setLoading] = useState<boolean>(enabled);
    const initialValueRef = useRef(initialValue);
    initialValueRef.current = initialValue;

    const load = useCallback(
        async (forceRefresh = false): Promise<T> => {
            setLoading(true);
            try {
                const res = await fetchCatalog<T>(normalizedKey, { forceRefresh, ttlMs });
                const resolved = res ?? initialValueRef.current;
                setData(resolved);
                return resolved;
            } finally {
                setLoading(false);
            }
        },
        [normalizedKey, ttlMs]
    );

    useEffect(() => {
        if (!enabled) return;
        load(false);

        const handleInvalidated = (e: Event) => {
            const detail = (e as CustomEvent<{ key: string | null }>).detail;
            if (!detail?.key || detail.key === normalizedKey) {
                load(true);
            }
        };

        window.addEventListener(CATALOG_CHANGED_EVENT, handleInvalidated);
        return () => {
            window.removeEventListener(CATALOG_CHANGED_EVENT, handleInvalidated);
        };
    }, [enabled, normalizedKey, load]);

    const refresh = useCallback(() => load(true), [load]);

    return { data, loading, refresh };
}
