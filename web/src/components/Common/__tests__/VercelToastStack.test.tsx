import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { VercelToastStack, type Toast } from '../VercelToastStack';

describe('VercelToastStack', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('no renderiza nada cuando la lista de toasts está vacía', () => {
        const { container } = render(
            <VercelToastStack toasts={[]} onDismiss={vi.fn()} navigate={vi.fn()} />
        );
        expect(container.firstChild).toBeNull();
    });

    it('renderiza toasts con atributos de accesibilidad y contador de repetición', () => {
        const toasts: Toast[] = [
            {
                id: 't1',
                title: 'Tipo actualizado',
                body: 'Se actualizó el tipo a "Investigación Aplicada".',
                type: 'success',
                count: 2,
                updatedAt: Date.now()
            },
            {
                id: 't2',
                title: 'Error de red',
                body: 'No se pudo conectar con el servidor.',
                type: 'error',
                count: 1,
                updatedAt: Date.now()
            }
        ];

        render(<VercelToastStack toasts={toasts} onDismiss={vi.fn()} navigate={vi.fn()} />);

        expect(screen.getByRole('region', { name: 'Notificaciones' })).toHaveAttribute(
            'data-toast-container',
            'true'
        );
        expect(screen.getByRole('status')).toHaveTextContent('Tipo actualizado');
        expect(screen.getByText('×2')).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent('Error de red');
    });

    it('no reinicia el temporizador del toast existente cuando se agrega otro toast', () => {
        const onDismiss = vi.fn();
        const navigate = vi.fn();
        const now = Date.now();

        const firstToast: Toast = {
            id: 't1',
            title: 'Primero',
            body: 'Mensaje inicial',
            type: 'success',
            updatedAt: now
        };

        const { rerender } = render(
            <VercelToastStack toasts={[firstToast]} onDismiss={onDismiss} navigate={navigate} />
        );

        // Avanzar 3000ms (quedan 1500ms de los 4500ms)
        act(() => {
            vi.advanceTimersByTime(3000);
        });
        expect(onDismiss).not.toHaveBeenCalled();

        // Agregar un segundo toast sin tocar el primero
        const secondToast: Toast = {
            id: 't2',
            title: 'Segundo',
            body: 'Otro mensaje',
            type: 'info',
            updatedAt: now + 3000
        };
        rerender(
            <VercelToastStack
                toasts={[firstToast, secondToast]}
                onDismiss={onDismiss}
                navigate={navigate}
            />
        );

        // Avanzar 1500ms + 180ms de animación de salida -> el primero debe expirar, el segundo NO
        act(() => {
            vi.advanceTimersByTime(1700);
        });

        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('t1');
    });

    it('pausa el auto-descarte en hover y lo reanuda al salir', () => {
        const onDismiss = vi.fn();
        const toast: Toast = {
            id: 't-hover',
            title: 'Tipo eliminado',
            body: 'El tipo fue eliminado.',
            type: 'success',
            updatedAt: Date.now()
        };

        render(<VercelToastStack toasts={[toast]} onDismiss={onDismiss} navigate={vi.fn()} />);

        const statusEl = screen.getByRole('status');
        fireEvent.mouseEnter(statusEl);

        act(() => {
            vi.advanceTimersByTime(10000);
        });
        expect(onDismiss).not.toHaveBeenCalled();

        fireEvent.mouseLeave(statusEl);

        act(() => {
            vi.advanceTimersByTime(4700);
        });
        expect(onDismiss).toHaveBeenCalledWith('t-hover');
    });

    it('cierra el toast al hacer clic en el botón de cierre con animación de salida', () => {
        const onDismiss = vi.fn();
        const toast: Toast = {
            id: 't-close',
            title: 'Guardado',
            body: 'Cambios aplicados.',
            type: 'success',
            updatedAt: Date.now()
        };

        render(<VercelToastStack toasts={[toast]} onDismiss={onDismiss} navigate={vi.fn()} />);

        fireEvent.click(screen.getByRole('button', { name: 'Cerrar notificación' }));
        expect(screen.getByRole('status')).toHaveClass('toast-vercel-exiting');
        expect(onDismiss).not.toHaveBeenCalled();

        act(() => {
            vi.advanceTimersByTime(180);
        });
        expect(onDismiss).toHaveBeenCalledWith('t-close');
    });

    it('muestra el botón Deshacer cuando el toast tiene onUndo, extiende duración a 8s y ejecuta la reversión', async () => {
        const onDismiss = vi.fn();
        const onUndo = vi.fn().mockResolvedValue(undefined);
        const toast: Toast = {
            id: 't-undo',
            title: 'Tipo eliminado',
            body: 'Se eliminó "Semilleros" del catálogo.',
            type: 'success',
            onUndo,
            updatedAt: Date.now()
        };

        render(<VercelToastStack toasts={[toast]} onDismiss={onDismiss} navigate={vi.fn()} />);

        // A los 5000ms todavía debe seguir visible porque los toasts con onUndo duran 8000ms
        act(() => {
            vi.advanceTimersByTime(5000);
        });
        expect(onDismiss).not.toHaveBeenCalled();

        const undoBtn = screen.getByRole('button', { name: 'Deshacer' });
        await act(async () => {
            fireEvent.click(undoBtn);
            await Promise.resolve();
        });

        expect(onUndo).toHaveBeenCalledTimes(1);

        act(() => {
            vi.advanceTimersByTime(180);
        });
        expect(onDismiss).toHaveBeenCalledWith('t-undo');
    });
});
