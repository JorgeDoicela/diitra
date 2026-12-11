import { describe, it, expect, beforeEach, vi } from 'vitest';
import api from '../../../api/axios_config';
import {
    CATALOG_CHANGED_EVENT,
    normalizeCatalogKey,
    fetchCatalog,
    fetchCatalogCached,
    invalidateCatalog,
    invalidateAllCatalogs,
} from '../catalogsService';

vi.mock('../../../api/axios_config', () => ({
    default: {
        get: vi.fn(),
    },
}));

describe('core/catalogs — catalogsService', () => {
    beforeEach(() => {
        invalidateAllCatalogs();
        vi.clearAllMocks();
    });

    it('normaliza alias conocidos incluyendo ods y lineas-investigacion', () => {
        expect(normalizeCatalogKey('carreras')).toBe('/catalogs/carreras');
        expect(normalizeCatalogKey('ods')).toBe('/catalogs/ods');
        expect(normalizeCatalogKey('lineas-investigacion')).toBe('/catalogs/lineas-investigacion');
        expect(normalizeCatalogKey('tipos-producto')).toBe('/catalogs/tipo-producto');
        expect(normalizeCatalogKey('catalogs/custom')).toBe('/catalogs/custom');
    });

    it('cachea respuestas y deduplica peticiones simultáneas por alias y ruta equivalente', async () => {
        const mockedGet = vi.mocked(api.get);
        mockedGet.mockResolvedValue({ data: [{ id: 1, nombre: 'Software' }] });

        const [a, b] = await Promise.all([
            fetchCatalog('carreras'),
            fetchCatalogCached('/catalogs/carreras'),
        ]);

        expect(mockedGet).toHaveBeenCalledTimes(1);
        expect(a).toEqual([{ id: 1, nombre: 'Software' }]);
        expect(b).toEqual([{ id: 1, nombre: 'Software' }]);

        const c = await fetchCatalog('carreras');
        expect(mockedGet).toHaveBeenCalledTimes(1);
        expect(c).toEqual([{ id: 1, nombre: 'Software' }]);
    });

    it('respeta TTL e invalida caché emitiendo evento reactivo', async () => {
        const mockedGet = vi.mocked(api.get);
        mockedGet
            .mockResolvedValueOnce({ data: [{ id: 1 }] })
            .mockResolvedValueOnce({ data: [{ id: 1 }, { id: 2 }] });

        const listener = vi.fn();
        window.addEventListener(CATALOG_CHANGED_EVENT, listener);

        await fetchCatalog('dominios', { ttlMs: 60_000 });
        expect(mockedGet).toHaveBeenCalledTimes(1);

        invalidateCatalog('dominios');
        expect(listener).toHaveBeenCalledTimes(1);

        const refreshed = await fetchCatalog('dominios');
        expect(mockedGet).toHaveBeenCalledTimes(2);
        expect(refreshed).toHaveLength(2);

        window.removeEventListener(CATALOG_CHANGED_EVENT, listener);
    });
});
