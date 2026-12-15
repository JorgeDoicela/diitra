import React from 'react';
import { Check, Loader2, AlertCircle } from 'lucide-react';
import type { DraftSaveStatus } from '../types';

export interface DraftStatusIndicatorProps {
    status: DraftSaveStatus;
    lastSavedAt?: number | null;
    className?: string;
}

export const DraftStatusIndicator: React.FC<DraftStatusIndicatorProps> = ({
    status,
    lastSavedAt,
    className = '',
}) => {
    if (status === 'idle') return null;

    const timeLabel = lastSavedAt
        ? new Date(lastSavedAt).toLocaleTimeString('es-EC', {
              hour: '2-digit',
              minute: '2-digit',
          })
        : null;

    return (
        <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 text-[11px] text-text-dim tabular-nums ${className}`}
        >
            {status === 'saving' && (
                <>
                    <Loader2 size={12} className="animate-spin text-text-dim shrink-0" aria-hidden="true" />
                    <span>Guardando borrador...</span>
                </>
            )}
            {status === 'saved' && (
                <>
                    <Check size={12} className="text-text-main shrink-0" aria-hidden="true" />
                    <span className="text-text-main">
                        Borrador guardado{timeLabel ? ` · ${timeLabel}` : ''}
                    </span>
                </>
            )}
            {status === 'error' && (
                <>
                    <AlertCircle size={12} className="text-error shrink-0" aria-hidden="true" />
                    <span className="text-error">Error al guardar borrador</span>
                </>
            )}
        </span>
    );
};
