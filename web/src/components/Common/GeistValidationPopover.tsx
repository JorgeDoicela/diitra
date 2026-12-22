import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import {
    computePopoverGeometry,
    type PopoverGeometry,
    type ValidationPlacement,
    type ValidationSeverity
} from './validation/validationMessages';

export interface GeistValidationPopoverProps {
    /** Elemento DOM al que se ancla el popover (alternativa a anchorRef) */
    anchorEl?: HTMLElement | null;
    /** Referencia React al elemento ancla (alternativa a anchorEl) */
    anchorRef?: React.RefObject<HTMLElement | null>;
    /** Controla si el popover es visible */
    open: boolean;
    /** Mensaje principal de validación */
    message?: string | null;
    /** Título breve opcional para validaciones con mayor detalle */
    title?: string;
    /** Severidad visual y semántica */
    severity?: ValidationSeverity;
    /** Posición preferida respecto al campo anclado */
    placement?: ValidationPlacement;
    /** Ancho máximo del popover en píxeles */
    maxWidth?: number;
    /** Muestra botón discreto de cierre */
    dismissible?: boolean;
    /** Cierra automáticamente al presionar Escape */
    closeOnEscape?: boolean;
    /** Cierra automáticamente al hacer clic fuera del ancla y del popover */
    closeOnOutsideClick?: boolean;
    /** Callback al cerrarse el popover */
    onDismiss?: () => void;
    /** ID para vincular con aria-describedby en el campo asociado */
    id?: string;
    /** Clases CSS adicionales para el contenedor */
    className?: string;
}

const SEVERITY_STYLES: Record<
    ValidationSeverity,
    { surface: string; caret: string; closeBtn: string; subtext: string; icon: React.ReactNode }
> = {
    error: {
        surface: 'bg-error text-white',
        caret: 'bg-error',
        closeBtn: 'text-white/80 hover:text-white hover:bg-white/15',
        subtext: 'text-white/90',
        icon: <AlertCircle size={15} strokeWidth={2.2} className="text-white shrink-0" aria-hidden="true" />
    },
    warning: {
        surface: 'bg-warning text-zinc-950',
        caret: 'bg-warning',
        closeBtn: 'text-zinc-950/75 hover:text-zinc-950 hover:bg-black/10',
        subtext: 'text-zinc-950/85',
        icon: <AlertTriangle size={15} strokeWidth={2.2} className="text-zinc-950 shrink-0" aria-hidden="true" />
    },
    info: {
        surface: 'bg-info text-white',
        caret: 'bg-info',
        closeBtn: 'text-white/80 hover:text-white hover:bg-white/15',
        subtext: 'text-white/90',
        icon: <Info size={15} strokeWidth={2.2} className="text-white shrink-0" aria-hidden="true" />
    },
    success: {
        surface: 'bg-success text-zinc-950',
        caret: 'bg-success',
        closeBtn: 'text-zinc-950/75 hover:text-zinc-950 hover:bg-black/10',
        subtext: 'text-zinc-950/85',
        icon: <CheckCircle2 size={15} strokeWidth={2.2} className="text-zinc-950 shrink-0" aria-hidden="true" />
    }
};

