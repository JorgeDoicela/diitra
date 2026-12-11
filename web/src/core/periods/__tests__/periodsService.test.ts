import { describe, it, expect, beforeEach, vi } from 'vitest';
import api from '../../../api/axios_config';
import {
    fetchAcademicPeriods,
    normalizeAcademicPeriod,
    formatPeriodLabel,
    resolveActivePeriod,
    clearAcademicPeriodsCache,
} from '../periodsService';

vi.mock('../../../api/axios_config', () => ({
    default: {
        get: vi.fn(),
    },
}));

describe('core/periods — periodsService', () => {
    beforeEach(() => {
        clearAcademicPeriodsCache();
        vi.clearAllMocks();
    });

    it('normaliza tanto snake_case como camelCase y aplica fallbacks seguros', () => {
        const fromSnake = normalizeAcademicPeriod({
            id_periodo: '2026-I',
            detalle: 'Abril 2026 - Septiembre 2026',
            fecha_inicial: '2026-04-01',
            fecha_final: '2026-09-30',
            activo: true,
            cerrado: false,
            es_periodo_activo_instituto: true,
        });

        expect(fromSnake).toEqual({
            id_periodo: '2026-I',
            detalle: 'Abril 2026 - Septiembre 2026',
            fecha_inicial: '2026-04-01',
            fecha_final: '2026-09-30',
            activo: true,
            cerrado: false,
            es_periodo_activo_instituto: true,
        });

        const fromCamel = normalizeAcademicPeriod({
            idPeriodo: '2025-II',
            Detalle: '',
            periodoactivoinstituto: 1,
        });

        expect(fromCamel.id_periodo).toBe('2025-II');
        expect(fromCamel.detalle).toBe('2025-II');
        expect(fromCamel.es_periodo_activo_instituto).toBe(true);
        expect(fromCamel.activo).toBe(true);
    });

    it('cachea resultados y deduplica peticiones simultáneas en vuelo', async () => {
        const mockedGet = vi.mocked(api.get);
        mockedGet.mockResolvedValue({
            data: [
                { id_periodo: '2026-I', detalle: '2026 I', activo: true, es_periodo_activo_instituto: true },
            ],
        });

        // Dos llamadas simultáneas deben generar una única petición HTTP
        const [a, b] = await Promise.all([fetchAcademicPeriods(), fetchAcademicPeriods()]);
        expect(mockedGet).toHaveBeenCalledTimes(1);
        expect(a).toHaveLength(1);
        expect(b[0].id_periodo).toBe('2026-I');

        // Tercera llamada dentro del TTL lee de caché
        const c = await fetchAcademicPeriods();
        expect(mockedGet).toHaveBeenCalledTimes(1);
        expect(c[0].id_periodo).toBe('2026-I');

        // forceRefresh invalida y vuelve a consultar
        await fetchAcademicPeriods({ forceRefresh: true });
        expect(mockedGet).toHaveBeenCalledTimes(2);
    });

    it('resolveActivePeriod prioriza es_periodo_activo_instituto y formatPeriodLabel evita duplicar texto', () => {
        const list = [
            normalizeAcademicPeriod({ id_periodo: '2025-I', detalle: '2025-I', activo: true }),
            normalizeAcademicPeriod({
                id_periodo: '2026-I',
                detalle: 'Abril - Septiembre 2026',
                activo: true,
                es_periodo_activo_instituto: true,
            }),
        ];

        const active = resolveActivePeriod(list);
        expect(active?.id_periodo).toBe('2026-I');
        expect(formatPeriodLabel(list[0])).toBe('2025-I');
        expect(formatPeriodLabel(list[1])).toBe('2026-I — Abril - Septiembre 2026');
    });
});
