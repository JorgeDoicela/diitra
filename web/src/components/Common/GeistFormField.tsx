import React, { useId, useRef } from 'react';
import { GeistValidationPopover } from './GeistValidationPopover';
import type { ValidationPlacement, ValidationSeverity } from './validation/validationMessages';

export type FieldErrorDisplay = 'popover' | 'inline' | 'both';

export interface GeistFormFieldProps {
    /** Etiqueta visible del campo */
    label?: string;
    /** ID del control interno para vincular htmlFor */
    htmlFor?: string;
    /** Indica visualmente que el campo es obligatorio */
    required?: boolean;
    /** Acción opcional alineada a la derecha del label */
    labelAction?: React.ReactNode;
    /** Texto de ayuda o especificación bajo el campo */
    hint?: string;
    /** Mensaje de error o validación controlado */
    error?: string | null;
    /** Severidad del aviso (default: 'error') */
    severity?: ValidationSeverity;
    /** Modo de presentación del error: 'popover', 'inline' o 'both' (default: 'popover') */
    errorDisplay?: FieldErrorDisplay;
    /** Posición preferida del popover cuando errorDisplay incluye 'popover' */
    popoverPlacement?: ValidationPlacement;
    /** Control explícito de apertura del popover (por defecto se abre si hay error) */
    popoverOpen?: boolean;
    /** Callback al cerrar el popover */
    onDismissError?: () => void;
    /** Clases CSS para el contenedor */
    className?: string;
    children: React.ReactNode;
}

/**
 * Contenedor estándar Geist para campos de formulario (1 sola capa, sin anidamiento excesivo).
 * Centraliza etiqueta, indicador de obligatoriedad, ayuda y feedback de validación
 * (en popover flotante Geist, texto inline o ambos).
 */
export const GeistFormField: React.FC<GeistFormFieldProps> = ({
    label,
    htmlFor,
    required = false,
    labelAction,
    hint,
    error,
    severity = 'error',
    errorDisplay = 'popover',
    popoverPlacement = 'auto',
    popoverOpen,
    onDismissError,
    className = '',
    children
}) => {
    const generatedErrorId = useId();
    const anchorRef = useRef<HTMLDivElement>(null);

    const trimmedError = error?.trim() ?? '';
    const hasError = Boolean(trimmedError);
    const showPopover =
        (errorDisplay === 'popover' || errorDisplay === 'both') &&
        (popoverOpen ?? hasError);
    const showInline =
        (errorDisplay === 'inline' || errorDisplay === 'both') && hasError;

    const inlineTone =
        severity === 'warning'
            ? 'text-warning'
            : severity === 'info'
            ? 'text-info'
            : severity === 'success'
            ? 'text-success'
            : 'text-error';

    return (
        <div className={`space-y-2 ${className}`}>
            {(label || labelAction) && (
                <div className="flex items-center justify-between gap-2">
                    {label ? (
                        <label
                            htmlFor={htmlFor}
                            className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1 inline-flex items-center gap-1"
                        >
                            <span>{label}</span>
                            {required && (
                                <span className="text-error font-bold" aria-hidden="true">
                                    *
                                </span>
                            )}
                        </label>
                    ) : (
                        <span />
                    )}
                    {labelAction}
                </div>
            )}

            <div
                ref={anchorRef}
                data-validation-anchor="true"
                data-geist-state={hasError ? severity : undefined}
                data-geist-invalid={hasError && severity === 'error' ? 'true' : undefined}
                className="relative"
            >
                {children}
            </div>

            {showInline && (
                <p
                    id={generatedErrorId}
                    role={severity === 'info' || severity === 'success' ? 'status' : 'alert'}
                    className={`text-[11px] font-medium ml-1 leading-snug ${inlineTone}`}
                >
                    {trimmedError}
                </p>
            )}

            {hint && !showInline && (
                <p className="text-[11px] text-text-dim ml-1 leading-snug">{hint}</p>
            )}

            {showPopover && (
                <GeistValidationPopover
                    id={!showInline ? generatedErrorId : undefined}
                    anchorRef={anchorRef}
                    open={showPopover}
                    message={trimmedError}
                    severity={severity}
                    placement={popoverPlacement}
                    onDismiss={onDismissError}
                />
            )}
        </div>
    );
};
