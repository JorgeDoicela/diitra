import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFormDraft } from '../useFormDraft';
import { useExternalDraft } from '../useExternalDraft';
import { readDraft, writeDraft } from '../draftStorage';

vi.mock('../../../api/AuthContext', () => ({
    useAuth: () => ({
        user: { id_referencia: 'docente-test-1', nombre_completo: 'Docente Prueba' },
    }),
}));

describe('core/drafts — useFormDraft', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.useFakeTimers();
    });

    it('no guarda borrador si el formulario es igual al baseline (cero borradores fantasma)', () => {
        const baseline = { titulo: '', descripcion: '' };
        const onRestore = vi.fn();

        renderHook(() =>
            useFormDraft({
                draftId: 'test:ghost',
                data: { titulo: '', descripcion: '' },
                baseline,
                onRestore,
                getLabel: d => d.titulo || 'Sin título',
                debounceMs: 200,
            })
        );

        act(() => {
            vi.advanceTimersByTime(500);
        });

        expect(readDraft('docente-test-1', 'test:ghost')).toBeNull();
    });

    it('guarda con debounce al haber cambios reales y elimina si vuelve al baseline', () => {
        const baseline = { titulo: '', descripcion: '' };
        const onRestore = vi.fn();

        const { rerender } = renderHook(
            ({ data }) =>
                useFormDraft({
                    draftId: 'test:save',
                    data,
                    baseline,
                    onRestore,
                    getLabel: d => d.titulo || 'Sin título',
                    debounceMs: 300,
                }),
            { initialProps: { data: { titulo: '', descripcion: '' } } }
        );

        rerender({ data: { titulo: 'Mi proyecto', descripcion: '' } });

        // Antes del debounce aún no escribe
        act(() => {
            vi.advanceTimersByTime(150);
        });
        expect(readDraft('docente-test-1', 'test:save')).toBeNull();

        // Tras el debounce persiste
        act(() => {
            vi.advanceTimersByTime(200);
        });
        const saved = readDraft<{ titulo: string; descripcion: string }>('docente-test-1', 'test:save');
        expect(saved?.data.titulo).toBe('Mi proyecto');
        expect(saved?.label).toBe('Mi proyecto');

        // Si vuelve al baseline, elimina el borrador
        rerender({ data: { titulo: '', descripcion: '' } });
        act(() => {
            vi.advanceTimersByTime(350);
        });
        expect(readDraft('docente-test-1', 'test:save')).toBeNull();
    });

    it('en modo prompt detecta el borrador sin sobreescribirlo y permite restaurar o descartar', () => {
        writeDraft('docente-test-1', 'test:prompt', {
            data: { titulo: 'Recuperado', descripcion: 'Desc' },
            label: 'Recuperado',
        });

        const baseline = { titulo: '', descripcion: '' };
        const onRestore = vi.fn();
        const onReset = vi.fn();

        const { result } = renderHook(() =>
            useFormDraft({
                draftId: 'test:prompt',
                data: baseline,
                baseline,
                onRestore,
                onReset,
                getLabel: d => d.titulo,
                mode: 'prompt',
                debounceMs: 100,
            })
        );

        expect(result.current.hasPendingDraft).toBe(true);
        expect(result.current.draftMeta?.label).toBe('Recuperado');
        expect(onRestore).not.toHaveBeenCalled();

        // Restaurar
        act(() => {
            result.current.restore();
        });
        expect(onRestore).toHaveBeenCalledWith({ titulo: 'Recuperado', descripcion: 'Desc' });
        expect(result.current.hasPendingDraft).toBe(false);
        expect(result.current.isRestored).toBe(true);

        // Descartar
        act(() => {
            result.current.discard();
        });
        expect(onReset).toHaveBeenCalledTimes(1);
        expect(result.current.isRestored).toBe(false);
        expect(readDraft('docente-test-1', 'test:prompt')).toBeNull();
    });

    it('en modo auto restaura inmediatamente y permite clear al guardar en backend', () => {
        writeDraft('docente-test-1', 'test:auto', {
            data: { titulo: 'Auto', descripcion: 'OK' },
            label: 'Auto',
        });

        const baseline = { titulo: '', descripcion: '' };
        const onRestore = vi.fn();

        const { result } = renderHook(() =>
            useFormDraft({
                draftId: 'test:auto',
                data: baseline,
                baseline,
                onRestore,
                getLabel: d => d.titulo,
                mode: 'auto',
                debounceMs: 100,
            })
        );

        expect(onRestore).toHaveBeenCalledWith({ titulo: 'Auto', descripcion: 'OK' });
        expect(result.current.isRestored).toBe(true);
        expect(result.current.hasPendingDraft).toBe(false);

        act(() => {
            result.current.clear();
        });
        expect(readDraft('docente-test-1', 'test:auto')).toBeNull();
        expect(result.current.isRestored).toBe(false);
    });

    it('hace flush síncrono ante beforeunload si hay escritura pendiente en el debounce', () => {
        const baseline = { titulo: '' };
        const onRestore = vi.fn();

        const { rerender } = renderHook(
            ({ data }) =>
                useFormDraft({
                    draftId: 'test:unload',
                    data,
                    baseline,
                    onRestore,
                    getLabel: d => d.titulo,
                    debounceMs: 1000,
                }),
            { initialProps: { data: { titulo: '' } } }
        );

        rerender({ data: { titulo: 'Escrito justo antes de F5' } });
        expect(readDraft('docente-test-1', 'test:unload')).toBeNull();

        act(() => {
            window.dispatchEvent(new Event('beforeunload'));
        });

        expect(readDraft<{ titulo: string }>('docente-test-1', 'test:unload')?.data.titulo).toBe(
            'Escrito justo antes de F5'
        );
    });

    it('useExternalDraft reacciona automáticamente a escrituras y descartes por prefijo', () => {
        const { result } = renderHook(() => useExternalDraft('group:'));
        expect(result.current.latestDraft).toBeNull();

        act(() => {
            writeDraft('docente-test-1', 'group:new', {
                data: { nombre: 'Grupo IA' },
                label: 'Grupo IA',
                actionType: 'new',
            });
        });

        expect(result.current.latestDraft?.label).toBe('Grupo IA');
        expect(result.current.latestDraft?.actionType).toBe('new');

        act(() => {
            result.current.discardDraft();
        });

        expect(result.current.latestDraft).toBeNull();
    });
});
