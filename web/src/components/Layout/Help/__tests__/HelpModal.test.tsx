import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HelpModal } from '../HelpModal';
import { HelpVideoPanel } from '../HelpVideoPanel';
import { resolveVideoSource } from '../videoSource';
import { HELP_MAP, resolveHelpConfig } from '../configs';
import { HELP_OPEN_EVENT, openContextualHelp } from '../helpEvents';

vi.mock('../../../../api/AuthContext', () => ({
    useAuth: () => ({
        isAdmin: true,
        isAdminView: true,
        canSwitchViewMode: true,
        isDocente: false,
        isEstudiante: false,
        isRevisor: false,
        roleDisplayName: 'Administrador'
    })
}));

vi.mock('../../../../services/helpVideosService', () => ({
    HELP_VIDEOS_CHANGED_EVENT: 'diitra-help-videos-changed',
    helpVideosService: {
        getByRoute: vi.fn().mockResolvedValue([]),
        getAllAdmin: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        reorder: vi.fn(),
        remove: vi.fn()
    }
}));

describe('HelpModal y sistema de esquemas visuales + modo video (DIITRA)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renderiza todas las rutas registradas y la ruta por defecto con esquema visual 100% sin palabras', () => {
        const routes = [...Object.keys(HELP_MAP), '/ruta-inexistente'];

        for (const route of routes) {
            const [pathname, search = ''] = route.split('?');
            const { unmount } = render(
                <HelpModal
                    isOpen={true}
                    onClose={vi.fn()}
                    pathname={pathname}
                    search={search ? `?${search}` : ''}
                />
            );

            const frame = screen.getByTestId('help-mockup-frame');
            expect(frame).toBeInTheDocument();
            expect(frame.textContent?.trim()).toBe('');

            unmount();
        }
    });

    it('permite navegar paso a paso con Atrás, Siguiente y teclado sin mostrar etiquetas PASO X DE Y', () => {
        const onClose = vi.fn();
        render(<HelpModal isOpen={true} onClose={onClose} pathname="/dashboard" />);

        expect(screen.getByText('Panel de Administración DIITRA')).toBeInTheDocument();
        expect(screen.queryByText(/PASO \d+ DE \d+/i)).not.toBeInTheDocument();

        const btnNext = screen.getByRole('button', { name: 'Siguiente' });
        fireEvent.click(btnNext);
        expect(screen.queryByText(/PASO \d+ DE \d+/i)).not.toBeInTheDocument();

        const btnBack = screen.getByRole('button', { name: 'Atrás' });
        fireEvent.click(btnBack);
        expect(screen.getByText('Vista general del módulo')).toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'ArrowRight' });
        expect(screen.queryByText('Vista general del módulo')).not.toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'ArrowLeft' });
        expect(screen.getByText('Vista general del módulo')).toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('alterna entre guía visual y modo videos mostrando regreso limpio cuando no hay videos', async () => {
        render(<HelpModal isOpen={true} onClose={vi.fn()} pathname="/dashboard" />);

        const btnGuide = screen.getByRole('button', { name: 'Guía visual' });
        const btnVideos = screen.getByRole('button', { name: 'Videos' });
        expect(btnGuide).toHaveAttribute('aria-pressed', 'true');
        expect(btnVideos).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(btnVideos);
        expect(btnGuide).toHaveAttribute('aria-pressed', 'false');
        expect(btnVideos).toHaveAttribute('aria-pressed', 'true');
        expect(await screen.findByText('Sin videos registrados')).toBeInTheDocument();
        expect(screen.queryByTestId('help-mockup-frame')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Volver a guía visual' }));
        expect(btnGuide).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('help-mockup-frame')).toBeInTheDocument();
    });

    it('abre directamente en modo videos cuando initialMode es videos', async () => {
        render(
            <HelpModal
                isOpen={true}
                onClose={vi.fn()}
                pathname="/dashboard"
                initialMode="videos"
            />
        );

        expect(screen.getByRole('button', { name: 'Videos' })).toHaveAttribute('aria-pressed', 'true');
        expect(await screen.findByText('Sin videos registrados')).toBeInTheDocument();
    });

    it('resuelve fuentes de video seguras y renderiza el reproductor cuando hay tutoriales', () => {
        expect(resolveVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
            kind: 'embed',
            provider: 'youtube',
            src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'
        });
        expect(resolveVideoSource('/videos/tutorial-diitra.mp4')).toEqual({
            kind: 'native',
            src: '/videos/tutorial-diitra.mp4'
        });
        expect(resolveVideoSource('javascript:alert(1)')).toEqual({ kind: 'invalid' });

        render(
            <HelpVideoPanel
                moduleTitle="Panel de Administración DIITRA"
                videos={[
                    {
                        id: 'v1',
                        title: 'Introducción al sistema',
                        description: 'Recorrido inicial del módulo',
                        duration: '02:15',
                        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
                    },
                    {
                        id: 'v2',
                        title: 'Gestión de convocatorias',
                        duration: '03:40',
                        url: '/videos/convocatorias.mp4'
                    }
                ]}
                onBackToGuide={vi.fn()}
            />
        );

        const iframe = document.querySelector('iframe');
        expect(iframe).not.toBeNull();
        expect(iframe?.getAttribute('src')).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');

        fireEvent.click(screen.getByText('Gestión de convocatorias'));
        const videoEl = document.querySelector('video');
        expect(videoEl).not.toBeNull();
        expect(videoEl?.getAttribute('src')).toBe('/videos/convocatorias.mp4');
    });

    it('resuelve contextKey, query params y alias en resolveHelpConfig', () => {
        expect(resolveHelpConfig('/dashboard', '', '/investigacion/workspace').title).toBe(
            'Espacio de Trabajo del Proyecto'
        );
        expect(resolveHelpConfig('/configuracion', '?tab=parametros').title).toBe(
            'Parámetros Normativos y Catálogos'
        );
        expect(resolveHelpConfig('/formatos').title).toBe(
            'Formatos Oficiales y Plantillas'
        );
        expect(resolveHelpConfig('/investigacion/workspace/PROTO/abc-123').title).toBe(
            'Espacio de Trabajo del Proyecto'
        );
    });

    it('emite evento global HELP_OPEN_EVENT mediante openContextualHelp', () => {
        const listener = vi.fn();
        window.addEventListener(HELP_OPEN_EVENT, listener);
        openContextualHelp({ mode: 'videos', contextKey: '/investigacion/workspace' });
        window.removeEventListener(HELP_OPEN_EVENT, listener);

        expect(listener).toHaveBeenCalledTimes(1);
        const event = listener.mock.calls[0][0] as CustomEvent;
        expect(event.detail).toEqual({
            mode: 'videos',
            contextKey: '/investigacion/workspace'
        });
    });
});
