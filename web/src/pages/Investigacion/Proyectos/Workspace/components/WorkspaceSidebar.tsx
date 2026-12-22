import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shield, AlertCircle, FileText, ChevronRight, Layers } from 'lucide-react';
import WorkspaceActivityPanel from '../WorkspaceActivityPanel';
import { buildWorkspacePath, templateCodeToEditParam } from '../../../../../core/documents/templateUrl';
import { useProjectDocumentSignatures } from './workflow/hooks/useProjectDocumentSignatures';

interface WorkspaceSidebarProps {
    currentProject: {
        linea: string;
        presupuesto: number;
        status: string;
        puedeEditar?: boolean;
        puedeFirmar?: boolean;
        directorProyecto?: string;
        dominio?: string;
        fechaLimiteSubsanacion?: string | null;
        fecha_limite_subsanacion?: string | null;
        [key: string]: any;
    };
    projectDocuments?: any[];
    resolvedProjectUuid: string | null;
    setActiveDocument?: (doc: string) => void;
    isAdmin?: boolean;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
    currentProject,
    projectDocuments,
    resolvedProjectUuid,
    isAdmin = false
}) => {
    const location = useLocation();
    const isMisProyectos = location.pathname.includes('/mis-proyectos') || !isAdmin;
    const isInnovacionRoute = location.pathname.includes('/innovacion');
    const budgetPath = resolvedProjectUuid
        ? (isInnovacionRoute
            ? (isMisProyectos
                ? `/innovacion/mis-proyectos/presupuesto/${resolvedProjectUuid}`
                : `/innovacion/presupuesto/${resolvedProjectUuid}`)
            : (isMisProyectos
                ? `/investigacion/mis-proyectos/presupuesto/${resolvedProjectUuid}`
                : `/investigacion/presupuesto/${resolvedProjectUuid}`))
        : '#';
    const schedulePath = resolvedProjectUuid
        ? (isInnovacionRoute
            ? (isMisProyectos
                ? `/innovacion/mis-proyectos/cronograma/${resolvedProjectUuid}`
                : `/innovacion/cronograma/${resolvedProjectUuid}`)
            : (isMisProyectos
                ? `/investigacion/mis-proyectos/cronograma/${resolvedProjectUuid}`
                : `/investigacion/cronograma/${resolvedProjectUuid}`))
        : '#';
    const teamPath = resolvedProjectUuid
        ? (isInnovacionRoute
            ? (isMisProyectos
                ? `/innovacion/mis-proyectos/equipo/${resolvedProjectUuid}`
                : `/innovacion/equipo/${resolvedProjectUuid}`)
            : (isMisProyectos
                ? `/investigacion/mis-proyectos/equipo/${resolvedProjectUuid}`
                : `/investigacion/equipo/${resolvedProjectUuid}`))
        : '#';

    const isInnovacion = currentProject.modalidad === 'INNOVACION' || (currentProject.template_code || '').includes('INNOVACION') || currentProject.linea?.toLowerCase().includes('innov');
    const finalReportCode = isInnovacion ? 'INFORME_FINAL_INNOVACION' : 'INFORME_FINAL_INVESTIGACION';

    const { isProtocoloSigned, isPlanAprendizajeSigned: isPlanSigned } = useProjectDocumentSignatures({
        projectStatus: currentProject.status,
        projectDocuments,
        resolvedProjectUuid,
        finalReportTemplateCode: finalReportCode,
        treatLegacyProjectAsSigned: false
    });

    const isAllFormulationSigned = isInnovacion ? isProtocoloSigned : (isProtocoloSigned && isPlanSigned);



    return (
        <div className="flex flex-col gap-3">
            {/* Banner de Revisión Técnica para el Administrador */}
            {isAdmin && currentProject.status === 'Enviado' && resolvedProjectUuid && isAllFormulationSigned && (
                <div className="bento-card static p-5 flex flex-col justify-between border border-brand/30 bg-brand/[0.03] shadow-md animate-fade-in relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-brand/5 rounded-full blur-xl -mr-6 -mt-6 pointer-events-none" />
                    <div>
                        <div className="flex items-center gap-2 mb-1.5">
                            <Shield size={13} className="text-brand animate-pulse" />
                            <span className="section-label text-brand">Revisión Técnica Requerida</span>
                        </div>
                        <p className="text-xs text-text-dim leading-relaxed">
                            {isInnovacion
                                ? 'El Protocolo de Innovación ha sido remitido por el Director para su revisión técnica.'
                                : 'El expediente completo (Protocolo y Plan de Aprendizaje) ha sido remitido por el Director para su revisión técnica.'}
                        </p>
                    </div>
                    <div className="mt-4">
                        <Link
                            to={`/investigacion/revision-tecnica/${resolvedProjectUuid}`}
                            className="w-full btn-brand py-2 px-3 text-[10px] rounded-md no-underline flex items-center justify-center gap-1.5"
                        >
                            <Shield size={12} />
                            <span>Iniciar Revisión Técnica</span>
                        </Link>
                    </div>
                </div>
            )}

            {/* Banner de Correcciones Requeridas para el Docente/Investigador */}
            {!isAdmin && currentProject.status === 'En Corrección' && (
                <div className="bento-card static p-5 flex flex-col justify-between border border-warning/30 bg-warning/[0.03] shadow-md animate-fade-in relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-warning/5 rounded-full blur-xl -mr-6 -mt-6 pointer-events-none" />
                    <div>
                        <div className="flex items-center gap-2 mb-1.5">
                            <AlertCircle size={13} className="text-warning animate-pulse" />
                            <span className="section-label text-warning">Correcciones Requeridas</span>
                        </div>
                        <p className="text-xs text-text-dim leading-relaxed">
                            El administrador ha retornado el proyecto con observaciones técnicas que deben ser atendidas en su protocolo.
                        </p>
                    </div>
                    <div className="mt-4">
                        <Link
                            to={buildWorkspacePath(currentProject.template_code || 'PROTOCOLO_INVESTIGACION', resolvedProjectUuid || currentProject.uuid, `?edit=${templateCodeToEditParam(currentProject.template_code || 'PROTOCOLO_INVESTIGACION')}`)}
                            className="w-full btn-vercel-primary py-2 px-3 text-[10px] rounded-md flex items-center justify-center gap-1.5 no-underline"
                        >
                            <FileText size={12} />
                            <span>Atender Observaciones</span>
                        </Link>
                    </div>
                </div>
            )}

            {/* Contenedor Unificado de Herramientas */}
            {resolvedProjectUuid && (
                <div className="bento-card static flex flex-col overflow-hidden">
                    {/* Cabecera unificadora del bloque */}
                    <div className="flex items-center gap-2 px-4 py-3 border-b border-border-thin bg-surface-subtle/30">
                        <Layers size={12} className="text-text-dim" />
                        <span className="section-label text-text-dim">
                            Herramientas
                        </span>
                    </div>

                    {/* Lista de herramientas */}
                    <div className="divide-y divide-border-thin">
                        {/* Herramienta 1: Presupuesto */}
                        <Link
                            to={budgetPath}
                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-hover/50 transition-colors group no-underline text-text-main cursor-pointer"
                        >
                            <div className="min-w-0">
                                <h4 className="text-xs font-semibold text-text-main group-hover:text-emerald-500 transition-colors leading-snug">
                                    Presupuesto del Proyecto
                                </h4>
                                <p className="text-[11px] text-text-dim leading-relaxed">
                                    Partidas presupuestarias, financiamiento y egresos
                                </p>
                            </div>
                            <ChevronRight size={14} className="text-text-muted group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </Link>

                        {/* Herramienta 2: Cronograma */}
                        <Link
                            to={schedulePath}
                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-hover/50 transition-colors group no-underline text-text-main cursor-pointer"
                        >
                            <div className="min-w-0">
                                <h4 className="text-xs font-semibold text-text-main group-hover:text-blue-500 transition-colors leading-snug">
                                    Cronograma de Actividades
                                </h4>
                                <p className="text-[11px] text-text-dim leading-relaxed">
                                    {isInnovacion
                                        ? 'Semanas (§6), hitos clave y avance periódico'
                                        : 'Semanas (§7), hitos CACES y avance periódico'}
                                </p>
                            </div>
                            <ChevronRight size={14} className="text-text-muted group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </Link>

                        {/* Herramienta 3: Equipo del Proyecto */}
                        <Link
                            to={teamPath}
                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-hover/50 transition-colors group no-underline text-text-main cursor-pointer"
                        >
                            <div className="min-w-0">
                                <h4 className="text-xs font-semibold text-text-main group-hover:text-purple-400 transition-colors leading-snug">
                                    {isInnovacion ? 'Equipo del Proyecto' : 'Equipo de Investigación'}
                                </h4>
                                <p className="text-[11px] text-text-dim leading-relaxed">
                                    Directores, integrantes, horas y relevo
                                </p>
                            </div>
                            <ChevronRight size={14} className="text-text-muted group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </Link>
                    </div>
                </div>
            )}

            {/* Panel de Actividad Reciente */}
            {resolvedProjectUuid && (
                <div className="bento-card static flex flex-col overflow-hidden">
                    <WorkspaceActivityPanel
                        projectUuid={resolvedProjectUuid}
                    />
                </div>
            )}
        </div>
    );
};

export default WorkspaceSidebar;
