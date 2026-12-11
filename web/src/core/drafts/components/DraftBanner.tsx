import React from 'react';
import { FileText } from 'lucide-react';

export interface DraftBannerProps {
    /** Estado del aviso: 'detected' (pendiente de restaurar) o 'restored' (ya restaurado) */
    status: 'detected' | 'restored';
    /** Variante visual: 'page' (ancho completo en páginas) o 'inline' (compacto dentro de modales/drawers) */
    variant?: 'page' | 'inline';
    /** Etiqueta del borrador detectado (ej. título de la propuesta o nombre del grupo) */
    label?: string;
    /** Contexto textual opcional (ej. 'de una postulación', 'del grupo') */
    contextText?: string;
    /** Timestamp en ms del último autoguardado */
    timestamp?: number;
    /** Acción para restaurar (requerida cuando status === 'detected') */
    onRestore?: () => void;
    /** Acción para descartar el borrador */
    onDiscard: () => void;
    /** Clase CSS adicional */
    className?: string;
}

function formatDraftTimestamp(timestamp?: number): string | null {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return null;
    const datePart = date.toLocaleDateString('es-EC');
    const timePart = date.toLocaleTimeString('es-EC', {
        hour: '2-digit',
        minute: '2-digit',
    });
    return `Guardado automáticamente el ${datePart} a las ${timePart}`;
}

export const DraftBanner: React.FC<DraftBannerProps> = ({
    status,
    variant = 'page',
    label,
    contextText,
    timestamp,
    onRestore,
    onDiscard,
    className = '',
}) => {
    const formattedTime = formatDraftTimestamp(timestamp);

    if (status === 'restored') {
        return (
            <div
                role="status"
                className={`border border-border-thin bg-surface-hover rounded-lg px-4 py-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 animate-fade-in ${className}`}
            >
                <div className="flex items-center gap-3 min-w-0">
                    <FileText size={16} className="text-text-main shrink-0" />
                    <p className="text-xs text-text-dim leading-snug">
                        <span className="text-text-main font-semibold">Borrador restaurado:</span>{' '}
                        Se han recuperado tus datos no guardados localmente.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onDiscard}
                    className="text-xs font-medium text-brand hover:underline cursor-pointer shrink-0"
                >
                    Descartar borrador
                </button>
            </div>
        );
    }

    const isInline = variant === 'inline';

    return (
        <div
            role="status"
            className={`border border-border-thin ${
                isInline ? 'bg-surface-hover rounded-lg p-4' : 'bg-surface rounded-xl p-4 sm:px-5 shadow-xs'
            } flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 animate-fade-in ${className}`}
        >
            <div className="flex items-start gap-3 min-w-0">
                <FileText
                    size={isInline ? 18 : 20}
                    className="text-text-main shrink-0 mt-0.5"
                />
                <div className="space-y-0.5">
                    <h4
                        className={
                            isInline
                                ? 'text-xs font-bold text-text-main uppercase tracking-wider'
                                : 'text-sm font-semibold text-text-main'
                        }
                    >
                        Borrador detectado
                    </h4>
                    <p className="text-xs text-text-dim leading-relaxed">
                        Tienes un borrador sin guardar
                        {contextText ? ` ${contextText}` : ''}
                        {label ? (
                            <>
                                : <span className="text-text-main font-medium">"{label}"</span>.
                            </>
                        ) : (
                            '.'
                        )}
                    </p>
                    {formattedTime && (
                        <p className="text-[11px] font-mono text-text-dim/80 pt-0.5">
                            {formattedTime}
                        </p>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                {onRestore && (
                    <button
                        type="button"
                        onClick={onRestore}
                        className="btn-vercel-primary !py-1.5 !px-3.5 !text-xs !normal-case !tracking-normal font-medium flex-1 sm:flex-initial"
                    >
                        {isInline ? 'Restaurar' : 'Restaurar borrador'}
                    </button>
                )}
                <button
                    type="button"
                    onClick={onDiscard}
                    className="btn-vercel-secondary !py-1.5 !px-3.5 !text-xs !normal-case !tracking-normal font-medium flex-1 sm:flex-initial"
                >
                    Descartar
                </button>
            </div>
        </div>
    );
};
