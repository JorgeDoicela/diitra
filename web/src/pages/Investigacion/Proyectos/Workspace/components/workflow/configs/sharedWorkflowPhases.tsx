import React from 'react';
import { Clock, FileText, Shield } from 'lucide-react';
import {
    buildWorkspacePath,
    templateCodeToEditParam
} from '../../../../../../../core/documents/templateUrl';
import type { WorkflowPhaseConfig } from '../types';

interface FormulationPhaseOptions {
    description: string;
    defaultTemplateCode?: string;
    viewLabel: string;
    editLabel: string;
}

export function createFormulationPhase(options: FormulationPhaseOptions): WorkflowPhaseConfig {
    return {
        id: 'Borrador',
        label: 'Formulación',
        getDescription: () => options.description,
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast =
                signatures.isProtocoloSigned ||
                ['En Revisión', 'Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent =
                !isPast &&
                (status === 'Borrador' || status === 'En Corrección' || status === 'Enviado');
            return {
                isCurrent,
                isPast,
                isFuture: !isCurrent && !isPast,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        getDeadline: ({ currentProject }) => {
            if (currentProject.status !== 'En Corrección') return null;
            const date =
                currentProject.fecha_limite_subsanacion ||
                currentProject.fechaLimiteSubsanacion ||
                null;
            return date ? { date, prefix: 'Subsanación' } : null;
        },
        getNavigation: ({ templateCode, effectiveProjectUuid, urlPrefix }, state) => {
            const resolvedTemplate = templateCode || options.defaultTemplateCode || '';
            return {
                targetUrl:
                    state.isCurrent || state.isPast
                        ? buildWorkspacePath(
                              resolvedTemplate,
                              effectiveProjectUuid,
                              `?edit=${templateCodeToEditParam(resolvedTemplate)}`,
                              urlPrefix
                          )
                        : null
            };
        },
        renderActions: ({ currentProject }, state) => (
            <div className="mt-4">
                <span
                    className={`w-full justify-center py-2.5 transition-all duration-300 font-semibold flex items-center gap-1.5 ${
                        state.isCurrentActive
                            ? 'btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]'
                            : 'btn-vercel-secondary'
                    }`}
                >
                    <FileText size={14} />
                    <span>
                        {currentProject.puedeEditar === false || state.isPast
                            ? options.viewLabel
                            : options.editLabel}
                    </span>
                </span>
            </div>
        )
    };
}

interface AdminReviewPhaseOptions {
    preproposalDescription: string;
    regularDescription: string;
    defaultTemplateCode?: string;
    requirePlanAprendizajeSigned?: boolean;
}

export function createAdminReviewPhase(options: AdminReviewPhaseOptions): WorkflowPhaseConfig {
    return {
        id: 'Enviado',
        label: 'Revisión Administrador',
        getDescription: ({ currentProject }) =>
            currentProject.status === 'Prepropuesta' ||
            currentProject.status === 'Prepropuesta Rechazada'
                ? options.preproposalDescription
                : options.regularDescription,
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isFormulationSigned = options.requirePlanAprendizajeSigned
                ? signatures.isProtocoloSigned && signatures.isPlanAprendizajeSigned
                : signatures.isProtocoloSigned;
            const isPast = ['En Revisión', 'Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent =
                !isPast && (status === 'Enviado' || (isFormulationSigned && status === 'Borrador'));
            return {
                isCurrent,
                isPast,
                isFuture: !isCurrent && !isPast,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        getNavigation: (
            { isAdmin, currentProject, templateCode, effectiveProjectUuid, urlPrefix },
            state
        ) => {
            if (!state.isCurrent && !state.isPast) return { targetUrl: null };
            if (isAdmin) {
                return { targetUrl: `/investigacion/revision-tecnica/${effectiveProjectUuid}` };
            }
            if (currentProject.status === 'En Corrección') {
                const resolvedTemplate = templateCode || options.defaultTemplateCode || '';
                return {
                    targetUrl: buildWorkspacePath(
                        resolvedTemplate,
                        effectiveProjectUuid,
                        `?edit=${templateCodeToEditParam(resolvedTemplate)}`,
                        urlPrefix
                    )
                };
            }
            return { targetUrl: null };
        },
        renderActions: ({ isAdmin, currentProject }, state) =>
            state.isCurrent || state.isPast ? (
                <div className="mt-4 animate-fade-in flex flex-col gap-2.5">
                    {isAdmin ? (
                        <span
                            className={`w-full justify-center py-2.5 transition-all duration-300 font-semibold flex items-center gap-1.5 ${
                                state.isCurrentActive
                                    ? 'btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]'
                                    : 'btn-vercel-secondary'
                            }`}
                        >
                            <Shield size={14} />
                            <span>
                                {state.isCurrentActive
                                    ? 'Iniciar Revisión Técnica'
                                    : 'Ver Revisión Técnica'}
                            </span>
                        </span>
                    ) : currentProject.status === 'En Corrección' ? (
                        <span className="w-full justify-center py-2.5 transition-all duration-300 font-semibold flex items-center gap-1.5 btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]">
                            <FileText size={14} />
                            <span>Atender Observaciones</span>
                        </span>
                    ) : (
                        <div className="w-full py-2.5 px-3 bg-surface/50 border border-border-thin rounded-xl text-center flex items-center justify-center gap-2 text-text-dim text-xs font-medium select-none">
                            <Clock size={14} className="text-brand animate-pulse" />
                            <span>En espera de dictamen institucional</span>
                        </div>
                    )}
                </div>
            ) : null
    };
}
