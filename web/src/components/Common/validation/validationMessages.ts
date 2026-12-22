/**
 * Motor de resolución de mensajes de validación en español institucional
 * y cálculo geométrico viewport-aware para GeistValidationPopover.
 */

export type ValidationSeverity = 'error' | 'warning' | 'info' | 'success';

export type ValidationPlacement =
    | 'auto'
    | 'top-end'
    | 'top-start'
    | 'top'
    | 'bottom-end'
    | 'bottom-start'
    | 'bottom';

export type ValidatableElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export interface PopoverGeometry {
    top: number;
    left: number;
    arrowLeft: number;
    actualSide: 'bottom' | 'top';
    maxWidth: number;
}

export const isValidatableElement = (el: EventTarget | null): el is ValidatableElement => {
    if (!el || !(el instanceof HTMLElement)) return false;
    return (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
    );
};

/**
 * Resuelve un mensaje claro y consistente en español para cualquier campo HTML5 inválido,
 * priorizando mensajes explícitos (`data-validation-message` o `setCustomValidity`).
 */
export const resolveValidationMessage = (element: ValidatableElement): string => {
    const explicitMessage = element.dataset.validationMessage?.trim();
    if (explicitMessage) {
        return explicitMessage;
    }

    const { validity } = element;

    // Respetar mensajes definidos explícitamente mediante setCustomValidity(...)
    if (validity.customError && element.validationMessage.trim()) {
        return element.validationMessage.trim();
    }

    if (validity.valueMissing) {
        if (element instanceof HTMLSelectElement) {
            return 'Selecciona una opción de la lista';
        }
        if (element instanceof HTMLInputElement) {
            if (element.type === 'checkbox') {
                return 'Marca esta casilla para continuar';
            }
            if (element.type === 'radio') {
                return 'Selecciona una de las opciones';
            }
            if (element.type === 'file') {
                return 'Adjunta el archivo requerido';
            }
        }
        return 'Completa este campo';
    }

    if (validity.typeMismatch && element instanceof HTMLInputElement) {
        if (element.type === 'email') {
            return 'Ingresa un correo electrónico válido';
        }
        if (element.type === 'url') {
            return 'Ingresa una dirección web válida';
        }
    }

    if (validity.patternMismatch) {
        const titleHint = element.title?.trim();
        return titleHint || 'El formato ingresado no es válido';
    }

    if (validity.tooShort) {
        const minLen = element.getAttribute('minlength');
        return minLen
            ? `Debe tener al menos ${minLen} caracteres`
            : 'El texto ingresado es demasiado corto';
    }

    if (validity.tooLong) {
        const maxLen = element.getAttribute('maxlength');
        return maxLen
            ? `No puede exceder los ${maxLen} caracteres`
            : 'El texto ingresado excede el límite permitido';
    }

    if (validity.rangeUnderflow) {
        const minVal = element.getAttribute('min');
        return minVal ? `El valor mínimo permitido es ${minVal}` : 'El valor es menor al permitido';
    }

    if (validity.rangeOverflow) {
        const maxVal = element.getAttribute('max');
        return maxVal ? `El valor máximo permitido es ${maxVal}` : 'El valor supera el máximo permitido';
    }

    if (validity.stepMismatch) {
        return 'Ingresa un valor válido según el incremento permitido';
    }

    if (validity.badInput) {
        return 'Ingresa un valor numérico o formato válido';
    }

    return element.validationMessage?.trim() || 'Verifica el valor ingresado en este campo';
};

/**
 * Resuelve el elemento visual de anclaje para el popover.
 * Permite que inputs proxy ocultos dentro de componentes custom (ej. GeistSelect, GeistDatePicker)
 * anclen el popover al contenedor visual marcado con `data-validation-anchor="true"`.
 */
export const resolveAnchorElement = (element: HTMLElement): HTMLElement => {
    const customAnchor = element.closest<HTMLElement>('[data-validation-anchor="true"]');
    return customAnchor ?? element;
};

/**
 * Calcula la posición exacta del popover respecto a un elemento ancla,
 * aplicando auto-flip vertical, clamping horizontal en viewport y alineación precisa del caret.
 */
export const computePopoverGeometry = (
    anchorRect: DOMRect,
    popoverSize: { width: number; height: number },
    placement: ValidationPlacement = 'auto',
    viewport?: { width: number; height: number },
    maxAllowedWidth = 300
): PopoverGeometry => {
    const resolvedViewport = viewport ?? {
        width: typeof window !== 'undefined' ? window.innerWidth : 1280,
        height: typeof window !== 'undefined' ? window.innerHeight : 800
    };
    const VIEWPORT_MARGIN = 12;
    const GAP = 8;
    const ARROW_SAFE_INSET = 18;

    const effectiveMaxWidth = Math.max(
        180,
        Math.min(maxAllowedWidth, resolvedViewport.width - VIEWPORT_MARGIN * 2)
    );
    const width = Math.min(popoverSize.width || effectiveMaxWidth, effectiveMaxWidth);
    const height = popoverSize.height || 38;

    const spaceBelow = resolvedViewport.height - anchorRect.bottom;
    const spaceAbove = anchorRect.top;

    let actualSide: 'bottom' | 'top';
    if (placement === 'top' || placement === 'top-start' || placement === 'top-end') {
        actualSide =
            spaceAbove >= height + GAP + VIEWPORT_MARGIN || spaceAbove >= spaceBelow
                ? 'top'
                : 'bottom';
    } else {
        // 'auto' y variantes 'bottom*': se muestran justo debajo del campo (como la validación nativa)
        // y hacen flip arriba solo si no hay espacio debajo
        actualSide =
            spaceBelow >= height + GAP + VIEWPORT_MARGIN || spaceBelow >= spaceAbove
                ? 'bottom'
                : 'top';
    }

    const rawTop =
        actualSide === 'bottom'
            ? anchorRect.bottom + GAP
            : anchorRect.top - height - GAP;

    const top = Math.max(
        VIEWPORT_MARGIN,
        Math.min(rawTop, resolvedViewport.height - height - VIEWPORT_MARGIN)
    );

    const alignStart = placement === 'auto' || placement === 'bottom-start' || placement === 'top-start';
    const alignEnd = placement === 'bottom-end' || placement === 'top-end';
    const anchorCenterX = anchorRect.left + anchorRect.width / 2;

    const rawLeft = alignStart
        ? anchorRect.left
        : alignEnd
        ? anchorRect.right - width
        : anchorCenterX - width / 2;

    const left = Math.max(
        VIEWPORT_MARGIN,
        Math.min(rawLeft, resolvedViewport.width - width - VIEWPORT_MARGIN)
    );

    const desiredTargetX = alignStart
        ? Math.min(anchorRect.left + 24, anchorCenterX)
        : alignEnd
        ? Math.max(anchorRect.right - 24, anchorCenterX)
        : anchorCenterX;

    const arrowLeft = Math.max(
        ARROW_SAFE_INSET,
        Math.min(desiredTargetX - left, width - ARROW_SAFE_INSET)
    );

    return {
        top,
        left,
        arrowLeft,
        actualSide,
        maxWidth: effectiveMaxWidth
    };
};
