import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GeistDatePicker } from '../GeistDatePicker';

describe('components/Common — GeistDatePicker & GeistCalendar', () => {
    it('abre el calendario en portal, selecciona un día y respeta valueFormat="display"', () => {
        const onChange = vi.fn();
        render(<GeistDatePicker label="Fecha Apertura" value="15/12/2026" onChange={onChange} />);

        expect(screen.getByText('15/12/2026')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /15\/12\/2026/i }));

        expect(screen.getByRole('dialog', { name: 'Selector de fecha' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '20' }));

        expect(onChange).toHaveBeenCalledWith('20/12/2026');
    });

    it('convierte automáticamente entre ISO y display cuando valueFormat="iso"', () => {
        const onChange = vi.fn();
        render(
            <GeistDatePicker
                label="Fecha Egreso"
                value="2026-12-15"
                valueFormat="iso"
                onChange={onChange}
            />
        );

        expect(screen.getByText('15/12/2026')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /15\/12\/2026/i }));
        fireEvent.click(screen.getByRole('button', { name: '22' }));

        expect(onChange).toHaveBeenCalledWith('2026-12-22');
    });

    it('respeta minDate y maxDate incluyendo días de relleno y botón Hoy', () => {
        const onChange = vi.fn();
        render(
            <GeistDatePicker
                value="15/12/2026"
                minDate="10/12/2026"
                maxDate="20/12/2026"
                onChange={onChange}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /15\/12\/2026/i }));

        const day5Buttons = screen.getAllByRole('button', { name: '5' });
        day5Buttons.forEach(btn => expect(btn).toBeDisabled());

        const day25 = screen.getByRole('button', { name: '25' });
        expect(day25).toBeDisabled();

        const day18 = screen.getByRole('button', { name: '18' });
        expect(day18).not.toBeDisabled();
    });

    it('oculta acciones de limpiar cuando clearable={false} y soporta ISO con timezone en minDate', () => {
        const onChange = vi.fn();
        render(
            <GeistDatePicker
                value="2026-12-15"
                valueFormat="iso"
                minDate="2026-12-12T00:00:00-05:00"
                clearable={false}
                onChange={onChange}
            />
        );

        expect(screen.queryByRole('button', { name: 'Borrar fecha' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /15\/12\/2026/i }));
        expect(screen.queryByRole('button', { name: 'Limpiar' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: '11' })).toBeDisabled();
        expect(screen.getByRole('button', { name: '12' })).not.toBeDisabled();
    });

    it('cierra el submenú de mes o año al hacer clic fuera dentro del calendario', () => {
        const onChange = vi.fn();
        render(<GeistDatePicker value="15/12/2026" onChange={onChange} />);

        fireEvent.click(screen.getByRole('button', { name: /15\/12\/2026/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Diciembre' }));
        expect(screen.getByRole('button', { name: 'Julio' })).toBeInTheDocument();

        // Clic fuera del submenú (sobre un encabezado de día dentro del calendario)
        fireEvent.mouseDown(screen.getByText('Ju'));
        expect(screen.queryByRole('button', { name: 'Julio' })).not.toBeInTheDocument();
        // El calendario principal permanece abierto
        expect(screen.getByRole('dialog', { name: 'Selector de fecha' })).toBeInTheDocument();
    });
});
