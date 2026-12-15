import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { GeistValidationPopover } from './GeistValidationPopover';
import {
    isValidatableElement,
    resolveAnchorElement,
    resolveValidationMessage
} from './validation/validationMessages';
import {
    resolveTargetElement,
    ValidationContext,
    type ActiveValidationState,
    type ShowValidationOptions,
    type ValidationContextValue,
    type ValidationTarget
} from './validation/validationContext';

export interface GeistFormValidationProviderProps {
    children: React.ReactNode;
    /** Permite desactivar la intercepción global automática en casos especiales (default: true) */
    interceptNativeForms?: boolean;
}

const focusAndRevealElement = (sourceEl: HTMLElement, anchorEl: HTMLElement) => {
    // Desplazar suavemente si el elemento ancla no está visible en el viewport
    if (typeof anchorEl.scrollIntoView === 'function') {
        const rect = anchorEl.getBoundingClientRect();
        const outOfView = rect.top < 16 || rect.bottom > window.innerHeight - 16;
        if (outOfView) {
            anchorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    // Si es un input proxy oculto (ej. GeistSelect / GeistDatePicker), enfocar el trigger visible
    const isProxy = sourceEl.dataset.validationProxy === 'true';
    if (isProxy) {
        const focusableTrigger =
            anchorEl.matches('button, [tabindex]:not([tabindex="-1"])')
                ? anchorEl
                : anchorEl.querySelector<HTMLElement>(
                      'button:not([disabled]), [tabindex]:not([tabindex="-1"]), input:not([data-validation-proxy="true"]):not([disabled])'
                  );
        if (focusableTrigger && typeof focusableTrigger.focus === 'function') {
            focusableTrigger.focus({ preventScroll: true });
        }
        return;
    }

    if (typeof sourceEl.focus === 'function') {
        sourceEl.focus({ preventScroll: true });
    }
};

export const GeistFormValidationProvider: React.FC<GeistFormValidationProviderProps> = ({
    children,
    interceptNativeForms = true
}) => {
    const popoverId = useId();
    const [activeValidation, setActiveValidation] = useState<ActiveValidationState | null>(null);

    const activeStateRef = useRef<ActiveValidationState | null>(null);
    const markedAnchorRef = useRef<HTMLElement | null>(null);
    const prevGeistStateRef = useRef<string | null>(null);
    const prevAriaInvalidRef = useRef<string | null>(null);
    const prevAriaDescribedByRef = useRef<string | null>(null);
    const autoCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const burstFirstElRef = useRef<HTMLElement | null>(null);
    const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearAutoCloseTimer = useCallback(() => {
        if (autoCloseTimerRef.current !== null) {
            clearTimeout(autoCloseTimerRef.current);
            autoCloseTimerRef.current = null;
        }
    }, []);

    const clearInvalidAttributes = useCallback(() => {
        const marked = markedAnchorRef.current;
        if (marked) {
            marked.removeAttribute('data-geist-invalid');
            if (prevGeistStateRef.current === null) {
                marked.removeAttribute('data-geist-state');
            } else {
                marked.setAttribute('data-geist-state', prevGeistStateRef.current);
            }
            if (prevAriaInvalidRef.current === null) {
                marked.removeAttribute('aria-invalid');
            } else {
                marked.setAttribute('aria-invalid', prevAriaInvalidRef.current);
            }
            if (prevAriaDescribedByRef.current === null) {
                marked.removeAttribute('aria-describedby');
            } else {
                marked.setAttribute('aria-describedby', prevAriaDescribedByRef.current);
            }
            markedAnchorRef.current = null;
            prevGeistStateRef.current = null;
            prevAriaInvalidRef.current = null;
            prevAriaDescribedByRef.current = null;
        }
    }, []);

    const hideValidation = useCallback(() => {
        clearAutoCloseTimer();
        clearInvalidAttributes();
        activeStateRef.current = null;
        setActiveValidation(null);
    }, [clearAutoCloseTimer, clearInvalidAttributes]);

    const showValidation = useCallback(
        (options: ShowValidationOptions) => {
            const sourceEl = resolveTargetElement(options.anchor);
            const cleanMessage = options.message?.trim();
            if (!sourceEl || !sourceEl.isConnected || !cleanMessage) {
                return;
            }

            clearAutoCloseTimer();
            clearInvalidAttributes();

            const anchorEl = resolveAnchorElement(sourceEl);
            const severity = options.severity ?? 'error';
            const shouldMarkField = options.markInvalid ?? true;

            if (shouldMarkField) {
                prevGeistStateRef.current = anchorEl.getAttribute('data-geist-state');
                prevAriaInvalidRef.current = anchorEl.getAttribute('aria-invalid');
                prevAriaDescribedByRef.current = anchorEl.getAttribute('aria-describedby');

                anchorEl.setAttribute('data-geist-state', severity);
                if (severity === 'error') {
                    anchorEl.setAttribute('data-geist-invalid', 'true');
                    anchorEl.setAttribute('aria-invalid', 'true');
                }

                const existingDescribedBy = prevAriaDescribedByRef.current?.trim();
                const nextDescribedBy = existingDescribedBy
                    ? `${existingDescribedBy} ${popoverId}`
                    : popoverId;
                anchorEl.setAttribute('aria-describedby', nextDescribedBy);
                markedAnchorRef.current = anchorEl;
            }

            if (options.autoFocus !== false) {
                focusAndRevealElement(sourceEl, anchorEl);
            }

            const nextState: ActiveValidationState = {
                anchorEl,
                sourceEl,
                message: cleanMessage,
                title: options.title,
                severity,
                placement: options.placement ?? 'auto',
                dismissible: options.dismissible ?? false,
                popoverId
            };

            activeStateRef.current = nextState;
            setActiveValidation(nextState);

            if (options.durationMs && options.durationMs > 0) {
                autoCloseTimerRef.current = setTimeout(() => {
                    hideValidation();
                }, options.durationMs);
            }
        },
        [clearAutoCloseTimer, clearInvalidAttributes, hideValidation, popoverId]
    );

    const reportFieldError = useCallback(
        (
            target: ValidationTarget,
            message: string,
            options?: Omit<ShowValidationOptions, 'anchor' | 'message'>
        ) => {
            showValidation({
                anchor: target,
                message,
                severity: 'error',
                autoFocus: true,
                markInvalid: true,
                ...options
            });
        },
        [showValidation]
    );

    const clearFieldError = useCallback(
        (target?: ValidationTarget) => {
            if (!target) {
                hideValidation();
                return;
            }
            const resolved = resolveTargetElement(target);
            const current = activeStateRef.current;
            if (!current || !resolved) return;
            if (
                current.sourceEl === resolved ||
                current.anchorEl === resolved ||
                current.anchorEl.contains(resolved)
            ) {
                hideValidation();
            }
        },
        [hideValidation]
    );

    const validateForm = useCallback((form: HTMLFormElement | null): boolean => {
        if (!form) return true;
        return form.reportValidity();
    }, []);

    // Intercepción global de validación nativa HTML5 (evento `invalid` en fase de captura)
    useEffect(() => {
        if (!interceptNativeForms || typeof document === 'undefined') return;

        const handleInvalid = (event: Event) => {
            if (!isValidatableElement(event.target)) return;
            const element = event.target;

            // Escape hatch explícito si algún formulario requiere validación nativa del navegador
            if (
                element.dataset.nativeValidation === 'true' ||
                element.closest('[data-native-validation="true"]')
            ) {
                return;
            }

            // Suprimir siempre la burbuja nativa del navegador
            event.preventDefault();

            // En un submit con múltiples campos inválidos, el navegador dispara `invalid`
            // para cada campo dentro de la misma macrotask (con microtask checkpoints entre ellos).
            // Agrupamos por macrotask (setTimeout 0) y conservamos siempre el PRIMER campo en orden DOM.
            const currentBurstEl = burstFirstElRef.current;
            if (currentBurstEl && currentBurstEl.isConnected) {
                const isEarlierInDom = Boolean(
                    currentBurstEl.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING
                );
                if (!isEarlierInDom) {
                    return;
                }
            }

            burstFirstElRef.current = element;
            if (burstTimerRef.current !== null) {
                clearTimeout(burstTimerRef.current);
            }
            burstTimerRef.current = setTimeout(() => {
                burstFirstElRef.current = null;
                burstTimerRef.current = null;
            }, 0);

            const message = resolveValidationMessage(element);
            showValidation({
                anchor: element,
                message,
                severity: 'error',
                autoFocus: true,
                markInvalid: true
            });
        };

        const handleFieldInteraction = (event: Event) => {
            const current = activeStateRef.current;
            if (!current) return;
            const target = event.target;
            if (!(target instanceof Node)) return;

            if (
                target === current.sourceEl ||
                target === current.anchorEl ||
                current.anchorEl.contains(target)
            ) {
                hideValidation();
            }
        };

        // Al hacer clic en el trigger de un control custom (GeistSelect / GeistDatePicker)
        // para abrir su menú o calendario, ocultar el popover para que no estorbe encima.
        const handleProxyTriggerOpen = (event: MouseEvent) => {
            const current = activeStateRef.current;
            if (!current || current.sourceEl.dataset.validationProxy !== 'true') return;
            const target = event.target;
            if (!(target instanceof Node)) return;
            if (target === current.anchorEl || current.anchorEl.contains(target)) {
                hideValidation();
            }
        };

        const handleFormReset = (event: Event) => {
            const current = activeStateRef.current;
            if (!current) return;
            const form = event.target;
            if (form instanceof HTMLFormElement && form.contains(current.sourceEl)) {
                hideValidation();
            }
        };

        const handleRouteChange = () => {
            if (activeStateRef.current) {
                hideValidation();
            }
        };

        document.addEventListener('invalid', handleInvalid, true);
        document.addEventListener('input', handleFieldInteraction, true);
        document.addEventListener('change', handleFieldInteraction, true);
        document.addEventListener('mousedown', handleProxyTriggerOpen, true);
        document.addEventListener('reset', handleFormReset, true);
        window.addEventListener('hashchange', handleRouteChange);
        window.addEventListener('popstate', handleRouteChange);

        return () => {
            document.removeEventListener('invalid', handleInvalid, true);
            document.removeEventListener('input', handleFieldInteraction, true);
            document.removeEventListener('change', handleFieldInteraction, true);
            document.removeEventListener('mousedown', handleProxyTriggerOpen, true);
            document.removeEventListener('reset', handleFormReset, true);
            window.removeEventListener('hashchange', handleRouteChange);
            window.removeEventListener('popstate', handleRouteChange);
            if (burstTimerRef.current !== null) {
                clearTimeout(burstTimerRef.current);
                burstTimerRef.current = null;
            }
            burstFirstElRef.current = null;
            clearAutoCloseTimer();
            clearInvalidAttributes();
        };
    }, [interceptNativeForms, showValidation, hideValidation, clearAutoCloseTimer, clearInvalidAttributes]);

    const contextValue = useMemo<ValidationContextValue>(
        () => ({
            activeValidation,
            showValidation,
            hideValidation,
            reportFieldError,
            clearFieldError,
            validateForm
        }),
        [activeValidation, showValidation, hideValidation, reportFieldError, clearFieldError, validateForm]
    );

    return (
        <ValidationContext.Provider value={contextValue}>
            {children}
            <GeistValidationPopover
                id={activeValidation?.popoverId}
                anchorEl={activeValidation?.anchorEl ?? null}
                open={Boolean(activeValidation)}
                message={activeValidation?.message}
                title={activeValidation?.title}
                severity={activeValidation?.severity ?? 'error'}
                placement={activeValidation?.placement ?? 'auto'}
                dismissible={activeValidation?.dismissible ?? false}
                onDismiss={hideValidation}
            />
        </ValidationContext.Provider>
    );
};
