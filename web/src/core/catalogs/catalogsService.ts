import api from '../../api/axios_config';

export const CATALOG_CHANGED_EVENT = 'diitra:catalogs-changed';
export const DEFAULT_CATALOG_TTL_MS = 5 * 60 * 1000; // 5 minutos

/**
 * Mapa único de alias institucionales a sus rutas de API oficiales.
 */
export const CATALOG_ENDPOINTS: Record<string, string> = {
    'carreras': '/catalogs/carreras',
    'mi-carrera': '/catalogs/mi-carrera',
    'programas': '/catalogs/programas',
    'dominios': '/catalogs/dominios',
    'lineas': '/Convocatorias/catalogos/lineas',
    'lineas-investigacion': '/catalogs/lineas-investigacion',
    'sublineas': '/catalogs/sublineas-investigacion',
    'tipos-producto': '/catalogs/tipo-producto',
    'tipos-investigacion': '/catalogs/tipos-investigacion',
    'niveles': '/catalogs/niveles',
    'ods': '/catalogs/ods',
    'departments': '/Admin/departments',
    'groups': '/groups',
    'convocatorias': '/Convocatorias',
};

export type KnownCatalogKey = keyof typeof CATALOG_ENDPOINTS | (string & {});

export interface FetchCatalogOptions<T> {
    fetcher?: () => Promise<{ data: T } | T>;
    forceRefresh?: boolean;
    ttlMs?: number;
}

interface CacheEntry<T = unknown> {
    data: T;
    expiresAt: number;
}

const dataCache = new Map<string, CacheEntry>();
const inFlightCache = new Map<string, Promise<unknown>>();

export function normalizeCatalogKey(rawKey: string): string {
    const trimmed = rawKey.trim();
    if (CATALOG_ENDPOINTS[trimmed]) {
        return CATALOG_ENDPOINTS[trimmed];
    }
    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function emitCatalogChanged(normalizedKey?: string): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
        new CustomEvent(CATALOG_CHANGED_EVENT, {
            detail: { key: normalizedKey ?? null },
        })
    );
}

/**
 * Obtiene un catálogo institucional con caché TTL en memoria y deduplicación
 * de promesas en vuelo para evitar peticiones redundantes simultáneas.
 */
export async function fetchCatalog<T = any>(
    key: KnownCatalogKey,
    options?: FetchCatalogOptions<T>
): Promise<T> {
    const normalizedKey = normalizeCatalogKey(key);
    const ttlMs = options?.ttlMs ?? DEFAULT_CATALOG_TTL_MS;
    const now = Date.now();

    if (!options?.forceRefresh) {
        const cached = dataCache.get(normalizedKey);
        if (cached && now < cached.expiresAt) {
            return cached.data as T;
        }
        const pending = inFlightCache.get(normalizedKey);
        if (pending) {
            return pending as Promise<T>;
        }
    }

    const execFetcher = options?.fetcher ?? (() => api.get<T>(normalizedKey));

    const promise = Promise.resolve()
        .then(() => execFetcher())
        .then((res: any) => {
            const data: T = res && typeof res === 'object' && 'data' in res ? res.data : res;
            dataCache.set(normalizedKey, {
                data,
                expiresAt: Date.now() + ttlMs,
            });
            return data;
        })
        .catch((err) => {
            console.warn(`[core/catalogs] Error al cargar catálogo '${normalizedKey}':`, err);
            return [] as unknown as T;
        })
        .finally(() => {
            inFlightCache.delete(normalizedKey);
        });

    inFlightCache.set(normalizedKey, promise);
    return promise;
}

/**
 * Firma de conveniencia compatible con el patrón `(key, fetcher?)`.
 */
export function fetchCatalogCached<T = any>(
    key: KnownCatalogKey,
    fetcher?: () => Promise<{ data: T }>
): Promise<T> {
    return fetchCatalog<T>(key, fetcher ? { fetcher } : undefined);
}

export function invalidateCatalog(key: KnownCatalogKey): void {
    const normalizedKey = normalizeCatalogKey(key);
    dataCache.delete(normalizedKey);
    inFlightCache.delete(normalizedKey);
    emitCatalogChanged(normalizedKey);
}

export function invalidateAllCatalogs(): void {
    dataCache.clear();
    inFlightCache.clear();
    emitCatalogChanged();
}

export const clearCatalogCache = (key?: KnownCatalogKey): void => {
    if (key) {
        invalidateCatalog(key);
    } else {
        invalidateAllCatalogs();
    }
};
