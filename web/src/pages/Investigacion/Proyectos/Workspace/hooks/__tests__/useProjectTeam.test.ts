import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useProjectTeam } from '../useProjectTeam';

const mockGet = vi.fn();
const mockPatch = vi.fn();
const mockPost = vi.fn();
const mockAddToast = vi.fn();
const mockConfirm = vi.fn();

vi.mock('../../../../../../api/axios_config', () => ({
    default: {
        get: (...args: any[]) => mockGet(...args),
        patch: (...args: any[]) => mockPatch(...args),
        post: (...args: any[]) => mockPost(...args),
    },
}));

const mockAuthValue = {
    user: { id_referencia: '1700000001', nombre: 'Docente Ejemplo' },
    isAdminView: false,
};

vi.mock('../../../../../../api/AuthContext', () => ({
    useAuth: () => mockAuthValue,
}));

vi.mock('../../../../../../api/NotificationsContext', () => ({
    useNotifications: () => ({
        addToast: (...args: any[]) => mockAddToast(...args),
    }),
}));

vi.mock('../../../../../../api/ConfirmContext', () => ({
    useConfirm: () => mockConfirm,
}));

vi.mock('../../../../../../core/catalogs', () => ({
    fetchCatalogCached: vi.fn().mockResolvedValue([]),
}));

describe('useProjectTeam (hook real)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGet.mockImplementation((url: string) => {
            if (url === '/groups') return Promise.resolve({ data: [] });
            if (url.includes('/team-change-requests')) return Promise.resolve({ data: [] });
            if (url.includes('/detail')) {
                return Promise.resolve({
                    data: {
                        uuid: 'proj-1',
                        investigadores: [
                            {
                                nombre: 'Docente Ejemplo',
                                cedula: '1700000001',
                                email: 'docente@ejemplo.edu.ec',
                                rol: 'Director de Proyecto',
                                nivel_academico: 'Tercer Nivel',
                                carrera: 'Software',
                                horas_semanales: 6,
                                es_director: true,
                                activo: true,
                            },
                        ],
                        tiene_grupo_investigacion: false,
                        modalidad_equipo: 'INDIVIDUAL',
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });
        mockPatch.mockResolvedValue({ data: { success: true } });
        mockConfirm.mockResolvedValue(true);
    });

    it('guarda el equipo enviando carrera, email y es_director sin ReferenceError', async () => {
        const setCurrentProject = vi.fn();
        const currentProject = { uuid: 'proj-1', puedeEditar: true };

        const { result } = renderHook(() =>
            useProjectTeam(currentProject, setCurrentProject, 'proj-1', false, false)
        );

        act(() => {
            result.current.populateTeamFromProject({
                uuid: 'proj-1',
                estado: 'Borrador',
                modalidad_equipo: 'EQUIPO',
                investigadores: [
                    {
                        nombre: 'Docente Ejemplo',
                        cedula: '1700000001',
                        email: 'docente@ejemplo.edu.ec',
                        rol: 'Director de Proyecto',
                        nivel_academico: 'Tercer Nivel',
                        carrera: 'Software',
                        horas_semanales: 6,
                        es_director: true,
                        activo: true,
                    },
                ],
            });
        });

        await act(async () => {
            await result.current.handleSaveTeam();
        });

        expect(mockPatch).toHaveBeenCalledTimes(1);
        const [url, payload] = mockPatch.mock.calls[0];
        expect(url).toBe('/projects/proj-1/team');
        expect(payload[0]).toMatchObject({
            cedula: '1700000001',
            email: 'docente@ejemplo.edu.ec',
            carrera: 'Software',
            es_director: true,
        });
        expect(setCurrentProject).toHaveBeenCalled();
        expect(mockAddToast).not.toHaveBeenCalledWith('Error al Guardar', expect.anything(), 'error');
    });

    it('impide promover un estudiante a Director de Proyecto', async () => {
        const setCurrentProject = vi.fn();
        const { result } = renderHook(() =>
            useProjectTeam({ uuid: 'proj-1', puedeEditar: true }, setCurrentProject, 'proj-1', false, false)
        );

        act(() => {
            result.current.populateTeamFromProject({
                uuid: 'proj-1',
                estado: 'Borrador',
                modalidad_equipo: 'EQUIPO',
                investigadores: [
                    {
                        nombre: 'Docente Ejemplo',
                        cedula: '1700000001',
                        rol: 'Director de Proyecto',
                        nivel_academico: 'Tercer Nivel',
                        es_director: true,
                        activo: true,
                    },
                    {
                        nombre: 'Estudiante Ejemplo',
                        cedula: '1700000002',
                        rol: 'Semillerista',
                        nivel_academico: 'Pregrado',
                        tipo: 'ESTUDIANTE',
                        es_director: false,
                        activo: true,
                    },
                ],
            });
        });

        act(() => {
            result.current.handleUpdateMember('1700000002', 'rol', 'Director de Proyecto');
        });

        await waitFor(() => {
            const student = result.current.investigadores.find(i => i.cedula === '1700000002');
            expect(student?.rol).toBe('Semillerista');
            expect(student?.esDirector).toBe(false);
        });
    });
});
