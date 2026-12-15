import React, { useState } from 'react';
import { FileText, RotateCcw, X, ChevronDown, ChevronUp, Check, Loader2, AlertCircle } from 'lucide-react';
import { formatDraftTimestamp } from '../draftStorage';
import type { DraftActionType, DraftMeta, DraftSaveStatus, UseFormDraftResult } from '../types';

export type DraftBannerVariant = 'page' | 'inline' | 'compact';
export type DraftBannerStatus = 'detected' | 'restored' | 'saved';

export interface DraftBannerProps {
    /**
     * Conexión directa al resultado de useFormDraft.
     * Si se provee, el componente gestiona automáticamente los estados 'detected', 'restored' y opcionalmente 'saved'.
     */
    draft?: UseFormDraftResult;
    /**
     * Lista de borradores externos (ej. desde useExternalDraft.drafts).
     * Si contiene 1 elemento muestra un banner simple; si contiene varios, muestra el más reciente con selector expandible.
     */
    items?: DraftMeta[];
    /** Callback al restaurar un elemento específico cuando se usa `items` */
    onRestoreItem?: (draft: DraftMeta) => void;
    /** Callback al descartar un elemento específico cuando se usa `items` */
    onDiscardItem?: (draftId: string) => void;
    /** Callback al descartar todos los elementos cuando hay múltiples en `items` */
    onDiscardAll?: () => void;
    /**
     * Estado explícito (modo controlado clásico):
     * 'detected' (pendiente de restaurar), 'restored' (ya restaurado) o 'saved' (autoguardado local activo).
     */
    status?: DraftBannerStatus;
    /** Variante visual según el contenedor donde se ubique */
    variant?: DraftBannerVariant;
    /** Etiqueta del borrador (ej. título de la propuesta o nombre del grupo) */
    label?: string;
    /** Contexto textual opcional (ej. 'de esta postulación', 'del grupo') */
    contextText?: string;
    /** Operación del borrador para adaptar copy e indicador ('new' | 'edit') */
    actionType?: DraftActionType;
    /** Timestamp en ms del último autoguardado */
    timestamp?: number;
    /** Título personalizado (sobrescribe el predeterminado) */
    title?: string;
    /** Descripción personalizada (sobrescribe la predeterminada) */
    description?: string;
    /** Texto del botón de restaurar */
    restoreLabel?: string;
    /** Texto del botón de descartar */
    discardLabel?: string;
    /** Acción para restaurar (modo controlado o override de `draft.restore`) */
    onRestore?: () => void;
    /** Acción para descartar (modo controlado o override de `draft.discard`) */
    onDiscard?: () => void;
    /** Acción opcional para ocultar visualmente el aviso 'restored' sin descartar los datos */
    onDismiss?: () => void;
    /** Si true junto a `draft`, muestra una barra sutil cuando el autoguardado está activo ('saving'/'saved'/'error') */
    showSaveStatus?: boolean;
    /** Estado de guardado explícito cuando se usa `status="saved"` */
    saveStatus?: DraftSaveStatus;
    /** Clase CSS adicional */
    className?: string;
}

const PRIMARY_BTN =
    'inline-flex items-center justify-center gap-1.5 rounded-lg bg-text-main text-bg-deep border border-text-main px-3.5 py-2 sm:py-1.5 text-xs font-medium leading-none transition-all duration-150 hover:opacity-90 active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-main/30';

const SECONDARY_BTN =
    'inline-flex items-center justify-center gap-1.5 rounded-lg bg-surface text-text-main border border-border-thin px-3.5 py-2 sm:py-1.5 text-xs font-medium leading-none transition-all duration-150 hover:border-text-main hover:bg-surface-hover active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-main/30';

const COMPACT_PRIMARY_BTN =
    'inline-flex items-center justify-center gap-1.5 rounded-md bg-text-main text-bg-deep border border-text-main px-2.5 py-1.5 text-xs font-medium leading-none transition-all duration-150 hover:opacity-90 active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-main/30';

const COMPACT_SECONDARY_BTN =
    'inline-flex items-center justify-center gap-1.5 rounded-md bg-surface text-text-main border border-border-thin px-2.5 py-1.5 text-xs font-medium leading-none transition-all duration-150 hover:border-text-main hover:bg-surface-hover active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-main/30';

function formatShortTime(timestamp?: number | null): string | null {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleTimeString('es-EC', {
        hour: '2-digit',
        minute: '2-digit',
    });
}

