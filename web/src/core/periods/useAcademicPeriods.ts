import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    fetchAcademicPeriods,
    resolveActivePeriod,
    formatPeriodLabel,
} from './periodsService';
import type { AcademicPeriod, FetchAcademicPeriodsOptions } from './types';

export interface UseAcademicPeriodsOptions extends Omit<FetchAcademicPeriodsOptions, 'forceRefresh'> {
    /** Permite diferir la carga hasta que el componente lo necesite (default: true) */
    enabled?: boolean;
}

export interface UseAcademicPeriodsResult {
    periods: AcademicPeriod[];
    activePeriod: AcademicPeriod | null;
    loading: boolean;
    error: string | null;
    refresh: () => Promise<AcademicPeriod[]>;
    getPeriodLabel: (idPeriodo?: string | null) => string;
}

export function useAcademicPeriods(
    options?: UseAcademicPeriodsOptions
): UseAcademicPeriodsResult {
    const enabled = options?.enabled ?? true;
    const limit = options?.limit;
    const includeAll = options?.includeAll ?? false;

    const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
    const [loading, setLoading] = useState<boolean>(enabled);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(
        async (forceRefresh = false): Promise<AcademicPeriod[]> => {
            setLoading(true);
            setError(null);
            try {
                const data = await fetchAcademicPeriods({ limit, includeAll, forceRefresh });
                setPeriods(data);
                return data;
            } catch (err: any) {
                const msg =
                    err?.response?.data?.message ||
                    'No se pudieron cargar los periodos académicos desde SIGAFI.';
                setError(msg);
                return [];
            } finally {
                setLoading(false);
            }
        },
        [limit, includeAll]
    );

    useEffect(() => {
        if (!enabled) return;
        load(false);
    }, [enabled, load]);

    const activePeriod = useMemo(() => resolveActivePeriod(periods), [periods]);

    const getPeriodLabel = useCallback(
        (idPeriodo?: string | null): string => {
            if (!idPeriodo) return '';
            const found = periods.find(p => p.id_periodo === idPeriodo);
            return found ? formatPeriodLabel(found) : idPeriodo;
        },
        [periods]
    );

    const refresh = useCallback(() => load(true), [load]);

    return {
        periods,
        activePeriod,
        loading,
        error,
        refresh,
        getPeriodLabel,
    };
}
