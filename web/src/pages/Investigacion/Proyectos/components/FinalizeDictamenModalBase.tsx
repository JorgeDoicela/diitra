import React, { useState, useMemo, useCallback } from 'react';
import { X, Loader2, RotateCcw, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { GeistDatePicker } from '../../../../components/Common/GeistDatePicker';
import { toDisplayDate, toISODate } from '../../../../utils/dateFormat';
import { useFormDraft, DraftBanner } from '../../../../core/drafts';

export interface FinalizeDictamenSharedProps {
    projectUuid?: string;
    isOpen: boolean;
    onClose: () => void;
    generalFeedback: string;
    setGeneralFeedback: (val: string) => void;
    submitting: boolean;
    onAprobar: () => Promise<boolean>;
    onDevolver: (fechaLimite?: string) => Promise<boolean>;
}

interface FinalizeDictamenModalBaseProps extends FinalizeDictamenSharedProps {
    draftKeyPrefix: string;
    draftLabel: string;
    modalTitle: string;
    titleIcon: LucideIcon;
    titleIconSize?: number;
    titleIconClassName: string;
    titleClassName?: string;
    containerClassName?: string;
    closeIconSize?: number;
    textareaId: string;
    textareaLabel: string;
    textareaPlaceholder: string;
    textareaHeightClass?: string;
    deadlineLabel: string;
    approveLabel: string;
    approveIcon: LucideIcon;
    approveButtonClassName?: string;
}

export const FinalizeDictamenModalBase: React.FC<FinalizeDictamenModalBaseProps> = ({
    projectUuid,
    isOpen,
    onClose,
    generalFeedback,
    setGeneralFeedback,
    submitting,
    onAprobar,
    onDevolver,
    draftKeyPrefix,
    draftLabel,
    modalTitle,
    titleIcon: TitleIcon,
    titleIconSize = 16,
    titleIconClassName,
    titleClassName = 'text-[11px] font-black text-text-main uppercase tracking-widest font-mono',
    containerClassName = 'w-[520px] max-w-[92%] bg-surface border border-border-thin rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.35)] p-5 space-y-4 animate-scale-up',
    closeIconSize = 12,
    textareaId,
    textareaLabel,
    textareaPlaceholder,
    textareaHeightClass = 'h-28',
    deadlineLabel,
    approveLabel,
    approveIcon: ApproveIcon,
    approveButtonClassName = 'flex items-center justify-center gap-1.5 btn-vercel-primary py-2.5 text-xs font-bold uppercase tracking-wider disabled:opacity-40 cursor-pointer active:scale-95 transition-all'
}) => {
    const getFutureDate = useCallback((days: number) => {
        const d = new Date();
        d.setDate(d.getDate() + days);
        return d.toISOString().split('T')[0];
    }, []);

    const defaultFechaLimite = useMemo(() => getFutureDate(10), [getFutureDate]);
    const [fechaLimite, setFechaLimite] = useState<string>(defaultFechaLimite);
    const [selectedDays, setSelectedDays] = useState<number>(10);

    const draftData = useMemo(
        () => ({ generalFeedback, fechaLimite, selectedDays }),
        [generalFeedback, fechaLimite, selectedDays]
    );

    const draftBaseline = useMemo(
        () => ({ generalFeedback: '', fechaLimite: defaultFechaLimite, selectedDays: 10 }),
        [defaultFechaLimite]
    );

    const handleRestore = useCallback(
        (restored: typeof draftData) => {
            setGeneralFeedback(restored.generalFeedback || '');
            if (restored.fechaLimite) setFechaLimite(restored.fechaLimite);
            if (typeof restored.selectedDays === 'number') setSelectedDays(restored.selectedDays);
        },
        [setGeneralFeedback]
    );

    const handleReset = useCallback(() => {
        setGeneralFeedback('');
        setFechaLimite(defaultFechaLimite);
        setSelectedDays(10);
    }, [setGeneralFeedback, defaultFechaLimite]);

    const formDraft = useFormDraft({
        draftId: projectUuid ? `${draftKeyPrefix}:${projectUuid}` : `${draftKeyPrefix}:active`,
        data: draftData,
        baseline: draftBaseline,
        enabled: isOpen,
        mode: 'prompt',
        actionType: 'edit',
        entityId: projectUuid,
        isDirty: d => d.generalFeedback.trim() !== '',
        getLabel: () => draftLabel,
        onRestore: handleRestore,
        onReset: handleReset
    });

    if (!isOpen) return null;

    const handlePresetClick = (days: number) => {
        setSelectedDays(days);
        setFechaLimite(getFutureDate(days));
    };

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/65 backdrop-blur-sm animate-fade-in font-sans">
            <div className={containerClassName}>
                <div className="flex items-center justify-between border-b border-border-thin/50 pb-3.5">
                    <div className="flex items-center gap-2">
                        <TitleIcon size={titleIconSize} className={titleIconClassName} />
                        <span className={titleClassName}>{modalTitle}</span>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 hover:bg-surface-hover border border-border-thin rounded-lg text-text-dim hover:text-text-main transition-all cursor-pointer"
                        title="Cerrar modal"
                    >
                        <X size={closeIconSize} />
                    </button>
                </div>

                <DraftBanner draft={formDraft} variant="inline" contextText="del dictamen" />

                <div className="space-y-2">
                    <label
                        htmlFor={textareaId}
                        className="text-[9px] font-black text-text-dim uppercase tracking-widest block font-mono ml-0.5"
                    >
                        {textareaLabel}
                    </label>
                    <textarea
                        id={textareaId}
                        value={generalFeedback}
                        onChange={(e) => setGeneralFeedback(e.target.value)}
                        placeholder={textareaPlaceholder}
                        className={`w-full ${textareaHeightClass} bg-bg-deep border border-border-thin rounded-xl p-3 text-xs text-text-main placeholder:text-text-dim/60 outline-none focus:border-brand/45 transition-all resize-none leading-relaxed custom-scrollbar`}
                        disabled={submitting}
                    />
                </div>

                <div className="p-3.5 bg-bg-deep border border-border-thin/80 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black text-text-dim uppercase tracking-widest flex items-center gap-1 font-mono">
                            <Clock size={12} className="text-amber-500" /> {deadlineLabel}
                        </span>
                        <span className="text-[10px] text-text-dim font-medium">Definido por Coordinación</span>
                    </div>

                    <div className="flex items-center gap-2">
                        {[5, 10, 15].map((days) => (
                            <button
                                key={days}
                                type="button"
                                onClick={() => handlePresetClick(days)}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                                    selectedDays === days
                                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-500'
                                        : 'border-border-thin text-text-dim hover:text-text-main hover:bg-surface'
                                }`}
                            >
                                +{days} días
                            </button>
                        ))}
                        <div className="flex-1">
                            <GeistDatePicker
                                value={toDisplayDate(fechaLimite)}
                                onChange={(val) => {
                                    setFechaLimite(toISODate(val));
                                    setSelectedDays(0);
                                }}
                                placeholder="dd/mm/aaaa"
                            />
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-border-thin/50 pt-4">
                    <button
                        type="button"
                        onClick={async () => {
                            const success = await onAprobar();
                            if (success) {
                                formDraft.clear();
                                onClose();
                            }
                        }}
                        disabled={submitting}
                        className={approveButtonClassName}
                    >
                        {submitting ? <Loader2 size={13} className="animate-spin" /> : <ApproveIcon size={13} />}
                        {approveLabel}
                    </button>

                    <button
                        type="button"
                        onClick={async () => {
                            const success = await onDevolver(fechaLimite);
                            if (success) {
                                formDraft.clear();
                                onClose();
                            }
                        }}
                        disabled={submitting}
                        className="flex items-center justify-center gap-1.5 bg-transparent hover:bg-error/10 text-error border border-error/20 hover:border-error/40 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40 cursor-pointer active:scale-95"
                    >
                        {submitting ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                        Devolver con Plazo
                    </button>
                </div>
            </div>
        </div>
    );
};
