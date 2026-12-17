import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface ConvocatoriaBasesData {
    id_convocatoria: number;
    uuid: string;
    titulo: string;
    fecha_apertura: string;
    fecha_cierre: string;
    estado: string;
    codigo_convocatoria: string;
}

interface ConvocatoriaBasesPopoverProps {
    convocatoria: ConvocatoriaBasesData | null;
    anchorEl: HTMLElement | null;
    isClosed: boolean;
    formatDate: (dateStr: string) => string;
    onClose: () => void;
}

type Placement = 'right' | 'left' | 'top' | 'bottom' | 'center';

interface PopoverPosition {
    top: number;
    left: number;
    placement: Placement;
    arrowOffset: number;
}

export const ConvocatoriaBasesPopover: React.FC<ConvocatoriaBasesPopoverProps> = ({
    convocatoria,
    anchorEl,
    isClosed,
    formatDate,
    onClose,
}) => {
    const popoverRef = useRef<HTMLDivElement | null>(null);
    const [pos, setPos] = useState<PopoverPosition | null>(null);

    const computePosition = () => {
        if (!convocatoria) return;
        const margin = 16;
        const gap = 16;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const popEl = popoverRef.current;
        const popWidth = Math.min(480, vw - margin * 2);
        const popHeight = popEl ? popEl.offsetHeight : 360;

        if (!anchorEl || !document.body.contains(anchorEl)) {
            setPos({
                top: Math.max(margin, (vh - popHeight) / 2),
                left: Math.max(margin, (vw - popWidth) / 2),
                placement: 'center',
                arrowOffset: 0,
            });
            return;
        }

        const anchorRect = anchorEl.getBoundingClientRect();
        const cardEl = anchorEl.closest('.bento-card');
        const cardRect = cardEl ? cardEl.getBoundingClientRect() : anchorRect;

        const rightEdge = Math.max(anchorRect.right, cardRect.right);
        const leftEdge = Math.min(anchorRect.left, cardRect.left);
        const spaceRight = vw - rightEdge - margin;
        const spaceLeft = leftEdge - margin;
        const spaceAbove = anchorRect.top - margin;
        const spaceBelow = vh - anchorRect.bottom - margin;

        const anchorCenterY = anchorRect.top + anchorRect.height / 2;
        const anchorCenterX = anchorRect.left + anchorRect.width / 2;

        // 1. Preferir abrir hacia la derecha sin tapar la tarjeta
        if (spaceRight >= popWidth + gap) {
            const left = rightEdge + gap;
            const rawTop = cardRect.top + (cardRect.height - popHeight) / 2;
            const top = Math.max(margin, Math.min(rawTop, vh - popHeight - margin));
            const arrowOffset = Math.max(28, Math.min(anchorCenterY - top, popHeight - 28));
            setPos({ top, left, placement: 'right', arrowOffset });
            return;
        }

        // 2. Si no cabe a la derecha (ej. última columna), abrir hacia la izquierda
        if (spaceLeft >= popWidth + gap) {
            const left = leftEdge - popWidth - gap;
            const rawTop = cardRect.top + (cardRect.height - popHeight) / 2;
            const top = Math.max(margin, Math.min(rawTop, vh - popHeight - margin));
            const arrowOffset = Math.max(28, Math.min(anchorCenterY - top, popHeight - 28));
            setPos({ top, left, placement: 'left', arrowOffset });
            return;
        }

        // 3. Fallback vertical (móvil / pantallas estrechas)
        const placement: 'top' | 'bottom' =
            spaceBelow >= popHeight + gap || spaceBelow >= spaceAbove ? 'bottom' : 'top';
        const rawTop = placement === 'bottom'
            ? anchorRect.bottom + gap
            : anchorRect.top - popHeight - gap;
        const top = Math.max(margin, Math.min(rawTop, vh - popHeight - margin));
        const left = Math.max(margin, Math.min(anchorCenterX - popWidth / 2, vw - popWidth - margin));
        const arrowOffset = Math.max(28, Math.min(anchorCenterX - left, popWidth - 28));
        setPos({ top, left, placement, arrowOffset });
    };

    useLayoutEffect(() => {
        if (!convocatoria) {
            setPos(null);
            return;
        }
        computePosition();
        const raf = requestAnimationFrame(computePosition);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [convocatoria, anchorEl]);

    useEffect(() => {
        if (!convocatoria) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };

        const handleMouseDown = (e: MouseEvent) => {
            const target = e.target as Node | null;
            if (!target) return;
            if (popoverRef.current?.contains(target)) return;
            if (anchorEl?.contains(target)) return;
            onClose();
        };

        const handleViewportChange = () => computePosition();

        window.addEventListener('keydown', handleKeyDown);
        document.addEventListener('mousedown', handleMouseDown);
        window.addEventListener('resize', handleViewportChange);
        window.addEventListener('scroll', handleViewportChange, true);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('mousedown', handleMouseDown);
            window.removeEventListener('resize', handleViewportChange);
            window.removeEventListener('scroll', handleViewportChange, true);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [convocatoria, anchorEl, onClose]);

    if (!convocatoria) return null;

    const animClass = pos ? `mac-popover-in-${pos.placement}` : 'opacity-0';

    const getTransformOrigin = () => {
        if (!pos) return 'center center';
        switch (pos.placement) {
            case 'right':
                return `left ${pos.arrowOffset}px`;
            case 'left':
                return `right ${pos.arrowOffset}px`;
            case 'top':
                return `${pos.arrowOffset}px bottom`;
            case 'bottom':
                return `${pos.arrowOffset}px top`;
            default:
                return 'center center';
        }
    };

    return createPortal(
        <>
            <style>{`
                @keyframes macPopoverInRight {
                    0% { opacity: 0; transform: translateX(-10px) scale(0.96); }
                    100% { opacity: 1; transform: translateX(0) scale(1); }
                }
                @keyframes macPopoverInLeft {
                    0% { opacity: 0; transform: translateX(10px) scale(0.96); }
                    100% { opacity: 1; transform: translateX(0) scale(1); }
                }
                @keyframes macPopoverInTop {
                    0% { opacity: 0; transform: translateY(8px) scale(0.96); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes macPopoverInBottom {
                    0% { opacity: 0; transform: translateY(-8px) scale(0.96); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes macPopoverInCenter {
                    0% { opacity: 0; transform: scale(0.96); }
                    100% { opacity: 1; transform: scale(1); }
                }
                .mac-popover-in-right {
                    animation: macPopoverInRight 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                .mac-popover-in-left {
                    animation: macPopoverInLeft 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                .mac-popover-in-top {
                    animation: macPopoverInTop 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                .mac-popover-in-bottom {
                    animation: macPopoverInBottom 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                .mac-popover-in-center {
                    animation: macPopoverInCenter 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
            `}</style>
            <div
                ref={popoverRef}
                role="dialog"
                aria-label={`Bases de la convocatoria ${convocatoria.titulo}`}
                style={{
                    position: 'fixed',
                    top: pos ? `${pos.top}px` : '-9999px',
                    left: pos ? `${pos.left}px` : '-9999px',
                    width: 'min(480px, calc(100vw - 32px))',
                    transformOrigin: getTransformOrigin(),
                }}
                className={`z-[9999] bg-surface border border-border-thin rounded-2xl shadow-[0_24px_60px_-12px_rgba(0,0,0,0.20),0_6px_20px_-4px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.78)] text-text-main ${animClass}`}
            >
                {/* Puntero direccional estilo macOS */}
                {pos && pos.placement === 'right' && (
                    <span
                        aria-hidden="true"
                        style={{ top: `${pos.arrowOffset - 7}px` }}
                        className="absolute -left-[7px] w-3.5 h-3.5 rotate-45 bg-surface border-l border-b border-border-thin"
                    />
                )}
                {pos && pos.placement === 'left' && (
                    <span
                        aria-hidden="true"
                        style={{ top: `${pos.arrowOffset - 7}px` }}
                        className="absolute -right-[7px] w-3.5 h-3.5 rotate-45 bg-surface border-r border-t border-border-thin"
                    />
                )}
                {pos && pos.placement === 'top' && (
                    <span
                        aria-hidden="true"
                        style={{ left: `${pos.arrowOffset - 7}px` }}
                        className="absolute -bottom-[7px] w-3.5 h-3.5 rotate-45 bg-surface border-r border-b border-border-thin"
                    />
                )}
                {pos && pos.placement === 'bottom' && (
                    <span
                        aria-hidden="true"
                        style={{ left: `${pos.arrowOffset - 7}px` }}
                        className="absolute -top-[7px] w-3.5 h-3.5 rotate-45 bg-surface border-l border-t border-border-thin"
                    />
                )}

                {/* Cabecera aireada */}
                <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-border-thin/70">
                    <div className="space-y-1 min-w-0">
                        <h3 className="text-sm font-semibold text-text-main tracking-tight">
                            Bases de la Convocatoria
                        </h3>
                        <p className="text-xs font-mono text-text-dim">
                            Apertura: {formatDate(convocatoria.fecha_apertura)}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar bases"
                        className="p-1.5 -mr-1 -mt-0.5 rounded-lg text-text-dim hover:text-text-main hover:bg-surface-hover transition-colors cursor-pointer shrink-0"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Cuerpo con respiración generosa (1 sola capa, cero cuadros internos) */}
                <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    <div className="space-y-2">
                        <div className="text-[10.5px] font-mono font-semibold text-text-dim uppercase tracking-widest">
                            Marco Normativo (CES · CACES · SENESCYT)
                        </div>
                        <p className="text-[13px] text-text-dim leading-relaxed">
                            Bajo la LOES, el Reglamento del CES y el modelo CACES, promueve proyectos I+D+i con evaluación por pares y custodia de propiedad intelectual conforme al Código INGENIOS.
                        </p>
                    </div>

                    <div className="pt-4 border-t border-border-thin/60 space-y-3">
                        <div className="text-[10.5px] font-mono font-semibold text-text-dim uppercase tracking-widest">
                            Requisitos Clave
                        </div>
                        <ul className="space-y-3 text-[13px] text-text-dim leading-relaxed">
                            <li className="flex items-start gap-2.5">
                                <span className="w-1 h-1 bg-text-dim rounded-full mt-2 shrink-0" />
                                <span>
                                    Alineación estratégica: responder a las líneas institucionales del ISTPET con aplicabilidad técnica y pertinencia territorial.
                                </span>
                            </li>
                            <li className="flex items-start gap-2.5">
                                <span className="w-1 h-1 bg-text-dim rounded-full mt-2 shrink-0" />
                                <span>
                                    Protocolo colaborativo: formular integralmente el protocolo y plan de trabajo en DIITRA.
                                </span>
                            </li>
                        </ul>
                    </div>

                    {isClosed && (
                        <div className="pt-3.5 border-t border-border-thin/60 text-xs font-mono text-text-dim">
                            Plazo concluido el {formatDate(convocatoria.fecha_cierre)}. Solo consulta histórica.
                        </div>
                    )}
                </div>
            </div>
        </>,
        document.body
    );
};
