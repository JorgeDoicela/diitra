import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PageBreadcrumb } from '../PageBreadcrumb';

describe('PageBreadcrumb', () => {
    it('no renderiza nada cuando no hay items ni destino de retorno', () => {
        const { container } = render(
            <MemoryRouter>
                <PageBreadcrumb items={[]} />
            </MemoryRouter>
        );
        expect(container.firstChild).toBeNull();
    });

    it('renderiza 2 niveles con enlace de retorno inferido y estilo mono en el código', () => {
        render(
            <MemoryRouter>
                <PageBreadcrumb
                    items={[
                        { label: 'Investigación', to: '/investigacion' },
                        { label: 'Proyecto #6C389AB5', mono: true },
                    ]}
                />
            </MemoryRouter>
        );

        const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
        expect(nav).toBeTruthy();

        const backLink = screen.getByRole('link', { name: 'Volver a Investigación' });
        expect(backLink.getAttribute('href')).toBe('/investigacion');

        const parentLink = screen.getByRole('link', { name: 'Investigación' });
        expect(parentLink.getAttribute('href')).toBe('/investigacion');

        const current = screen.getByText('Proyecto #6C389AB5');
        expect(current.getAttribute('aria-current')).toBe('page');
        expect(current.className).toContain('font-mono');
    });

    it('renderiza 3 niveles y apunta la flecha atrás al penúltimo nivel automáticamente', () => {
        render(
            <MemoryRouter>
                <PageBreadcrumb
                    backTitle="Volver al Workspace del Proyecto"
                    items={[
                        { label: 'Investigación', to: '/investigacion' },
                        { label: 'Proyecto #ABC123', to: '/investigacion/workspace/1', mono: true },
                        { label: 'Presupuesto' },
                    ]}
                />
            </MemoryRouter>
        );

        const backLink = screen.getByRole('link', { name: 'Volver al Workspace del Proyecto' });
        expect(backLink.getAttribute('href')).toBe('/investigacion/workspace/1');

        expect(screen.getByRole('link', { name: 'Investigación' }).getAttribute('href')).toBe('/investigacion');
        expect(screen.getByRole('link', { name: 'Proyecto #ABC123' }).getAttribute('href')).toBe('/investigacion/workspace/1');
        expect(screen.getByText('Presupuesto').getAttribute('aria-current')).toBe('page');
    });

    it('soporta navegación imperativa con onBack y onClick en segmentos', () => {
        const handleBack = vi.fn();

        render(
            <MemoryRouter>
                <PageBreadcrumb
                    onBack={handleBack}
                    backTitle="Volver al proyecto"
                    items={[
                        { label: 'Volver al Proyecto', onClick: handleBack },
                        { label: 'INV-2026-01', mono: true },
                    ]}
                />
            </MemoryRouter>
        );

        fireEvent.click(screen.getByRole('button', { name: 'Volver al proyecto' }));
        fireEvent.click(screen.getByRole('button', { name: 'Volver al Proyecto' }));

        expect(handleBack).toHaveBeenCalledTimes(2);
    });

    it('permite un único item navegable cuando no existe código secundario', () => {
        const handleBack = vi.fn();

        render(
            <MemoryRouter>
                <PageBreadcrumb
                    onBack={handleBack}
                    items={[{ label: 'Evaluación por Pares', onClick: handleBack }]}
                />
            </MemoryRouter>
        );

        const buttons = screen.getAllByRole('button');
        expect(buttons).toHaveLength(2);
        fireEvent.click(screen.getByRole('button', { name: 'Evaluación por Pares' }));
        expect(handleBack).toHaveBeenCalledTimes(1);
    });
});
