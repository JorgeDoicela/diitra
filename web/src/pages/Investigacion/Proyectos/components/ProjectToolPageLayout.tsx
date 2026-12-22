import React, { useState, useEffect } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { PageBreadcrumb } from '../../../../components/Common/PageBreadcrumb';
import { PageContainer } from '../../../../components/Common/PageContainer';
import api from '../../../../api/axios_config';

export interface ProjectToolPageData {
    titulo?: string;
    title?: string;
    codigo_institucional?: string;
    codigoInstitucional?: string;
    codigo?: string;
    estado?: string;
    template_code?: string;
    templateCode?: string;
    modalidad?: string;
    modalidadEquipo?: string;
    modalidad_equipo?: string;
    idGrupo?: number | null;
    id_grupo?: number | null;
    grupoInvestigacionNombre?: string | null;
    grupoInvestigacion?: string | null;
    directorNombre?: string;
    director_nombre?: string;
}

export interface ProjectToolRenderContext {
    projectUuid: string;
    project: ProjectToolPageData | null;
    projectTitle: string;
    modalidad: string;
    modalidadEquipo: string;
    grupoInvestigacion: string | null | undefined;
    directorNombre: string;
    isRevisionesRoute: boolean;
}

interface ProjectToolPageLayoutProps {
    toolBreadcrumbLabel: string;
    auditBreadcrumbLabel: string;
    auditFallbackTitle: string;
    children: (ctx: ProjectToolRenderContext) => React.ReactNode;
}

export const ProjectToolPageLayout: React.FC<ProjectToolPageLayoutProps> = ({
    toolBreadcrumbLabel,
    auditBreadcrumbLabel,
    auditFallbackTitle,
    children
}) => {
    const { projectUuid } = useParams<{ projectUuid: string }>();
    const location = useLocation();

    const isMisProyectos = location.pathname.includes('/mis-proyectos');
    const isInnovacionRoute = location.pathname.includes('/innovacion');
    const isRevisionesRoute = location.pathname.includes('/revisiones');

    const [project, setProject] = useState<ProjectToolPageData | null>(null);
    const [loading, setLoading] = useState<boolean>(!isRevisionesRoute);

    const templateCode = (
        project?.template_code ||
        project?.templateCode ||
        (isInnovacionRoute ? 'PROTOCOLO_INNOVACION' : 'PROTOCOLO_INVESTIGACION')
    )
        .toLowerCase()
        .replace(/_/g, '-');

    const baseSection = isRevisionesRoute
        ? '/revisiones'
        : isInnovacionRoute
            ? (isMisProyectos ? '/investigacion/mis-proyectos' : '/innovacion')
            : (isMisProyectos ? '/investigacion/mis-proyectos' : '/investigacion');

    const workspaceUrl = isRevisionesRoute
        ? '/revisiones'
        : projectUuid
            ? `${isInnovacionRoute ? '/innovacion' : (isMisProyectos ? '/investigacion/mis-proyectos' : '/investigacion')}/workspace/${templateCode}/${projectUuid}`
            : baseSection;

    useEffect(() => {
        if (!projectUuid || isRevisionesRoute) return;
        let cancelled = false;
        api.get(`/projects/${projectUuid}/detail`)
            .then((res) => {
                if (!cancelled) {
                    setProject(res.data);
                    setLoading(false);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [projectUuid, isRevisionesRoute]);

    if (loading && !project) {
        return (
            <div className="flex-1 bg-bg-deep min-h-screen p-6 md:p-10 space-y-6 animate-pulse">
                <div className="h-6 bg-surface-hover/60 rounded w-1/4" />
                <div className="h-10 bg-surface-hover/40 rounded w-1/2" />
                <div className="h-96 bg-surface-hover/20 rounded-2xl" />
            </div>
        );
    }

    const title =
        project?.titulo ||
        project?.title ||
        (isRevisionesRoute
            ? auditFallbackTitle
            : isInnovacionRoute
                ? 'Proyecto de Innovación'
                : 'Proyecto de Investigación');
    const code =
        project?.codigo_institucional ||
        project?.codigoInstitucional ||
        project?.codigo ||
        (projectUuid ? `#${projectUuid.slice(0, 8).toUpperCase()}` : '');
    const estado = project?.estado || (isRevisionesRoute ? 'En Revisión' : 'En Ejecución');

    const rootLabel = isRevisionesRoute
        ? 'Revisiones por Pares'
        : isMisProyectos
            ? 'Mis Proyectos'
            : isInnovacionRoute
                ? 'Innovación'
                : 'Investigación';

    const breadcrumbItems = isRevisionesRoute
        ? [
              { label: rootLabel, to: '/revisiones' },
              { label: `Proyecto ${code}`, mono: true },
              { label: auditBreadcrumbLabel }
          ]
        : [
              { label: rootLabel, to: baseSection },
              { label: `Proyecto ${code}`, to: workspaceUrl, mono: true },
              { label: toolBreadcrumbLabel }
          ];

    return (
        <PageContainer
            spacing="md"
            className="min-h-screen"
            breadcrumb={
                <PageBreadcrumb
                    backTo={workspaceUrl}
                    backTitle={
                        isRevisionesRoute
                            ? 'Volver a Revisiones por Pares'
                            : 'Volver al Workspace del Proyecto'
                    }
                    className="animate-fade-in"
                    items={breadcrumbItems}
                />
            }
        >
            <div className="border-b border-border-thin pb-4">
                <div className="pt-1">
                    <div className="flex items-center gap-2">
                        <span className="badge-vercel badge-vercel-neutral font-mono text-[10px] font-bold">
                            {code}
                        </span>
                        <span className="badge-vercel text-[10px] font-medium">{estado}</span>
                    </div>
                    <h1 className="text-xl md:text-2xl font-bold tracking-tight text-text-main mt-1">
                        {title}
                    </h1>
                </div>
            </div>

            {projectUuid && (
                <div className="animate-fade-in">
                    {children({
                        projectUuid,
                        project,
                        projectTitle: project?.titulo || project?.title || '',
                        modalidad:
                            project?.modalidad ||
                            (isInnovacionRoute ? 'INNOVACION' : 'INVESTIGACION'),
                        modalidadEquipo:
                            project?.modalidadEquipo ||
                            project?.modalidad_equipo ||
                            (project?.idGrupo || project?.id_grupo ? 'GRUPO' : 'INDIVIDUAL'),
                        grupoInvestigacion:
                            project?.grupoInvestigacionNombre || project?.grupoInvestigacion,
                        directorNombre: isRevisionesRoute
                            ? ''
                            : project?.directorNombre || project?.director_nombre || '',
                        isRevisionesRoute
                    })}
                </div>
            )}
        </PageContainer>
    );
};
