import api from '../../api/axios_config';
import type { AcademicPeriod, FetchAcademicPeriodsOptions } from './types';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

interface CacheEntry {
    data: AcademicPeriod[];
    expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<AcademicPeriod[]>>();

function buildCacheKey(options?: FetchAcademicPeriodsOptions): string {
    const includeAll = Boolean(options?.includeAll);
    const limit = options?.limit ?? 'default';
    return `all:${includeAll}|limit:${limit}`;
}

export function normalizeAcademicPeriod(raw: any): AcademicPeriod {
    const idPeriodo = String(raw?.id_periodo ?? raw?.idPeriodo ?? '').trim();
    const detalleRaw = raw?.detalle ?? raw?.Detalle ?? '';
    const detalle = String(detalleRaw).trim() || idPeriodo;
    const esActivoInst = Boolean(
        raw?.es_periodo_activo_instituto ??
            raw?.esPeriodoActivoInstituto ??
            raw?.periodoactivoinstituto === 1
    );

    return {
        id_periodo: idPeriodo,
        detalle,
        fecha_inicial: raw?.fecha_inicial ?? raw?.fechaInicial ?? null,
        fecha_final: raw?.fecha_final ?? raw?.fechaFinal ?? null,
        activo: Boolean(raw?.activo ?? raw?.Activo ?? esActivoInst),
        cerrado: Boolean(raw?.cerrado ?? raw?.Cerrado ?? false),
        es_periodo_activo_instituto: esActivoInst,
    };
}

export function formatPeriodLabel(period: Pick<AcademicPeriod, 'id_periodo' | 'detalle'>): string {
    if (!period.detalle || period.detalle === period.id_periodo) {
        return period.id_periodo;
    }
    return `${period.id_periodo} — ${period.detalle}`;
}

export function resolveActivePeriod(periods: AcademicPeriod[]): AcademicPeriod | null {
    if (periods.length === 0) return null;
    return (
        periods.find(p => p.es_periodo_activo_instituto) ||
        periods.find(p => p.activo) ||
        periods[0]
    );
}

export function clearAcademicPeriodsCache(): void {
    memoryCache.clear();
    inFlightRequests.clear();
}

export async function fetchAcademicPeriods(
    options?: FetchAcademicPeriodsOptions
): Promise<AcademicPeriod[]> {
    const key = buildCacheKey(options);
    const now = Date.now();

    if (!options?.forceRefresh) {
        const cached = memoryCache.get(key);
        if (cached && now < cached.expiresAt) {
            return cached.data;
        }
        const existingPromise = inFlightRequests.get(key);
        if (existingPromise) {
            return existingPromise;
        }
    }

    const params: Record<string, string | number | boolean> = {};
    if (options?.includeAll) {
        params.includeAll = true;
    } else if (options?.limit && options.limit > 0) {
        params.limit = options.limit;
    }

    const requestPromise = api
        .get('/catalogs/periodos', { params })
        .then(res => {
            const rawList = Array.isArray(res.data) ? res.data : [];
            const normalized = rawList
                .map(normalizeAcademicPeriod)
                .filter(p => p.id_periodo.length > 0);
            memoryCache.set(key, {
                data: normalized,
                expiresAt: Date.now() + CACHE_TTL_MS,
            });
            return normalized;
        })
        .finally(() => {
            inFlightRequests.delete(key);
        });

    inFlightRequests.set(key, requestPromise);
    return requestPromise;
}