export const GeistValidationPopover: React.FC<GeistValidationPopoverProps> = ({
    anchorEl,
    anchorRef,
    open,
    message,
    title,
    severity = 'error',
    placement = 'auto',
    maxWidth = 320,
    dismissible = false,
    closeOnEscape = true,
    closeOnOutsideClick = true,
    onDismiss,
    id,
    className = ''
}) => {
    const popoverRef = useRef<HTMLDivElement>(null);
    const rafIdRef = useRef<number | null>(null);
    const [geometry, setGeometry] = useState<PopoverGeometry | null>(null);

    const trimmedMessage = message?.trim() ?? '';
    const isVisible = open && Boolean(trimmedMessage);

    const getAnchorElement = useCallback((): HTMLElement | null => {
        return anchorEl ?? anchorRef?.current ?? null;
    }, [anchorEl, anchorRef]);

    const updatePosition = useCallback(() => {
        const anchor = getAnchorElement();
        if (!anchor || !anchor.isConnected) {
            onDismiss?.();
            return;
        }

        const anchorRect = anchor.getBoundingClientRect();
        // Si el elemento ancla está completamente oculto (display: none)
        if (anchorRect.width === 0 && anchorRect.height === 0) {
            onDismiss?.();
            return;
        }

        // Si el ancla salió completamente fuera del viewport vertical
        if (anchorRect.bottom < -4 || anchorRect.top > window.innerHeight + 4) {
            setGeometry(null);
            return;
        }

        const popEl = popoverRef.current;
        const measuredSize = {
            width: popEl ? popEl.offsetWidth : Math.min(maxWidth, 260),
            height: popEl ? popEl.offsetHeight : 42
        };

        const next = computePopoverGeometry(
            anchorRect,
            measuredSize,
            placement,
            { width: window.innerWidth, height: window.innerHeight },
            maxWidth
        );

        setGeometry(prev => {
            if (
                prev &&
                Math.abs(prev.top - next.top) < 0.5 &&
                Math.abs(prev.left - next.left) < 0.5 &&
                Math.abs(prev.arrowLeft - next.arrowLeft) < 0.5 &&
                prev.actualSide === next.actualSide &&
                prev.maxWidth === next.maxWidth
            ) {
                return prev;
            }
            return next;
        });
    }, [getAnchorElement, maxWidth, onDismiss, placement]);

    const schedulePositionUpdate = useCallback(() => {
        if (rafIdRef.current !== null) {
            cancelAnimationFrame(rafIdRef.current);
        }
        rafIdRef.current = requestAnimationFrame(() => {
            rafIdRef.current = null;
            updatePosition();
        });
    }, [updatePosition]);

    // Posicionamiento inicial y seguimiento ante scroll (incluyendo modales/drawers), resize y cambios de tamaño
    useLayoutEffect(() => {
        if (!isVisible) return;

        schedulePositionUpdate();

        window.addEventListener('scroll', schedulePositionUpdate, true);
        window.addEventListener('resize', schedulePositionUpdate);

        let resizeObserver: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(schedulePositionUpdate);
            if (popoverRef.current) {
                resizeObserver.observe(popoverRef.current);
            }
            const currentAnchor = getAnchorElement();
            if (currentAnchor) {
                resizeObserver.observe(currentAnchor);
            }
        }

        return () => {
            window.removeEventListener('scroll', schedulePositionUpdate, true);
            window.removeEventListener('resize', schedulePositionUpdate);
            if (resizeObserver) {
                resizeObserver.disconnect();
            }
            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
        };
    }, [isVisible, trimmedMessage, title, placement, maxWidth, getAnchorElement, schedulePositionUpdate]);

    // Cierre por Escape y clic fuera
    useEffect(() => {
        if (!isVisible || !onDismiss) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (closeOnEscape && event.key === 'Escape') {
                onDismiss();
            }
        };

        const handleMouseDown = (event: MouseEvent) => {
            if (!closeOnOutsideClick) return;
            const target = event.target as Node | null;
            if (!target) return;
            if (popoverRef.current?.contains(target)) return;
            const currentAnchor = getAnchorElement();
            if (currentAnchor?.contains(target)) return;
            onDismiss();
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('mousedown', handleMouseDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('mousedown', handleMouseDown);
        };
    }, [isVisible, closeOnEscape, closeOnOutsideClick, onDismiss, getAnchorElement]);

    if (!isVisible || typeof document === 'undefined') {
        return null;
    }

    const activeGeometry = geometry;
    const side = activeGeometry?.actualSide ?? 'bottom';
    const tone = SEVERITY_STYLES[severity];
    const ariaRole = severity === 'info' || severity === 'success' ? 'status' : 'alert';
    const ariaLive = severity === 'info' || severity === 'success' ? 'polite' : 'assertive';

    return createPortal(
        <div
            ref={popoverRef}
            id={id}
            role={ariaRole}
            aria-live={ariaLive}
            data-validation-popover="true"
            data-severity={severity}
            data-side={side}
            style={{
                position: 'fixed',
                top: activeGeometry ? `${activeGeometry.top}px` : '-9999px',
                left: activeGeometry ? `${activeGeometry.left}px` : '-9999px',
                maxWidth: `${activeGeometry?.maxWidth ?? maxWidth}px`,
                visibility: activeGeometry ? 'visible' : 'hidden',
                zIndex: 100000
            }}
            className={`pointer-events-auto rounded-xl ${tone.surface} shadow-[0_10px_28px_rgba(0,0,0,0.22)] px-3.5 py-2 geist-validation-popover-enter ${className}`}
        >
            {/* Caret sólido conectado hacia el borde del campo */}
            <span
                aria-hidden="true"
                style={{
                    left: `${(activeGeometry?.arrowLeft ?? 24) - 5}px`
                }}
                className={`absolute w-2.5 h-2.5 rotate-45 ${tone.caret} pointer-events-none ${
                    side === 'bottom' ? '-top-1' : '-bottom-1'
                }`}
            />

            <div className="relative flex items-center gap-2">
                <span className="flex items-center justify-center shrink-0">
                    {tone.icon}
                </span>

                <div className="min-w-0 flex-1">
                    {title && (
                        <p className="text-[11px] font-bold uppercase tracking-wider leading-tight mb-0.5">
                            {title}
                        </p>
                    )}
                    <p
                        className={
                            title
                                ? `text-xs font-medium ${tone.subtext} leading-snug break-words`
                                : 'text-xs font-semibold tracking-tight leading-snug break-words'
                        }
                    >
                        {trimmedMessage}
                    </p>
                </div>

                {dismissible && onDismiss && (
                    <button
                        type="button"
                        onClick={onDismiss}
                        className={`p-0.5 -mr-1 rounded-md transition-colors cursor-pointer shrink-0 ${tone.closeBtn}`}
                        aria-label="Cerrar aviso de validación"
                    >
                        <X size={13} />
                    </button>
                )}
            </div>
        </div>,
        document.body
    );
};
