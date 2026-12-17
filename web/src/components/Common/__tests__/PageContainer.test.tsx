import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PageContainer } from '../PageContainer';
import { PageBreadcrumb } from '../PageBreadcrumb';
import { PageHeader } from '../PageHeader';

describe('PageContainer', () => {
    it('renderiza un elemento <main> por defecto con ancho 1600px y padding estándar', () => {
        render(
            <PageContainer>
                <p>Contenido principal</p>
            </PageContainer>
        );

        const main = screen.getByRole('main');
        expect(main.className).toContain('bg-bg-deep');
        expect(main.className).toContain('lg:p-10');

        const inner = main.firstElementChild as HTMLElement;
        expect(inner.className).toContain('max-w-[1600px]');
        expect(screen.getByText('Contenido principal')).toBeTruthy();
    });

    it('soporta slot de breadcrumb y PageHeader integrados con espaciado consistente', () => {
        render(
            <MemoryRouter>
                <PageContainer
                    spacing="md"
                    breadcrumb={
                        <PageBreadcrumb
                            items={[
                                { label: 'Solicitudes', to: '/solicitudes' },
                                { label: 'Adopción de Proyectos' },
                            ]}
                        />
                    }
                >
                    <PageHeader
                        title="Bandeja de Adopción"
                        description="Rescate de proyectos inconclusos."
                    />
                </PageContainer>
            </MemoryRouter>
        );

        expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
        expect(screen.getByRole('heading', { level: 1, name: 'Bandeja de Adopción' })).toBeTruthy();
        expect(screen.getByText('Rescate de proyectos inconclusos.')).toBeTruthy();
    });

    it('permite renderizar como <div> sin padding para modos embebidos', () => {
        const { container } = render(
            <PageContainer as="div" padding="none" size="full">
                <span>Vista embebida</span>
            </PageContainer>
        );

        expect(screen.queryByRole('main')).toBeNull();
        expect(container.firstElementChild?.tagName).toBe('DIV');
        expect(screen.getByText('Vista embebida')).toBeTruthy();
    });
});
