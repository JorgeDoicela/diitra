import React from 'react';
import { Link } from 'react-router-dom';
import {
    AlertCircle,
    Award,
    BarChart,
    CheckSquare,
    Clock,
    FileSignature,
    FileText,
    GraduationCap,
    Settings,
    Shield
} from 'lucide-react';
import {
    buildWorkspacePath,
    templateCodeToEditParam
} from '../../../../../../../core/documents/templateUrl';
import type { WorkflowPhaseConfig } from '../types';

export const RESEARCH_WORKFLOW_PHASES: WorkflowPhaseConfig[] = [
    {
        id: 'Borrador',
        label: 'Formulación',
        getDescription: () =>
            'Construcción colaborativa del protocolo de investigación por parte del equipo.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast =
                signatures.isProtocoloSigned ||
                ['En Revisión', 'Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent =
                !isPast && (status === 'Borrador' || status === 'En Corrección' || status === 'Enviado');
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
                          templateCode,
                          effectiveProjectUuid,
                          `?edit=${templateCodeToEditParam(templateCode)}`,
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
                            ? 'Ver Protocolo'
                            : 'Editar Protocolo'}
                    </span>
                </span>
            </div>
        )
    },
    {
        id: 'PlanAprendizaje',
        label: 'Plan de Aprendizaje',
        getDescription: () =>
            'Articulación docencia-investigación (APE). Planificación de asignaturas vinculadas, estudiantes y tutorías.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast =
                signatures.isPlanAprendizajeSigned ||
                signatures.isPlanAprendizajeApproved ||
                ['Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent = !isPast && !signatures.isPlanAprendizajeSigned;
            return {
                isCurrent,
                isPast,
                isFuture: false,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        getNavigation: ({ templateCode, effectiveProjectUuid, urlPrefix }, state) => ({
            targetUrl:
                state.isCurrent || state.isPast
                    ? buildWorkspacePath(
                          templateCode,
                          effectiveProjectUuid,
                          `?edit=${templateCodeToEditParam('PLAN_APRENDIZAJE')}`,
                          urlPrefix
                      )
                    : null
        }),
        renderActions: ({ currentProject, signatures }, state) =>
            state.isCurrent || state.isPast ? (
                <div className="mt-4 animate-fade-in">
                    <span
                        className={`w-full justify-center py-2.5 transition-all duration-300 font-semibold flex items-center gap-1.5 ${
                            state.isCurrentActive
                                ? 'btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]'
                                : 'btn-vercel-secondary'
                        }`}
                    >
                        <GraduationCap size={14} />
                        <span>
                            {signatures.isPlanAprendizajeSigned ||
                            currentProject.status === 'Finalizado'
                                ? 'Ver Plan de Aprendizaje'
                                : 'Plan de Aprendizaje (Docencia - APE)'}
                        </span>
                    </span>
                </div>
            ) : null
    },
    {
        id: 'Enviado',
        label: 'Revisión Administrador',
        getDescription: ({ currentProject }) =>
            currentProject.status === 'Prepropuesta' ||
            currentProject.status === 'Prepropuesta Rechazada'
                ? 'Validación y dictamen preliminar de la idea de proyecto por parte del Administrador.'
                : 'Revisión formal de requisitos, carga horaria, firmas y presupuesto institucional.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isAllFormulationSigned =
                signatures.isProtocoloSigned && signatures.isPlanAprendizajeSigned;
            const isPast = ['En Revisión', 'Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent =
                !isPast && (status === 'Enviado' || (isAllFormulationSigned && status === 'Borrador'));
            return {
                isCurrent,
                isPast,
                isFuture: !isCurrent && !isPast,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        getNavigation: ({ isAdmin, currentProject, templateCode, effectiveProjectUuid, urlPrefix }, state) => {
            if (!state.isCurrent && !state.isPast) return { targetUrl: null };
            if (isAdmin) {
                return { targetUrl: `/investigacion/revision-tecnica/${effectiveProjectUuid}` };
            }
            if (currentProject.status === 'En Corrección') {
                return {
                    targetUrl: buildWorkspacePath(
                        templateCode,
                        effectiveProjectUuid,
                        `?edit=${templateCodeToEditParam(templateCode)}`,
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
        id: 'EvaluacionPlanAprendizaje',
        label: 'Evaluación Plan Aprendizaje',
        getDescription: () =>
            'Evaluación técnica, pertinencia académica y dictamen del Plan de Aprendizaje por parte del Administrador.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast =
                signatures.isPlanAprendizajeApproved ||
                ['Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent = !isPast && signatures.isPlanAprendizajeSigned;
            return {
                isCurrent,
                isPast,
                isFuture: !signatures.isPlanAprendizajeSigned && !isPast,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        getNavigation: (
            { isAdmin, signatures, templateCode, effectiveProjectUuid, urlPrefix },
            state
        ) => ({
            targetUrl:
                (state.isCurrent || state.isPast) &&
                (isAdmin || signatures.isPlanAprendizajeApproved)
                    ? buildWorkspacePath(
                          templateCode,
                          effectiveProjectUuid,
                          `?edit=${templateCodeToEditParam('EVALUACION_PLAN_APRENDIZAJE')}`,
                          urlPrefix
                      )
                    : null
        }),
        renderActions: ({ isAdmin, signatures }, state) =>
            state.isCurrent || state.isPast ? (
                <div className="mt-4 animate-fade-in">
                    {isAdmin ? (
                        <span
                            className={`w-full justify-center py-2.5 transition-all duration-300 font-semibold flex items-center gap-1.5 ${
                                state.isCurrentActive
                                    ? 'btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]'
                                    : 'btn-vercel-secondary'
                            }`}
                        >
                            <Award size={14} />
                            <span>
                                {state.isCurrentActive
                                    ? 'Evaluar Plan de Aprendizaje'
                                    : 'Ver Evaluación del Plan'}
                            </span>
                        </span>
                    ) : signatures.isPlanAprendizajeApproved ? (
                        <span className="btn-vercel-secondary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5">
                            <Award size={14} />
                            <span>Ver Evaluación del Plan</span>
                        </span>
                    ) : (
                        <div className="w-full py-2.5 px-3 bg-surface/50 border border-border-thin rounded-xl text-center flex items-center justify-center gap-2 text-text-dim text-xs font-medium select-none">
                            <Clock size={14} className="text-brand animate-pulse" />
                            <span>En espera de evaluación por el Administrador</span>
                        </div>
                    )}
                </div>
            ) : null
    },
    {
        id: 'En Revisión',
        label: 'Evaluación Pares',
        getDescription: () =>
            'Revisión técnica anónima por pares evaluadores asignados por el Director.',
        evaluateState: ({ currentProject, signatures, assignedRevisionStatus }) => {
            const { status } = currentProject;
            const isBothApproved =
                status === 'En Revisión' && signatures.isPlanAprendizajeApproved;
            const isRevisionDone =
                assignedRevisionStatus === 'Completada' ||
                (currentProject.puntajeEvaluacion !== null &&
                    currentProject.puntajeEvaluacion !== undefined);
            const isPast = ['Aprobado', 'En Ejecución', 'Finalizado'].includes(status);
            const isCurrent = isBothApproved && !isPast;
            return {
                isCurrent,
                isPast,
                isFuture: !isCurrent && !isPast,
                showChecked: isPast || isRevisionDone,
                isCurrentActive: isCurrent && !isRevisionDone
            };
        },
        getNavigation: ({ assignedRevisionUuid, isAdmin, effectiveProjectUuid }, state) => {
            if (!state.isCurrent && !state.isPast) return { targetUrl: null };
            if (assignedRevisionUuid) {
                return { targetUrl: `/revisiones/${assignedRevisionUuid}` };
            }
            if (isAdmin) {
                return {
                    targetUrl: `/evaluacion-pares/proyecto/${effectiveProjectUuid}`,
                    linkState: { fromWorkspace: true }
                };
            }
            return { targetUrl: null };
        },
        renderActions: (
            { currentProject, assignedRevisionUuid, assignedRevisionStatus, isAdmin },
            state
        ) => {
            if (!state.isCurrent && !state.isPast) return null;
            const hasScore =
                currentProject.puntajeEvaluacion !== null &&
                currentProject.puntajeEvaluacion !== undefined;
            const isRevisionDone = assignedRevisionStatus === 'Completada' || hasScore;

            return (
                <div className="mt-4 animate-fade-in flex flex-col gap-3 w-full">
                    <div className="flex flex-col gap-2.5 w-full">
                        {assignedRevisionUuid ? (
                            <span
                                className={`!py-2.5 w-full justify-center font-semibold flex items-center gap-1.5 ${
                                    state.isPast || assignedRevisionStatus === 'Completada'
                                        ? 'btn-vercel-secondary'
                                        : 'btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]'
                                }`}
                            >
                                <CheckSquare size={14} />
                                <span>
                                    {state.isPast || assignedRevisionStatus === 'Completada'
                                        ? 'Ver Mi Rúbrica'
                                        : 'Llenar Rúbrica de Arbitraje'}
                                </span>
                            </span>
                        ) : isAdmin ? (
                            <span
                                className={`!py-2.5 w-full justify-center font-semibold flex items-center gap-1.5 ${
                                    state.isPast || isRevisionDone
                                        ? 'btn-vercel-secondary'
                                        : 'btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]'
                                }`}
                            >
                                {state.isPast || isRevisionDone ? (
                                    <>
                                        <CheckSquare size={14} />
                                        <span>Ver Evaluación por Pares</span>
                                    </>
                                ) : (
                                    <>
                                        <Settings size={14} />
                                        <span>Gestionar Evaluación por Pares</span>
                                    </>
                                )}
                            </span>
                        ) : state.isCurrent ? (
                            <div className="flex items-start gap-2.5 bg-surface-hover/30 border border-border-thin rounded-lg p-3 text-text-dim text-[11px] leading-relaxed">
                                <AlertCircle size={14} className="text-brand shrink-0 mt-0.5" />
                                <span>
                                    El proyecto se encuentra en la etapa formal de evaluación anónima por pares.
                                    Por motivos de confidencialidad de la evaluación anónima (CACES), los evaluadores asignados
                                    y el desarrollo de sus rúbricas permanecen anónimos. Una vez concluido el arbitraje y
                                    emitido el dictamen final, el puntaje obtenido y la resolución legal se publicarán aquí.
                                </span>
                            </div>
                        ) : null}

                        {hasScore && (currentProject.puntajeEvaluacion as number) < 70 && (
                            <div className="badge-vercel badge-vercel-error !text-[11px] !py-2 flex items-center justify-center gap-1.5 font-semibold animate-fade-in w-full">
                                <span>Puntaje: {currentProject.puntajeEvaluacion}/100</span>
                                <span className="text-text-dim">|</span>
                                <span className="text-[10px] uppercase font-mono">Desaprobado</span>
                            </div>
                        )}
                    </div>
                </div>
            );
        }
    },
    {
        id: 'Aprobado',
        label: 'Aprobación Legal',
        getDescription: () =>
            'Validación final del consejo académico y firma electrónica de actas formales.',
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
        getNavigation: ({ currentProject, isAdmin, templateCode, effectiveProjectUuid, urlPrefix }, state) => {
            if (!state.isCurrent && !state.isPast) return { targetUrl: null };
            return {
                targetUrl: buildWorkspacePath(
                    templateCode,
                    effectiveProjectUuid,
                    `?edit=${templateCodeToEditParam('OFICIO_APROBACION')}`,
                    urlPrefix
                ),
                isMultiAction: state.isCurrentActive && currentProject.status === 'Aprobado' && isAdmin
            };
        },
        renderActions: (
            { currentProject, handleIniciarEjecucion, iniciandoEjecucion },
            state,
            targetUrl,
            isMultiAction
        ) =>
            state.isCurrent || state.isPast ? (
                <div className="mt-4 animate-fade-in flex flex-col gap-2.5">
                    {currentProject.codigoInstitucional && (
                        <span className="badge-vercel badge-vercel-success !text-[11px] !py-2 font-mono w-full justify-center">
                            Código: {currentProject.codigoInstitucional}
                        </span>
                    )}
                    {isMultiAction && targetUrl ? (
                        <div className="flex flex-col gap-2">
                            <Link
                                to={targetUrl}
                                className="btn-vercel-secondary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5"
                            >
                                <FileSignature size={14} />
                                <span>Ver Oficio de Aprobación</span>
                            </Link>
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
                        </div>
                    ) : (
                        <span
                            className={`!py-2.5 w-full justify-center font-semibold flex items-center gap-1.5 ${
                                state.isCurrentActive
                                    ? 'btn-vercel-primary shadow-[0_4px_12px_rgba(0,112,243,0.1)]'
                                    : 'btn-vercel-secondary'
                            }`}
                        >
                            <FileSignature size={14} />
                            <span>Ver Oficio de Aprobación</span>
                        </span>
                    )}
                </div>
            ) : null
    },
    {
        id: 'En Ejecución',
        label: 'Ejecución y Avance',
        getDescription: () =>
            'Seguimiento de hitos, envío de informes de avance y ejecución presupuestaria.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast =
                status === 'Finalizado' ||
                (status === 'En Ejecución' && signatures.isFinalReportSigned);
            const isCurrent = status === 'En Ejecución' && !signatures.isFinalReportSigned;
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
        getNavigation: ({ currentProject, urlPrefix, effectiveProjectUuid }) => ({
            targetUrl:
                currentProject.status === 'En Ejecución' || currentProject.status === 'Finalizado'
                    ? `${urlPrefix}/informes-avance/${effectiveProjectUuid}`
                    : null
        }),
        renderActions: ({ currentProject }) =>
            currentProject.status === 'En Ejecución' || currentProject.status === 'Finalizado' ? (
                <div className="mt-4 animate-fade-in flex flex-col gap-2.5">
                    <span className="btn-vercel-primary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5">
                        <BarChart size={14} />
                        <span>Informes de Avance</span>
                    </span>
                </div>
            ) : null
    },
    {
        id: 'InformeFinal',
        label: 'Informe Final',
        getDescription: () =>
            'Elaboración, consolidación de resultados, producción científica y firma digital del equipo.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast =
                status === 'Finalizado' ||
                (status === 'En Ejecución' && signatures.isFinalReportSigned);
            const isCurrent = status === 'En Ejecución' && !signatures.isFinalReportSigned;
            return {
                isCurrent,
                isPast,
                isFuture: status !== 'En Ejecución' && status !== 'Finalizado',
                showChecked: isPast,
                isCurrentActive: isCurrent,
                highlightPending: status === 'En Ejecución'
            };
        },
        getDeadline: ({ currentProject }, state) => {
            if (currentProject.status !== 'En Ejecución' || state.showChecked) return null;
            const subsanacion =
                currentProject.fecha_limite_subsanacion_final ||
                currentProject.fechaLimiteSubsanacionFinal;
            const date =
                subsanacion ||
                currentProject.fecha_limite_informe_final ||
                currentProject.fechaLimiteInformeFinal ||
                currentProject.fecha_fin ||
                currentProject.fechaFin ||
                null;
            return date ? { date, prefix: subsanacion ? 'Subsanación' : 'Entrega' } : null;
        },
        getNavigation: ({
            currentProject,
            templateCode,
            effectiveProjectUuid,
            finalReportTemplateCode,
            urlPrefix
        }) => ({
            targetUrl:
                currentProject.status === 'En Ejecución' || currentProject.status === 'Finalizado'
                    ? buildWorkspacePath(
                          templateCode,
                          effectiveProjectUuid,
                          `?edit=${templateCodeToEditParam(finalReportTemplateCode)}`,
                          urlPrefix
                      )
                    : null
        }),
        renderActions: ({ currentProject, signatures, resolvingDocument, finalReportTemplateCode }) =>
            currentProject.status === 'En Ejecución' || currentProject.status === 'Finalizado' ? (
                <div className="mt-4 animate-fade-in flex flex-col gap-2.5">
                    {signatures.isFinalReportSigned || currentProject.status === 'Finalizado' ? (
                        <span className="btn-vercel-secondary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5">
                            <FileText size={14} />
                            <span>Ver Informe Final</span>
                        </span>
                    ) : (
                        <span
                            className={`btn-vercel-primary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5 shadow-[0_4px_12px_rgba(0,112,243,0.1)] ${
                                resolvingDocument === finalReportTemplateCode
                                    ? 'pointer-events-none opacity-50'
                                    : ''
                            }`}
                        >
                            <FileSignature size={14} />
                            <span>Elaborar y Firmar Informe Final</span>
                        </span>
                    )}
                </div>
            ) : null
    },
    {
        id: 'RevisionInformeFinal',
        label: 'Revisión Administrador',
        getDescription: () =>
            'Auditoría técnica formal, verificación de cumplimiento de metas y dictamen de cierre institucional.',
        evaluateState: ({ currentProject, signatures }) => {
            const { status } = currentProject;
            const isPast = status === 'Finalizado';
            const isCurrent = status === 'En Ejecución' && signatures.isFinalReportSigned;
            return {
                isCurrent,
                isPast,
                isFuture: !isPast && !isCurrent,
                showChecked: isPast,
                isCurrentActive: isCurrent
            };
        },
        getNavigation: ({
            currentProject,
            signatures,
            isAdmin,
            templateCode,
            effectiveProjectUuid,
            finalReportTemplateCode,
            urlPrefix
        }) => {
            if (currentProject.status === 'Finalizado') {
                return {
                    targetUrl: buildWorkspacePath(
                        templateCode,
                        effectiveProjectUuid,
                        `?edit=${templateCodeToEditParam(finalReportTemplateCode)}`,
                        urlPrefix
                    ),
                    isMultiAction: Boolean(currentProject.esParticipante)
                };
            }
            if (signatures.isFinalReportSigned && currentProject.status === 'En Ejecución' && isAdmin) {
                return {
                    targetUrl: `/investigacion/revision-informe-final/${effectiveProjectUuid}`
                };
            }
            return { targetUrl: null };
        },
        renderActions: (
            { currentProject, signatures, isAdmin },
            _state,
            targetUrl,
            isMultiAction
        ) => {
            if (currentProject.status === 'Finalizado') {
                return (
                    <div className="mt-4 animate-fade-in space-y-2.5">
                        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center space-y-1">
                            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1.5">
                                <Award size={15} /> Proyecto Culminado Oficialmente
                            </p>
                            <p className="text-[10px] text-text-dim">
                                El proyecto cuenta con cierre legal, acta institucional y certificados emitidos automáticamente.
                            </p>
                        </div>
                        {isMultiAction && targetUrl ? (
                            <div className="flex flex-col gap-2">
                                <Link
                                    to={targetUrl}
                                    className="btn-vercel-primary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5"
                                >
                                    <FileSignature size={14} />
                                    <span>Ver Informe Final Oficial</span>
                                </Link>
                                <Link
                                    to="/mis-certificados"
                                    className="btn-vercel-secondary !py-2 w-full justify-center text-xs font-bold flex items-center gap-1.5 hover:!border-brand/50 no-underline text-text-main"
                                >
                                    <Award size={14} className="text-brand" />
                                    <span>Ver Mis Certificados</span>
                                </Link>
                            </div>
                        ) : (
                            <span className="btn-vercel-primary !py-2.5 w-full justify-center font-semibold flex items-center gap-1.5">
                                <FileSignature size={14} />
                                <span>Ver Informe Final Oficial</span>
                            </span>
                        )}
                    </div>
                );
            }

            if (signatures.isFinalReportSigned && currentProject.status === 'En Ejecución') {
                return (
                    <div className="mt-4 animate-fade-in flex flex-col gap-2.5">
                        {isAdmin ? (
                            <span className="btn-vercel-primary !py-2.5 w-full justify-center text-xs font-bold flex items-center gap-1.5 shadow-[0_4px_12px_rgba(0,112,243,0.15)]">
                                <Shield size={14} />
                                <span>Auditar y Dictaminar Informe Final</span>
                            </span>
                        ) : (
                            <div className="w-full py-2.5 px-3 bg-surface/50 border border-border-thin rounded-xl text-center flex items-center justify-center gap-2 text-text-dim text-xs font-medium select-none">
                                <Clock size={14} className="text-brand animate-pulse" />
                                <span>En espera de auditoría por Coordinación</span>
                            </div>
                        )}
                    </div>
                );
            }

            return null;
        }
    }
];
