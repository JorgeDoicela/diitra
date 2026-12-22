import React from 'react';
import { Scale, CheckCircle } from 'lucide-react';
import {
    FinalizeDictamenModalBase,
    type FinalizeDictamenSharedProps
} from './FinalizeDictamenModalBase';

export const FinalizeAuditModal: React.FC<FinalizeDictamenSharedProps> = (props) => (
    <FinalizeDictamenModalBase
        {...props}
        draftKeyPrefix="audit:finalize"
        draftLabel="Dictamen de revisión técnica"
        modalTitle="Dictamen de Revisión Técnica"
        titleIcon={Scale}
        titleIconSize={16}
        titleIconClassName="text-brand"
        textareaId="finalize-audit-feedback"
        textareaLabel="Observaciones Generales de la Auditoría"
        textareaPlaceholder="Escriba la síntesis del informe o instrucciones generales de corrección para el docente..."
        textareaHeightClass="h-28"
        deadlineLabel="Plazo Límite de Subsanación (Docente)"
        approveLabel="Aprobar Requisitos"
        approveIcon={CheckCircle}
    />
);
