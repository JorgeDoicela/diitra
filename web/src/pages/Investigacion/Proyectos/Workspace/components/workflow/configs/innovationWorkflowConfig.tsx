import React from 'react';
import { Link } from 'react-router-dom';
import { Award, Clock, FileText, Settings, Shield } from 'lucide-react';
import {
    buildWorkspacePath,
    templateCodeToEditParam
} from '../../../../../../../core/documents/templateUrl';
import type { WorkflowPhaseConfig } from '../types';

export const INNOVATION_WORKFLOW_PHASES: WorkflowPhaseConfig[] = [
    {
        id: 'Borrador',
        label: 'Formulación',
        getDescription: () =>
            'Construcción colaborativa del proyecto de innovación y transferencia tecnológica.',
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
        getNavigation: ({ templateCode, effectiveProjectUuid, urlPrefix }, state) => ({
            targetUrl:
                state.isCurrent || state.isPast
                    ? buildWorkspacePath(
                          templateCode || 'PROTOCOLO_INNOVACION',
                          effectiveProjectUuid,
                          `?edit=${templateCodeToEditParam(templateCode || 'PROTOCOLO_INNOVACION')}`,
                          urlPrefix
                      )
                    : null
        }),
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
                            ? 'Ver Proyecto de Innovación'
                            : 'Editar Proyecto de Innovación'}
                    </span>
                </span>
            </div>
        )
    },
    {
        id: 'Enviado',
        label: 'Revisión Administrador',
        getDescription: ({ currentProject }) =>
            currentProject.status === 'Prepropuesta' ||
            currentProject.status === 'Prepropuesta Rechazada'
                ? 'Validación y dictamen preliminar de la propuesta de innovación por parte del Administrador.'
                : 'Revisión formal de viabilidad técnica, requisitos, firmas y presupuesto institucional.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast = ['En Revisión', 'Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent =
                !isPast &&
                (status === 'Enviado' || (signatures.isProtocoloSigned && status === 'Borrador'));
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
                return {
                    targetUrl: buildWorkspacePath(
                        templateCode || 'PROTOCOLO_INNOVACION',
                        effectiveProjectUuid,
                        `?edit=${templateCodeToEditParam(templateCode || 'PROTOCOLO_INNOVACION')}`,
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
    },
    {
        id: 'Aprobado',
        label: 'Aprobación Institucional',
        getDescription: () =>
            'Validación institucional del proyecto de innovación y habilitación para inicio de ejecución.',
        evaluateState: ({ currentProject }) => {
            const { status } = currentProject;
            const isCurrent = status === 'Aprobado';
            const isPast = status === 'En Ejecución' || status === 'Finalizado';
            return {
                isCurrent,
                isPast,
                isFuture: !isCurrent && !isPast,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        renderActions: ({ currentProject, isAdmin, handleIniciarEjecucion, iniciandoEjecucion }, state) =>
            state.isCurrent || state.isPast ? (
                <div className="mt-4 animate-fade-in flex flex-col gap-2.5">
                    {currentProject.codigoInstitucional && (
                        <span className="badge-vercel badge-vercel-success !text-[11px] !py-2 font-mono w-full justify-center">
                            Código: {currentProject.codigoInstitucional}
                        </span>
                    )}
                    {state.isCurrentActive && isAdmin ? (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleIniciarEjecucion();
                            }}
                            disabled={iniciandoEjecucion}
                            className="btn-vercel-primary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5 shadow-[0_4px_12px_rgba(0,112,243,0.1)]"
                        >
                            <Settings size={14} />
                            <span>{iniciandoEjecucion ? 'Iniciando...' : 'Iniciar Ejecución'}</span>
                        </button>
                    ) : state.isCurrentActive ? (
                        <div className="w-full py-2.5 px-3 bg-surface/50 border border-border-thin rounded-xl text-center flex items-center justify-center gap-2 text-text-dim text-xs font-medium select-none">
                            <Clock size={14} className="text-brand animate-pulse" />
                            <span>Aprobado — En espera de inicio de ejecución</span>
                        </div>
                    ) : null}
                </div>
            ) : null
    },
    {
        id: 'En Ejecución',
        label: 'Desarrollo, Prototipado y Validación',
        getDescription: () =>
            'Construcción técnica, pruebas operativas, ejecución presupuestaria y validación en entorno real.',
        evaluateState: ({ currentProject }) => {
            const { status } = currentProject;
            const isCurrent = status === 'En Ejecución';
            const isPast = status === 'Finalizado';
            return {
                isCurrent,
                isPast,
                isFuture: !isCurrent && !isPast,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        getDeadline: ({ currentProject }, state) => {
            if (currentProject.status !== 'En Ejecución' || state.showChecked) return null;
            const date = currentProject.fecha_fin || currentProject.fechaFin || null;
            return date ? { date, prefix: 'Cierre Proyecto' } : null;
        },
        renderActions: ({ currentProject }) =>
            currentProject.status === 'En Ejecución' ? (
                <div className="mt-4 animate-fade-in">
                    <div className="w-full py-2.5 px-3 bg-surface/50 border border-border-thin rounded-xl text-center flex items-center justify-center gap-2 text-text-dim text-xs font-medium select-none">
                        <Clock size={14} className="text-brand" />
                        <span>Proyecto en ejecución activa</span>
                    </div>
                </div>
            ) : null
    },
    {
        id: 'Finalizado',
        label: 'Transferencia y Cierre',
        getDescription: () =>
            'Formalización de resultados, transferencia tecnológica, convenios CTT y cierre institucional.',
        evaluateState: ({ currentProject }) => {
            const isPast = currentProject.status === 'Finalizado';
            return {
                isCurrent: false,
                isPast,
                isFuture: !isPast,
                showChecked: isPast,
                isCurrentActive: false
            };
        },
        renderActions: ({ currentProject }) =>
            currentProject.status === 'Finalizado' ? (
                <div className="mt-4 animate-fade-in space-y-2.5">
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center space-y-1">
                        <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1.5">
                            <Award size={15} /> Proyecto Culminado Oficialmente
                        </p>
                        <p className="text-[10px] text-text-dim">
                            El proyecto de innovación cuenta con cierre institucional registrado.
                        </p>
                    </div>
                    {currentProject.esParticipante && (
                        <Link
                            to="/mis-certificados"
                            className="btn-vercel-secondary !py-2 w-full justify-center text-xs font-bold flex items-center gap-1.5 hover:!border-brand/50 no-underline text-text-main"
                        >
                            <Award size={14} className="text-brand" />
                            <span>Ver Mis Certificados</span>
                        </Link>
                    )}
                </div>
            ) : null
    }
];
