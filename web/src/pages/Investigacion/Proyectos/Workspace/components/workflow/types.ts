import type React from 'react';

export interface ProjectDocumentRecord {
    uuid?: string;
    template_code?: string;
    templateCode?: string;
    title?: string;
    state?: number | string;
    estado?: number | string;
    is_signed?: boolean;
    isSigned?: boolean;
    final_pdf_path?: string | null;
    finalPdfPath?: string | null;
    [key: string]: unknown;
}

export interface WorkflowProject {
    status: string;
    puedeEditar: boolean;
    puntajeEvaluacion?: number | null;
    codigoInstitucional: string | null;
    uuid: string;
    modalidad?: string;
    linea?: string;
    template_code?: string;
    templateCode?: string;
    esParticipante?: boolean;
    fechaInicio?: string | null;
    fechaFin?: string | null;
    fechaLimiteSubsanacion?: string | null;
    fechaLimiteInformeFinal?: string | null;
    fechaLimiteSubsanacionFinal?: string | null;
    fecha_limite_subsanacion?: string | null;
    fecha_limite_informe_final?: string | null;
    fecha_limite_subsanacion_final?: string | null;
    fecha_fin?: string | null;
    [key: string]: unknown;
}

export interface ProjectDocumentSignatures {
    isProtocoloSigned: boolean;
    isPlanAprendizajeSigned: boolean;
    isPlanAprendizajeApproved: boolean;
    isOficioSigned: boolean;
    isFinalReportSigned: boolean;
}

export interface WorkflowContext {
    currentProject: WorkflowProject;
    templateCode: string;
    effectiveProjectUuid: string;
    urlPrefix: string;
    isAdmin: boolean;
    isInnovacion: boolean;
    finalReportTemplateCode: string;
    assignedRevisionUuid: string | null;
    assignedRevisionStatus: string | null;
    iniciandoEjecucion: boolean;
    resolvingDocument: string | null;
    signatures: ProjectDocumentSignatures;
    handleIniciarEjecucion: () => void;
}

export interface WorkflowPhaseState {
    isCurrent: boolean;
    isPast: boolean;
    isFuture: boolean;
    showChecked: boolean;
    isCurrentActive: boolean;
    highlightPending?: boolean;
}

export interface WorkflowDeadline {
    date: string;
    prefix: string;
}

export interface WorkflowPhaseConfig {
    id: string;
    label: string;
    getDescription: (ctx: WorkflowContext) => string;
    evaluateState: (ctx: WorkflowContext) => WorkflowPhaseState;
    getDeadline?: (ctx: WorkflowContext, state: WorkflowPhaseState) => WorkflowDeadline | null;
    getNavigation?: (ctx: WorkflowContext, state: WorkflowPhaseState) => {
        targetUrl: string | null;
        isMultiAction?: boolean;
        linkState?: Record<string, unknown>;
    };
    renderActions: (
        ctx: WorkflowContext,
        state: WorkflowPhaseState,
        targetUrl: string | null,
        isMultiAction: boolean
    ) => React.ReactNode;
}
