import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useGroupsPage } from '../useGroupsPage';

const mockGet = vi.fn();
const mockDelete = vi.fn();
const mockPatch = vi.fn();
const mockPost = vi.fn();
const mockAddToast = vi.fn();

vi.mock('react-router-dom', () => ({
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));

vi.mock('../../../../../../api/axios_config', () => ({
    default: {
        get: (...args: any[]) => mockGet(...args),
        delete: (...args: any[]) => mockDelete(...args),
        patch: (...args: any[]) => mockPatch(...args),
        post: (...args: any[]) => mockPost(...args),
    },
}));

vi.mock('../../../../../../api/AuthContext', () => ({
    useAuth: () => ({
        user: { id_referencia: '1700000001', nombre: 'Admin Ejemplo' },
        isAdminView: true,
        isEstudiante: false,
    }),
}));

vi.mock('../../../../../../api/NotificationsContext', () => ({
    useNotifications: () => ({
        addToast: (...args: any[]) => mockAddToast(...args),
    }),
}));

vi.mock('../../../../../../core/catalogs', () => ({
    fetchCatalog: vi.fn().mockResolvedValue([]),
}));

vi.mock('../../../../../../core/drafts', () => ({
    useExternalDraft: () => ({
        drafts: [],
        discardDraft: vi.fn(),
        discardAll: vi.fn(),
        refresh: vi.fn(),
    }),
}));

vi.mock('../useGroupsReview', () => ({
    useGroupsReview: () => ({}),
}));

describe('useGroupsPage (hook real)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGet.mockResolvedValue({
            data: [
                {
                    id_grupo: 1,
                    uuid: 'grp-1',
                    nombre: 'Grupo Ejemplo',
                    siglas: 'GE',
                    tipo_grupo: 'Investigación',
                    activo: true,
                    estado: 'Aprobado',
                    lineas_ids: [],
                    carreras_ids: [],
                },
            ],
        });
    });

    it('monta sin ReferenceError y carga los grupos desde /Groups', async () => {
        const { result } = renderHook(() => useGroupsPage());

        await waitFor(() => {
            expect(result.current.groups).toHaveLength(1);
        });

        expect(result.current.isAdmin).toBe(true);
        expect(result.current.groups[0].siglas).toBe('GE');
    });

    it('para admin al confirmar desactivación ofrece reactivación vía PATCH /Groups/{uuid}/reactivate', async () => {
        mockDelete.mockResolvedValue({ status: 204 });
        mockPatch.mockResolvedValue({ data: { message: 'ok' } });

        const { result } = renderHook(() => useGroupsPage());

        await waitFor(() => {
            expect(result.current.groups).toHaveLength(1);
        });

        act(() => {
            result.current.handleDelete('grp-1', 'Grupo Ejemplo');
        });

        await waitFor(() => {
            expect(result.current.confirmDialog.isOpen).toBe(true);
        });

        await act(async () => {
            await result.current.confirmDialog.onConfirm();
        });

        expect(mockDelete).toHaveBeenCalledWith('/Groups/grp-1');
        expect(mockAddToast).toHaveBeenCalledWith(
            'Grupo Desactivado',
            expect.stringContaining('desactivado'),
            'success',
            undefined,
            expect.any(Function)
        );

        const undoCallback = mockAddToast.mock.calls[0][4];
        await act(async () => {
            await undoCallback();
        });
        expect(mockPatch).toHaveBeenCalledWith('/Groups/grp-1/reactivate');
    });
});