function buildDetectedMessage(
    actionType?: DraftActionType,
    contextText?: string,
    label?: string
): React.ReactNode {
    const base =
        actionType === 'edit'
            ? 'Tienes cambios sin guardar'
            : 'Tienes un borrador sin guardar';
    const ctx = contextText ? ` ${contextText}` : '';

    if (label) {
        return (
            <>
                {base}
                {ctx}: <span className="text-text-main font-medium">&quot;{label}&quot;</span>.
            </>
        );
    }
    return `${base}${ctx}.`;
}

export const DraftBanner: React.FC<DraftBannerProps> = ({
    draft,
    items,
    onRestoreItem,
    onDiscardItem,
    onDiscardAll,
    status,
    variant = 'page',
    label,
    contextText,
    actionType,
    timestamp,
    title,
    description,
    restoreLabel,
    discardLabel,
    onRestore,
    onDiscard,
    onDismiss,
    showSaveStatus = false,
    saveStatus,
    className = '',
}) => {
    const [expandedList, setExpandedList] = useState(false);

    // 1. Modo lista de borradores externos (`items`)
    if (items !== undefined) {
        if (items.length === 0) return null;

        const primary = items[0];
        const extraCount = items.length - 1;
        const primaryFormattedTime = formatDraftTimestamp(primary.timestamp);
        const primaryActionType = actionType ?? primary.actionType;
        const containerClasses =
            variant === 'page'
                ? 'border border-border-thin bg-surface rounded-xl p-4 sm:px-5'
                : 'border border-border-thin bg-surface-hover rounded-lg p-3.5 sm:px-4';

        return (
            <div
                role="status"
                aria-live="polite"
                className={`${containerClasses} animate-fade-in ${className}`}
            >
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5">
                    <div className="flex items-start gap-3 min-w-0">
                        <FileText
                            size={variant === 'page' ? 18 : 16}
                            className="text-text-main shrink-0 mt-0.5"
                            aria-hidden="true"
                        />
                        <div className="space-y-0.5 min-w-0">
                            <h4 className="text-sm font-semibold text-text-main leading-snug">
                                {title ??
                                    (extraCount > 0
                                        ? `Borradores detectados (${items.length})`
                                        : 'Borrador detectado')}
                            </h4>
                            <p className="text-xs text-text-dim leading-relaxed break-words">
                                {description ??
                                    buildDetectedMessage(
                                        primaryActionType,
                                        contextText,
                                        primary.label
                                    )}
                            </p>
                            {primaryFormattedTime && (
                                <p className="text-[11px] text-text-dim/80 tabular-nums pt-0.5">
                                    {primaryFormattedTime}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                        {onRestoreItem && (
                            <button
                                type="button"
                                onClick={() => onRestoreItem(primary)}
                                className={`${PRIMARY_BTN} flex-1 sm:flex-initial`}
                            >
                                {restoreLabel ??
                                    (variant === 'page' ? 'Restaurar borrador' : 'Restaurar')}
                            </button>
                        )}
                        {onDiscardItem && (
                            <button
                                type="button"
                                onClick={() => onDiscardItem(primary.draftId)}
                                className={`${SECONDARY_BTN} flex-1 sm:flex-initial`}
                            >
                                {discardLabel ?? 'Descartar'}
                            </button>
                        )}
                        {extraCount > 0 && (
                            <button
                                type="button"
                                onClick={() => setExpandedList(prev => !prev)}
                                aria-expanded={expandedList}
                                className={SECONDARY_BTN}
                            >
                                <span>
                                    {expandedList
                                        ? 'Ocultar lista'
                                        : `+${extraCount} más`}
                                </span>
                                {expandedList ? (
                                    <ChevronUp size={13} aria-hidden="true" />
                                ) : (
                                    <ChevronDown size={13} aria-hidden="true" />
                                )}
                            </button>
                        )}
                    </div>
                </div>

                {extraCount > 0 && expandedList && (
                    <div className="mt-3.5 pt-3 border-t border-border-thin space-y-2">
                        {items.slice(1).map(item => (
                            <div
                                key={item.draftId}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-b border-border-thin last:border-b-0"
                            >
                                <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-medium text-text-main break-words">
                                            {item.label}
                                        </span>
                                        {item.actionType && (
                                            <span className="inline-flex items-center rounded border border-border-thin px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-text-dim">
                                                {item.actionType === 'edit' ? 'Edición' : 'Nuevo'}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-text-dim/80 tabular-nums">
                                        {formatDraftTimestamp(item.timestamp)}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {onRestoreItem && (
                                        <button
                                            type="button"
                                            onClick={() => onRestoreItem(item)}
                                            className={COMPACT_PRIMARY_BTN}
                                        >
                                            Restaurar
                                        </button>
                                    )}
                                    {onDiscardItem && (
                                        <button
                                            type="button"
                                            onClick={() => onDiscardItem(item.draftId)}
                                            className={COMPACT_SECONDARY_BTN}
                                        >
                                            Descartar
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                        {onDiscardAll && (
                            <div className="pt-1 flex justify-end">
                                <button
                                    type="button"
                                    onClick={onDiscardAll}
                                    className="text-xs font-medium text-text-dim hover:text-text-main underline underline-offset-4 cursor-pointer transition-colors"
                                >
                                    Descartar todos los borradores ({items.length})
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    }

    // 2. Resolver estado efectivo si se pasa `draft` (desde useFormDraft)
    let resolvedStatus: DraftBannerStatus | null = status ?? null;
    let resolvedLabel = label;
    let resolvedTimestamp = timestamp;
    let resolvedActionType = actionType;
    let resolvedOnRestore = onRestore;
    let resolvedOnDiscard = onDiscard;
    let resolvedOnDismiss = onDismiss;
    let resolvedSaveStatus = saveStatus;

    if (draft) {
        if (draft.hasPendingDraft) {
            resolvedStatus = 'detected';
            resolvedLabel = resolvedLabel ?? draft.draftMeta?.label;
            resolvedTimestamp = resolvedTimestamp ?? draft.draftMeta?.timestamp;
            resolvedActionType = resolvedActionType ?? draft.draftMeta?.actionType;
            resolvedOnRestore = resolvedOnRestore ?? draft.restore;
            resolvedOnDiscard = resolvedOnDiscard ?? draft.discard;
        } else if (draft.isRestored && !draft.noticeDismissed) {
            resolvedStatus = 'restored';
            resolvedLabel = resolvedLabel ?? draft.draftMeta?.label;
            resolvedTimestamp = resolvedTimestamp ?? draft.draftMeta?.timestamp;
            resolvedActionType = resolvedActionType ?? draft.draftMeta?.actionType;
            resolvedOnDiscard = resolvedOnDiscard ?? draft.discard;
            resolvedOnDismiss = resolvedOnDismiss ?? draft.dismissNotice;
        } else if (showSaveStatus && draft.saveStatus !== 'idle') {
            resolvedStatus = 'saved';
            resolvedSaveStatus = draft.saveStatus;
            resolvedTimestamp = resolvedTimestamp ?? draft.lastSavedAt ?? undefined;
            resolvedOnDiscard = resolvedOnDiscard ?? draft.discard;
        } else {
            return null;
        }
    }

    if (!resolvedStatus) return null;

    // 3. Render estado 'saved' (indicador sutil de autoguardado real)
    if (resolvedStatus === 'saved') {
        const effectiveSaveStatus = resolvedSaveStatus ?? 'saved';
        const shortTime = formatShortTime(resolvedTimestamp);
        const padClass = variant === 'compact' ? 'px-3 py-2' : 'px-4 py-2.5';

        return (
            <div
                role="status"
                aria-live="polite"
                className={`border border-border-thin bg-surface-hover rounded-lg ${padClass} flex items-center justify-between gap-3 animate-fade-in ${className}`}
            >
                <div className="flex items-center gap-2 min-w-0">
                    {effectiveSaveStatus === 'saving' && (
                        <Loader2 size={14} className="text-text-dim animate-spin shrink-0" aria-hidden="true" />
                    )}
                    {effectiveSaveStatus === 'saved' && (
                        <Check size={14} className="text-text-main shrink-0" aria-hidden="true" />
                    )}
                    {effectiveSaveStatus === 'error' && (
                        <AlertCircle size={14} className="text-error shrink-0" aria-hidden="true" />
                    )}
                    <p className="text-xs text-text-dim leading-snug">
                        {effectiveSaveStatus === 'saving' && 'Guardando borrador local...'}
                        {effectiveSaveStatus === 'saved' && (
                            <>
                                <span className="text-text-main font-medium">Borrador guardado localmente</span>
                                {shortTime ? (
                                    <span className="text-[11px] text-text-dim/80 tabular-nums"> · {shortTime}</span>
                                ) : null}
                            </>
                        )}
                        {effectiveSaveStatus === 'error' &&
                            'No se pudo guardar el borrador local (almacenamiento lleno).'}
                    </p>
                </div>
                {resolvedOnDiscard && effectiveSaveStatus === 'saved' && (
                    <button
                        type="button"
                        onClick={resolvedOnDiscard}
                        className="text-xs font-medium text-text-dim hover:text-text-main underline underline-offset-4 cursor-pointer shrink-0 transition-colors"
                    >
                        {discardLabel ?? 'Descartar'}
                    </button>
                )}
            </div>
        );
    }

    // 4. Render estado 'restored'
    if (resolvedStatus === 'restored') {
        const isCompact = variant === 'compact';
        const shortTime = formatShortTime(resolvedTimestamp);
        const containerClasses = isCompact
            ? 'border border-border-thin bg-surface-hover rounded-lg px-3 py-2'
            : variant === 'page'
              ? 'border border-border-thin bg-surface rounded-xl px-4 py-3 sm:px-5'
              : 'border border-border-thin bg-surface-hover rounded-lg px-4 py-3';

        return (
            <div
                role="status"
                aria-live="polite"
                className={`${containerClasses} flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 animate-fade-in ${className}`}
            >
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <RotateCcw size={15} className="text-text-main shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                    <div className="min-w-0">
                        <p className="text-xs text-text-dim leading-snug">
                            <span className="text-text-main font-semibold">
                                {title ?? 'Borrador restaurado'}:
                            </span>{' '}
                            {description ?? 'Se han recuperado tus datos guardados localmente.'}
                            {shortTime && (
                                <span className="text-[11px] text-text-dim/80 tabular-nums"> · {shortTime}</span>
                            )}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                    {resolvedOnDiscard && (
                        <button
                            type="button"
                            onClick={resolvedOnDiscard}
                            className="text-xs font-medium text-text-main hover:opacity-75 underline underline-offset-4 cursor-pointer transition-opacity py-1 sm:py-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-main/30 rounded"
                        >
                            {discardLabel ?? 'Descartar borrador'}
                        </button>
                    )}
                    {resolvedOnDismiss && (
                        <button
                            type="button"
                            onClick={resolvedOnDismiss}
                            aria-label="Ocultar aviso de borrador restaurado"
                            title="Ocultar aviso"
                            className="inline-flex items-center justify-center rounded-md p-1 text-text-dim hover:text-text-main hover:bg-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-main/30"
                        >
                            <X size={14} aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>
        );
    }

    // 5. Render estado 'detected'
    const formattedTime = formatDraftTimestamp(resolvedTimestamp);
    const isInline = variant === 'inline';
    const isCompact = variant === 'compact';

    const containerClasses = isCompact
        ? 'border border-border-thin bg-surface-hover rounded-lg px-3.5 py-2.5'
        : isInline
          ? 'border border-border-thin bg-surface-hover rounded-lg p-4'
          : 'border border-border-thin bg-surface rounded-xl p-4 sm:px-5';

    return (
        <div
            role="status"
            aria-live="polite"
            className={`${containerClasses} flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5 animate-fade-in ${className}`}
        >
            <div className="flex items-start gap-3 min-w-0">
                <FileText
                    size={isCompact ? 16 : isInline ? 18 : 20}
                    className="text-text-main shrink-0 mt-0.5"
                    aria-hidden="true"
                />
                <div className="space-y-0.5 min-w-0">
                    <h4
                        className={
                            isInline || isCompact
                                ? 'text-xs font-semibold text-text-main'
                                : 'text-sm font-semibold text-text-main'
                        }
                    >
                        {title ?? 'Borrador detectado'}
                    </h4>
                    <p className="text-xs text-text-dim leading-relaxed break-words">
                        {description ??
                            buildDetectedMessage(resolvedActionType, contextText, resolvedLabel)}
                    </p>
                    {formattedTime && !isCompact && (
                        <p className="text-[11px] text-text-dim/80 tabular-nums pt-0.5">
                            {formattedTime}
                        </p>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                {resolvedOnRestore && (
                    <button
                        type="button"
                        onClick={resolvedOnRestore}
                        className={`${isCompact ? COMPACT_PRIMARY_BTN : PRIMARY_BTN} flex-1 sm:flex-initial`}
                    >
                        {restoreLabel ?? (isInline || isCompact ? 'Restaurar' : 'Restaurar borrador')}
                    </button>
                )}
                {resolvedOnDiscard && (
                    <button
                        type="button"
                        onClick={resolvedOnDiscard}
                        className={`${isCompact ? COMPACT_SECONDARY_BTN : SECONDARY_BTN} flex-1 sm:flex-initial`}
                    >
                        {discardLabel ?? 'Descartar'}
                    </button>
                )}
            </div>
        </div>
    );
};
