import React, { useState, useMemo, useCallback } from 'react';
import { Award, X, Loader2, CheckCircle2, RotateCcw, Clock } from 'lucide-react';
import { GeistDatePicker } from '../../../../components/Common/GeistDatePicker';
import { toDisplayDate, toISODate } from '../../../../utils/dateFormat';
import { useFormDraft, DraftBanner } from '../../../../core/drafts';

interface FinalizeFinalReportModalProps {
    projectUuid?: string;
    isOpen: boolean;
    onClose: () => void;
    generalFeedback: string;
    setGeneralFeedback: (val: string) => void;
    submitting: boolean;
    onAprobar: () => Promise<boolean>;
    onDevolver: (fechaLimite?: string) => Promise<boolean>;
}

export const FinalizeFinalReportModal: React.FC<FinalizeFinalReportModalProps> = ({
    projectUuid,
    isOpen,
    onClose,
    generalFeedback,
    setGeneralFeedback,
    submitting,
    onAprobar,
    onDevolver
}) => {
    // Calculador de fecha límite por defecto (+10 días)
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

    const reportDraft = useFormDraft({
        draftId: projectUuid ? `final-report:finalize:${projectUuid}` : 'final-report:finalize:active',
        data: draftData,
        baseline: draftBaseline,
        enabled: isOpen,
        mode: 'prompt',
        actionType: 'edit',
        entityId: projectUuid,
        isDirty: d => d.generalFeedback.trim() !== '',
        getLabel: () => 'Dictamen de cierre de informe final',
        onRestore: handleRestore,
        onReset: handleReset,
    });

    if (!isOpen) return null;

    const handlePresetClick = (days: number) => {
        setSelectedDays(days);
        setFechaLimite(getFutureDate(days));
    };

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/65 backdrop-blur-sm animate-fade-in font-sans">
            <div className="w-[540px] max-w-[92%] bg-surface border border-border-thin rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.35)] p-6 space-y-4 animate-scale-up">
                <div className="flex items-center justify-between border-b border-border-thin/50 pb-3.5">
                    <div className="flex items-center gap-2">
                        <Award size={18} className="text-emerald-500" />
                        <span className="text-xs font-black text-text-main uppercase tracking-widest font-mono">
                            Dictamen de Cierre Institucional
                        </span>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 hover:bg-surface-hover border border-border-thin rounded-lg text-text-dim hover:text-text-main transition-all cursor-pointer"
                        title="Cerrar modal"
                    >
                        <X size={13} />
                    </button>
                </div>


                <DraftBanner
                    draft={reportDraft}
                    variant="inline"
                    contextText="del dictamen"
                />

                <div className="space-y-2">
                    <label className="text-[9px] font-black text-text-dim uppercase tracking-widest block font-mono">
                        Observaciones y Dictamen Técnico
                    </label>
                    <textarea
                        value={generalFeedback}
                        onChange={(e) => setGeneralFeedback(e.target.value)}
                        placeholder="Ingrese la fundamentación del dictamen de cierre o las observaciones específicas en caso de requerir correcciones..."
                        className="w-full h-24 bg-bg-deep border border-border-thin rounded-xl p-3 text-xs text-text-main placeholder:text-text-dim/60 outline-none focus:border-brand/45 transition-all resize-none leading-relaxed custom-scrollbar"
                        disabled={submitting}
                    />
                </div>

                {/* Selector de Plazo Límite para Devolución */}
                <div className="p-3.5 bg-bg-deep border border-border-thin/80 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                        <label className="text-[9px] font-black text-text-dim uppercase tracking-widest flex items-center gap-1 font-mono">
                            <Clock size={12} className="text-amber-500" /> Plazo de Subsanación de Informe Final
                        </label>
                        <span className="text-[10px] text-text-dim font-medium">Definido por Coordinación</span>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        {[5, 10, 15].map((days) => (
                            <button
                                key={days}
                                type="button"
                                onClick={() => handlePresetClick(days)}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${selectedDays === days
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
                        onClick={async () => {
                            const success = await onAprobar();
                            if (success) {
                                reportDraft.clear();
                                onClose();
                            }
                        }}
                        disabled={submitting}
                        className="flex items-center justify-center gap-1.5 btn-vercel-primary !bg-emerald-600 hover:!bg-emerald-700 !text-white py-2.5 text-xs font-bold uppercase tracking-wider disabled:opacity-40 cursor-pointer active:scale-95 transition-all"
                    >
                        {submitting ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                        Aprobar Cierre
                    </button>

                    <button
                        onClick={async () => {
                            const success = await onDevolver(fechaLimite);
                            if (success) {
                                reportDraft.clear();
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
