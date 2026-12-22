import React, { useRef, useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GeistValidationPopover } from '../GeistValidationPopover';
import { GeistFormValidationProvider } from '../GeistFormValidationProvider';
import { GeistFormField } from '../GeistFormField';
import { GeistSelect } from '../GeistSelect';
import { GeistDatePicker } from '../GeistDatePicker';
import { useValidationPopover } from '../validation/validationContext';
import {
    computePopoverGeometry,
    resolveValidationMessage
} from '../validation/validationMessages';

const mockAnchorRect = (
    el: HTMLElement,
    rect: Partial<DOMRect> = { left: 100, top: 120, right: 400, bottom: 160, width: 300, height: 40 }
) => {
    const fullRect: DOMRect = {
        x: rect.left ?? 100,
        y: rect.top ?? 120,
        left: rect.left ?? 100,
        top: rect.top ?? 120,
        right: rect.right ?? 400,
        bottom: rect.bottom ?? 160,
        width: rect.width ?? 300,
        height: rect.height ?? 40,
        toJSON: () => ({})
    };
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(fullRect);
};

describe('components/Common — Sistema Unificado de Validación Geist', () => {
    describe('validationMessages — resolución de mensajes y geometría', () => {
        it('resuelve mensajes en español para distintos estados de ValidityState', () => {
            const textInput = document.createElement('input');
            textInput.required = true;
            expect(resolveValidationMessage(textInput)).toBe('Completa este campo');

            const customMsgInput = document.createElement('input');
            customMsgInput.required = true;
            customMsgInput.dataset.validationMessage = 'Ingresa el código de convocatoria';
            expect(resolveValidationMessage(customMsgInput)).toBe('Ingresa el código de convocatoria');

            const emailInput = document.createElement('input');
            emailInput.type = 'email';
            emailInput.value = 'correo-invalido';
            expect(resolveValidationMessage(emailInput)).toBe('Ingresa un correo electrónico válido');

            const selectEl = document.createElement('select');
            selectEl.required = true;
            const emptyOpt = document.createElement('option');
            emptyOpt.value = '';
            selectEl.appendChild(emptyOpt);
            expect(resolveValidationMessage(selectEl)).toBe('Selecciona una opción de la lista');

            const checkboxEl = document.createElement('input');
            checkboxEl.type = 'checkbox';
            checkboxEl.required = true;
            expect(resolveValidationMessage(checkboxEl)).toBe('Marca esta casilla para continuar');

            const numInput = document.createElement('input');
            numInput.type = 'number';
            numInput.min = '10';
            numInput.value = '4';
            expect(resolveValidationMessage(numInput)).toBe('El valor mínimo permitido es 10');

            const patternInput = document.createElement('input');
            patternInput.pattern = '[A-Z]{3}-\\d{4}';
            patternInput.title = 'Usa el formato ABC-2026';
            patternInput.value = 'abc';
            expect(resolveValidationMessage(patternInput)).toBe('Usa el formato ABC-2026');
        });

        it('posiciona debajo del campo por defecto (como el nativo), hace auto-flip arriba si no hay espacio debajo y aplica clamping en móvil', () => {
            const normalRect = {
                x: 20,
                y: 200,
                left: 20,
                top: 200,
                right: 340,
                bottom: 240,
                width: 320,
                height: 40,
                toJSON: () => ({})
            } as DOMRect;

            const bottomStart = computePopoverGeometry(
                normalRect,
                { width: 200, height: 38 },
                'auto',
                { width: 1280, height: 800 }
            );
            expect(bottomStart.actualSide).toBe('bottom');
            expect(bottomStart.top).toBeGreaterThan(normalRect.bottom);
            expect(bottomStart.left).toBe(normalRect.left);

            const bottomEdgeRect = {
                x: 20,
                y: 745,
                left: 20,
                top: 745,
                right: 340,
                bottom: 785,
                width: 320,
                height: 40,
                toJSON: () => ({})
            } as DOMRect;

            const flippedUp = computePopoverGeometry(
                bottomEdgeRect,
                { width: 200, height: 38 },
                'auto',
                { width: 1280, height: 800 }
            );
            expect(flippedUp.actualSide).toBe('top');
            expect(flippedUp.top).toBeLessThan(bottomEdgeRect.top);

            const rightEdgeRect = {
                x: 280,
                y: 200,
                left: 280,
                top: 200,
                right: 350,
                bottom: 240,
                width: 70,
                height: 40,
                toJSON: () => ({})
            } as DOMRect;

            const clamped = computePopoverGeometry(
                rightEdgeRect,
                { width: 240, height: 38 },
                'auto',
                { width: 360, height: 700 }
            );
            expect(clamped.left).toBeGreaterThanOrEqual(12);
            expect(clamped.left + 240).toBeLessThanOrEqual(360 - 12);
        });
    });

    describe('GeistValidationPopover — componente visual reutilizable', () => {
        it('se monta en document.body con accesibilidad adecuada y cierra con Escape y botón', async () => {
            const onDismiss = vi.fn();
            const anchor = document.createElement('input');
            document.body.appendChild(anchor);
            mockAnchorRect(anchor);

            const { rerender } = render(
                <GeistValidationPopover
                    anchorEl={anchor}
                    open={true}
                    message="Completa este campo"
                    severity="error"
                    dismissible={true}
                    onDismiss={onDismiss}
                />
            );

            const alertEl = await screen.findByRole('alert');
            expect(alertEl).toHaveTextContent('Completa este campo');
            expect(alertEl.parentElement).toBe(document.body);
            expect(alertEl).toHaveAttribute('data-severity', 'error');

            fireEvent.keyDown(document, { key: 'Escape' });
            expect(onDismiss).toHaveBeenCalledTimes(1);

            fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso de validación' }));
            expect(onDismiss).toHaveBeenCalledTimes(2);

            rerender(
                <GeistValidationPopover
                    anchorEl={anchor}
                    open={true}
                    title="Formato sugerido"
                    message="Ejemplo: CONV-2026-TEC"
                    severity="info"
                    onDismiss={onDismiss}
                />
            );
            const statusEl = await screen.findByRole('status');
            expect(statusEl).toHaveTextContent('Formato sugerido');
            expect(statusEl).toHaveTextContent('Ejemplo: CONV-2026-TEC');

            anchor.remove();
        });
    });

    describe('GeistFormValidationProvider — intercepción global y API imperativa', () => {
        it('intercepta el evento invalid de formularios HTML5, muestra solo el primero y limpia al escribir', async () => {
            render(
                <GeistFormValidationProvider>
                    <form>
                        <input aria-label="Código" required />
                        <input aria-label="Título" required />
                        <button type="submit">Guardar</button>
                    </form>
                </GeistFormValidationProvider>
            );

            const codigoInput = screen.getByLabelText('Código');
            const tituloInput = screen.getByLabelText('Título');
            mockAnchorRect(codigoInput);
            mockAnchorRect(tituloInput, { left: 100, top: 200, right: 400, bottom: 240, width: 300, height: 40 });

            // Simular la secuencia del navegador al enviar un form con 2 campos inválidos
            const firstInvalid = new Event('invalid', { cancelable: true, bubbles: false });
            const secondInvalid = new Event('invalid', { cancelable: true, bubbles: false });
            act(() => {
                codigoInput.dispatchEvent(firstInvalid);
                tituloInput.dispatchEvent(secondInvalid);
            });

            expect(firstInvalid.defaultPrevented).toBe(true);
            expect(secondInvalid.defaultPrevented).toBe(true);

            await waitFor(() => {
                expect(screen.getByRole('alert')).toHaveTextContent('Completa este campo');
            });

            expect(codigoInput).toHaveAttribute('data-geist-invalid', 'true');
            expect(codigoInput).toHaveAttribute('data-geist-state', 'error');
            expect(codigoInput).toHaveAttribute('aria-invalid', 'true');
            expect(tituloInput).not.toHaveAttribute('data-geist-invalid');

            // Al escribir en el campo, el popover y la marca visual se limpian automáticamente
            fireEvent.input(codigoInput, { target: { value: 'CONV-2026-TEC' } });
            await waitFor(() => {
                expect(screen.queryByRole('alert')).not.toBeInTheDocument();
            });
            expect(codigoInput).not.toHaveAttribute('data-geist-invalid');
            expect(codigoInput).not.toHaveAttribute('data-geist-state');
        });

        it('respeta el escape hatch data-native-validation="true"', () => {
            render(
                <GeistFormValidationProvider>
                    <form data-native-validation="true">
                        <input aria-label="Nativo" required />
                    </form>
                </GeistFormValidationProvider>
            );

            const nativeInput = screen.getByLabelText('Nativo');
            const invalidEvent = new Event('invalid', { cancelable: true, bubbles: false });
            nativeInput.dispatchEvent(invalidEvent);

            expect(invalidEvent.defaultPrevented).toBe(false);
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        });

        it('soporta reporte imperativo con useValidationPopover y estados de color semánticos', async () => {
            const ImperativeDemo = () => {
                const inputRef = useRef<HTMLInputElement>(null);
                const { reportFieldError, showValidation, hideValidation } = useValidationPopover();

                return (
                    <div>
                        <input ref={inputRef} aria-label="Código único" />
                        <button
                            type="button"
                            onClick={() => reportFieldError(inputRef, 'Este código ya está registrado')}
                        >
                            Reportar error
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                showValidation({
                                    anchor: inputRef,
                                    message: 'Verifica el año ingresado',
                                    severity: 'warning'
                                })
                            }
                        >
                            Reportar advertencia
                        </button>
                        <button type="button" onClick={hideValidation}>
                            Limpiar
                        </button>
                    </div>
                );
            };

            render(
                <GeistFormValidationProvider>
                    <ImperativeDemo />
                </GeistFormValidationProvider>
            );

            const input = screen.getByLabelText('Código único');
            mockAnchorRect(input);

            fireEvent.click(screen.getByRole('button', { name: 'Reportar error' }));
            await waitFor(() => {
                expect(screen.getByRole('alert')).toHaveTextContent('Este código ya está registrado');
            });
            expect(input).toHaveAttribute('data-geist-invalid', 'true');
            expect(input).toHaveAttribute('data-geist-state', 'error');

            fireEvent.click(screen.getByRole('button', { name: 'Reportar advertencia' }));
            await waitFor(() => {
                expect(screen.getByRole('alert')).toHaveTextContent('Verifica el año ingresado');
            });
            expect(input).toHaveAttribute('data-geist-state', 'warning');
            expect(input).not.toHaveAttribute('data-geist-invalid');

            fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
            await waitFor(() => {
                expect(screen.queryByRole('alert')).not.toBeInTheDocument();
            });
            expect(input).not.toHaveAttribute('data-geist-state');
        });

        it('se integra con GeistSelect required y GeistDatePicker required', async () => {
            const CustomControlsForm = () => {
                const [periodo, setPeriodo] = useState('');
                const [fecha, setFecha] = useState('');

                return (
                    <form>
                        <GeistSelect
                            required
                            value={periodo}
                            options={[{ value: '2026-1', label: 'Periodo 2026-1' }]}
                            placeholder="Seleccionar Periodo..."
                            onChange={val => setPeriodo(String(val))}
                        />
                        <GeistDatePicker
                            required
                            value={fecha}
                            onChange={setFecha}
                            placeholder="dd/mm/aaaa"
                        />
                    </form>
                );
            };

            const { container } = render(
                <GeistFormValidationProvider>
                    <CustomControlsForm />
                </GeistFormValidationProvider>
            );

            const proxies = container.querySelectorAll<HTMLInputElement>('[data-validation-proxy="true"]');
            expect(proxies).toHaveLength(2);

            const selectAnchor = proxies[0].closest<HTMLElement>('[data-validation-anchor="true"]');
            expect(selectAnchor).not.toBeNull();
            mockAnchorRect(selectAnchor!);

            const invalidEvent = new Event('invalid', { cancelable: true, bubbles: false });
            act(() => {
                proxies[0].dispatchEvent(invalidEvent);
            });

            await waitFor(() => {
                expect(screen.getByRole('alert')).toHaveTextContent('Selecciona una opción de la lista');
            });
            expect(selectAnchor).toHaveAttribute('data-geist-invalid', 'true');

            // Al abrir y seleccionar una opción, se cierra la validación
            fireEvent.mouseDown(screen.getByRole('button', { name: 'Seleccionar Periodo...' }));
            await waitFor(() => {
                expect(screen.queryByRole('alert')).not.toBeInTheDocument();
            });
            fireEvent.click(screen.getByRole('button', { name: 'Seleccionar Periodo...' }));
            fireEvent.click(screen.getByRole('button', { name: 'Periodo 2026-1' }));

            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        });

        it('conserva siempre el PRIMER campo inválido en orden DOM incluso con microtask checkpoints entre eventos invalid', async () => {
            render(
                <GeistFormValidationProvider>
                    <form>
                        <input aria-label="Código" required />
                        <input aria-label="Fecha Apertura" required data-validation-message="Selecciona fecha apertura" />
                        <input aria-label="Fecha Cierre" required data-validation-message="Selecciona fecha cierre" />
                    </form>
                </GeistFormValidationProvider>
            );

            const codigoInput = screen.getByLabelText('Código');
            const aperturaInput = screen.getByLabelText('Fecha Apertura');
            const cierreInput = screen.getByLabelText('Fecha Cierre');
            mockAnchorRect(codigoInput);
            mockAnchorRect(aperturaInput, { left: 100, top: 220, right: 240, bottom: 260, width: 140, height: 40 });
            mockAnchorRect(cierreInput, { left: 260, top: 220, right: 400, bottom: 260, width: 140, height: 40 });

            // Simular microtask checkpoints entre cada dispatchEvent como hace Blink/Chromium en submit nativo
            await act(async () => {
                codigoInput.dispatchEvent(new Event('invalid', { cancelable: true, bubbles: false }));
                await Promise.resolve();
                aperturaInput.dispatchEvent(new Event('invalid', { cancelable: true, bubbles: false }));
                await Promise.resolve();
                cierreInput.dispatchEvent(new Event('invalid', { cancelable: true, bubbles: false }));
            });

            await waitFor(() => {
                expect(screen.getByRole('alert')).toHaveTextContent('Completa este campo');
            });
            expect(codigoInput).toHaveAttribute('data-geist-invalid', 'true');
            expect(aperturaInput).not.toHaveAttribute('data-geist-invalid');
            expect(cierreInput).not.toHaveAttribute('data-geist-invalid');
        });

        it('soporta GeistSelect multiple required permitiendo seleccionar varios valores sin cerrar el menú', async () => {
            const MultiSelectForm = () => {
                const [selected, setSelected] = useState<number[]>([]);
                return (
                    <form>
                        <GeistSelect
                            multiple
                            required
                            values={selected}
                            options={[
                                { value: 1, label: 'Investigación Aplicada' },
                                { value: 2, label: 'Semilleros' },
                                { value: 3, label: 'Retos de Innovación Abierta' }
                            ]}
                            placeholder="Seleccionar Tipo(s)..."
                            onChangeValues={vals => setSelected(vals.map(Number))}
                        />
                    </form>
                );
            };

            const { container } = render(
                <GeistFormValidationProvider>
                    <MultiSelectForm />
                </GeistFormValidationProvider>
            );

            const proxy = container.querySelector<HTMLInputElement>('[data-validation-proxy="true"]')!;
            const anchor = proxy.closest<HTMLElement>('[data-validation-anchor="true"]')!;
            mockAnchorRect(anchor);

            act(() => {
                proxy.dispatchEvent(new Event('invalid', { cancelable: true, bubbles: false }));
            });

            await waitFor(() => {
                expect(screen.getByRole('alert')).toHaveTextContent('Selecciona al menos una opción');
            });

            fireEvent.click(screen.getByRole('button', { name: 'Seleccionar Tipo(s)...' }));
            fireEvent.click(screen.getByRole('button', { name: 'Investigación Aplicada' }));
            // En modo múltiple el menú sigue abierto para elegir una segunda opción
            fireEvent.click(screen.getByRole('button', { name: 'Semilleros' }));

            expect(proxy.value).toBe('1,2');
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        });
    });

    describe('GeistFormField — wrapper reutilizable de campo', () => {
        it('soporta modos inline y popover con etiqueta y marca de obligatoriedad', () => {
            const { rerender } = render(
                <GeistFormField
                    label="Código Identificador"
                    htmlFor="codigo-id"
                    required
                    error="Código duplicado"
                    errorDisplay="inline"
                >
                    <input id="codigo-id" />
                </GeistFormField>
            );

            expect(screen.getByText('Código Identificador')).toBeInTheDocument();
            expect(screen.getByRole('alert')).toHaveTextContent('Código duplicado');

            rerender(
                <GeistFormField
                    label="Código Identificador"
                    htmlFor="codigo-id"
                    hint="Usa mayúsculas y guiones"
                    errorDisplay="inline"
                >
                    <input id="codigo-id" />
                </GeistFormField>
            );
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
            expect(screen.getByText('Usa mayúsculas y guiones')).toBeInTheDocument();
        });
    });
});
