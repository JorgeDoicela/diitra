import React from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import {
    FinalizeDictamenModalBase,
    type FinalizeDictamenSharedProps
} from './FinalizeDictamenModalBase';

export const FinalizeFinalReportModal: React.FC<FinalizeDictamenSharedProps> = (props) => (
    <FinalizeDictamenModalBase
        {...props}
        draftKeyPrefix="final-report:finalize"
        draftLabel="Dictamen de cierre de informe final"
        modalTitle="Dictamen de Cierre Institucional"
        titleIcon={Award}
        titleIconSize={18}
        titleIconClassName="text-emerald-500"
        titleClassName="text-xs font-black text-text-main uppercase tracking-widest font-mono"
        containerClassName="w-[540px] max-w-[92%] bg-surface border border-border-thin rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.35)] p-6 space-y-4 animate-scale-up"
        closeIconSize={13}
        textareaId="finalize-report-feedback"
        textareaLabel="Observaciones y Dictamen Técnico"
        textareaPlaceholder="Ingrese la fundamentación del dictamen de cierre o las observaciones específicas en caso de requerir correcciones..."
        textareaHeightClass="h-24"
        deadlineLabel="Plazo de Subsanación de Informe Final"
        approveLabel="Aprobar Cierre"
        approveIcon={CheckCircle2}
        approveButtonClassName="flex items-center justify-center gap-1.5 btn-vercel-primary !bg-emerald-600 hover:!bg-emerald-700 !text-white py-2.5 text-xs font-bold uppercase tracking-wider disabled:opacity-40 cursor-pointer active:scale-95 transition-all"
    />
);
