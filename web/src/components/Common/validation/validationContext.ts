import { createContext, useContext } from 'react';
import type React from 'react';
import type { ValidationPlacement, ValidationSeverity } from './validationMessages';

export type ValidationTarget = HTMLElement | React.RefObject<HTMLElement | null> | null;

export interface ShowValidationOptions {
    /** Elemento DOM o RefObject al que se anclará el popover */
    anchor: ValidationTarget;
    /** Mensaje de validación a mostrar */
    message: string;
    /** Título opcional para validaciones con contexto adicional */
    title?: string;
    /** Severidad visual y semántica (default: 'error') */
    severity?: ValidationSeverity;
    /** Posición preferida respecto al campo (default: 'auto') */
    placement?: ValidationPlacement;
    /** Enfoca y desplaza el campo a la vista si es necesario (default: true) */
    autoFocus?: boolean;
    /** Aplica el atributo data-geist-invalid="true" al elemento visual (default: true en error) */
    markInvalid?: boolean;
    /** Muestra botón explícito de cierre en el popover (default: false) */
    dismissible?: boolean;
    /** Auto-cierre opcional tras N milisegundos */
    durationMs?: number;
}

export interface ActiveValidationState {
    anchorEl: HTMLElement;
    sourceEl: HTMLElement;
    message: string;
    title?: string;
    severity: ValidationSeverity;
    placement: ValidationPlacement;
    dismissible: boolean;
    popoverId: string;
}

export interface ValidationContextValue {
    /** Estado actual del popover global (solo lectura) */
    activeValidation: ActiveValidationState | null;
    /** Muestra el popover de validación Geist anclado a un campo */
    showValidation: (options: ShowValidationOptions) => void;
    /** Oculta el popover actual y limpia la marca visual de error */
    hideValidation: () => void;
    /** Atajo semántico para reportar un error en un campo con enfoque y borde de error */
    reportFieldError: (
        target: ValidationTarget,
        message: string,
        options?: Omit<ShowValidationOptions, 'anchor' | 'message'>
    ) => void;
    /** Limpia el error activo (si coincide con el target o incondicionalmente si no se pasa) */
    clearFieldError: (target?: ValidationTarget) => void;
    /** Ejecuta la validación HTML5 de un formulario capturándola con GeistValidationPopover */
    validateForm: (form: HTMLFormElement | null) => boolean;
}

export const ValidationContext = createContext<ValidationContextValue | null>(null);

export const resolveTargetElement = (target: ValidationTarget): HTMLElement | null => {
    if (!target) return null;
    if (target instanceof HTMLElement) return target;
    return target.current ?? null;
};

/**
 * Hook para controlar de forma programática el sistema unificado de validación Geist
 * (errores de servidor, Zod, React Hook Form o validaciones personalizadas).
 */
export const useValidationPopover = (): ValidationContextValue => {
    const ctx = useContext(ValidationContext);
    if (!ctx) {
        throw new Error(
            'useValidationPopover debe utilizarse dentro de <GeistFormValidationProvider>.'
        );
    }
    return ctx;
};
