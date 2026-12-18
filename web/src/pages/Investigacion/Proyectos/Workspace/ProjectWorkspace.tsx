// ══════════════════════════════════════════════════════════════════════════════
// DIITRA ARCHITECTURE NOTE: DIRECTRIZ DE EXTENSIBILIDAD DE TRABAJO (DECISIÓN DE DISEÑO)
// ══════════════════════════════════════════════════════════════════════════════
//
// 1. ESTABILIDAD DEL WORKSPACE CORE:
//    - Este componente (ProjectWorkspace) es un orquestador desacoplado ultraliviano.
//    - Lógica de estado delegada a Custom Hooks de Orquestación (useProjectCore, useProjectTeam,
//      useResearchProducts, usePreproposalState).
//    - Paneles extensos desacoplados en subcomponentes dedicados (PreproposalAdminView, PreproposalAuthorView).
//
// ══════════════════════════════════════════════════════════════════════════════

import React, { useEffect, useCallback, useRef } from 'react';
import { Shield } from 'lucide-react';
import api from '../../../../api/axios_config';
import { useNotifications } from '../../../../api/NotificationsContext';
import { FullscreenLoader } from '../../../../components/Common/FullscreenLoader';
import DocumentEditor from '../Wizard/DocumentEditor';

// Hooks de Orquestación
import { useProjectCore } from './hooks/useProjectCore';
import { usePreproposalState } from './hooks/usePreproposalState';
import { useProjectPreferences } from '../hooks/useProjectPreferences';

// Subcomponentes Desacoplados
import WorkspaceHeader from './components/WorkspaceHeader';
import { PageContainer } from '../../../../components/Common/PageContainer';
import WorkspaceTitle from './components/WorkspaceTitle';
import CacesWorkflow from './components/CacesWorkflow';
import InnovationWorkflow from './components/InnovationWorkflow';
import WorkspaceSidebar from './components/WorkspaceSidebar';
import { PreproposalAdminView } from './components/PreproposalAdminView';
import { PreproposalAuthorView } from './components/PreproposalAuthorView';

export const ProjectWorkspace: React.FC = () => {
    const { addToast } = useNotifications();

    const core = useProjectCore();
    const {
        templateCode,
        user,
        isAdmin,
        navigate,
        urlPrefix,
        activeDocument,
        setActiveDocument,
        isSidebarCollapsed,
        currentProject,
        projectDocuments,
        isLoading,
        resolvedProjectUuid,
        subDocumentUuids,
        resolvingDocument,
        isUnauthorized,
        isNotFound,
        assignedRevisionUuid,
        assignedRevisionStatus,
        iniciandoEjecucion,
        isPublishingDSpace,
        setIsPublishingDSpace,
        isPreproposalState,
        fetchProject,
        resolveDocumentInstance,
        handleIniciarEjecucion
    } = core;



    const preproposal = usePreproposalState(
        currentProject,
        resolvedProjectUuid,
        fetchProject
    );

    const { touchProject } = useProjectPreferences();

    useEffect(() => {
        if (currentProject?.uuid) {
            touchProject(
                currentProject.uuid,
                currentProject.titulo,
                currentProject.codigo_institucional || (currentProject as any).codigo
            );
        }
    }, [currentProject?.uuid, currentProject?.titulo, (currentProject as any)?.codigo_institucional, touchProject]);

    const editorUuid = activeDocument ? subDocumentUuids[activeDocument] : undefined;
    const preloadedData = React.useMemo(() => ({
        Uuid: editorUuid,
        investigadores: currentProject?.investigadores || [],
        Investigadores: currentProject?.investigadores || []
    }), [editorUuid, currentProject?.investigadores]);

    // ── Sincronización Silenciosa y Throttling Enterprise (10/10) ──
    const FOCUS_THROTTLE_MS = 15000; // Cooldown mínimo de 15s entre revalidaciones por foco/visibilidad
    const lastSyncTimestampRef = useRef<number>(0);
    const isSyncingRef = useRef<boolean>(false);

    // Contenedor mutable para evitar recrear listeners en cada render
    const syncCallbacksRef = useRef({
        fetchProject,
        fetchTrazabilidad: preproposal.fetchTrazabilidad
    });

    useEffect(() => {
        syncCallbacksRef.current = {
            fetchProject,
            fetchTrazabilidad: preproposal.fetchTrazabilidad
        };
    });

    const triggerSync = useCallback(async (isSilent = true) => {
        if (isSyncingRef.current) return;
        isSyncingRef.current = true;
        lastSyncTimestampRef.current = Date.now();

        try {
            const { fetchProject: doFetchProject, fetchTrazabilidad: doFetchTrazabilidad } = syncCallbacksRef.current;
            await Promise.allSettled([
                doFetchProject(),
                doFetchTrazabilidad(isSilent)
            ]);
        } finally {
            isSyncingRef.current = false;
        }
    }, []);

    // Carga inicial o cuando cambia el documento activo/uuid
    const lastSyncedDocRef = useRef<string | null>(null);
    const lastSyncedProjectUuidRef = useRef<string | null>(null);

    useEffect(() => {
        if (!resolvedProjectUuid) return;

        // Evitar re-sincronizaciones masivas de todo el proyecto si ya se sincronizó este documento y proyecto
        if (
            lastSyncedDocRef.current === activeDocument && 
            lastSyncedProjectUuidRef.current === resolvedProjectUuid
        ) {
            return;
        }

        lastSyncedDocRef.current = activeDocument;
        lastSyncedProjectUuidRef.current = resolvedProjectUuid;
        triggerSync(false);
    }, [resolvedProjectUuid, activeDocument, triggerSync]);

    // Registro atómico de listeners nativos (se suscribe una sola vez al montar)
    useEffect(() => {
        // Evento explícito de DIITRA (tras guardar, firmar o revertir) -> Inmediato sin cooldown
        const onCustomEvent = () => {
            triggerSync(false);
        };

        // Eventos del navegador (enfoque de ventana o cambio de pestaña) -> Throttled a 15s
        const onWindowFocusOrVisible = () => {
            if (document.visibilityState !== 'visible') return;
            const now = Date.now();
            if (now - lastSyncTimestampRef.current >= FOCUS_THROTTLE_MS) {
                triggerSync(true);
            }
        };

        window.addEventListener('diitra-projects-changed', onCustomEvent);
        window.addEventListener('diitra-project-team-updated', onCustomEvent);
        window.addEventListener('focus', onWindowFocusOrVisible);
        document.addEventListener('visibilitychange', onWindowFocusOrVisible);

        return () => {
            window.removeEventListener('diitra-projects-changed', onCustomEvent);
            window.removeEventListener('diitra-project-team-updated', onCustomEvent);
            window.removeEventListener('focus', onWindowFocusOrVisible);
            document.removeEventListener('visibilitychange', onWindowFocusOrVisible);
        };
    }, [triggerSync]);

    // Polling en segundo plano cuando el proyecto está en un estado pendiente de revisión
    useEffect(() => {
        if (!currentProject?.status) return;

        const isPendingState = ['Enviado', 'Prepropuesta', 'Prepropuesta Rechazada', 'En Revisión', 'En Corrección'].includes(currentProject.status);
        if (!isPendingState) return;

        const intervalId = setInterval(() => {
            if (document.visibilityState === 'visible') {
                const now = Date.now();
                if (now - lastSyncTimestampRef.current >= FOCUS_THROTTLE_MS) {
                    triggerSync(true);
                }
            }
        }, 15000); // Polling suave cada 15s

        return () => clearInterval(intervalId);
    }, [currentProject?.status, triggerSync]);

    if (isLoading || !resolvedProjectUuid) {
        return <FullscreenLoader message="Cargando proyecto..." />;
    }

    if (isNotFound) {
        return (
            <div className="flex-1 bg-bg-deep flex items-center justify-center min-h-[60vh] p-6 text-center">
                <div className="bento-card static p-8 max-w-md w-full flex flex-col items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-error/10 flex items-center justify-center text-error">
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <h3 className="text-sm font-semibold text-text-main uppercase tracking-widest">Proyecto no encontrado</h3>
                    <p className="text-xs text-text-dim leading-relaxed">
                        El proyecto solicitado no existe o ha sido eliminado del sistema.
                    </p>
                    <button onClick={() => navigate(urlPrefix)} className="btn-vercel-primary text-xs w-full justify-center">
                        Volver a Proyectos
                    </button>
                </div>
            </div>
        );
    }

    if (isUnauthorized) {
        return (
            <div className="flex-1 bg-bg-deep flex items-center justify-center min-h-[60vh] p-6 text-center">
                <div className="bento-card static p-8 max-w-md w-full flex flex-col items-center gap-4">
                    <Shield size={48} className="text-error" />
                    <h3 className="text-sm font-semibold text-text-main uppercase tracking-widest">Acceso Restringido</h3>
                    <p className="text-xs text-text-dim leading-relaxed">
                        No tienes permisos para visualizar ni participar en este proyecto de investigación colaborativo.
                    </p>
                    <button onClick={() => navigate(urlPrefix)} className="btn-vercel-primary text-xs w-full justify-center">
                        Volver a Proyectos
                    </button>
                </div>
            </div>
        );
    }

    const handleCloseEditor = () => {
        setActiveDocument(null);
        triggerSync(false);
    };

    if (activeDocument) {
        const editorUuid = subDocumentUuids[activeDocument];

        if (!editorUuid) {
            return <FullscreenLoader message="Resolviendo documento..." />;
        }

        let isReadOnly = false;
        let readOnlyReason: 'state' | 'membership' | 'review' = 'state';

        if (activeDocument === 'PROTOCOLO_INVESTIGACION' || activeDocument === 'PROTOCOLO_PEER_REVIEW') {
            isReadOnly = !currentProject.puedeEditar;
            readOnlyReason = (currentProject.status !== 'Borrador' && currentProject.status !== 'En Corrección') ? 'state' : 'membership';
        } else if (activeDocument === 'PLAN_APRENDIZAJE') {
            const isTeamMember = currentProject.puedeEditar || currentProject.esParticipante || isAdmin;
            isReadOnly = !isTeamMember || currentProject.status === 'Finalizado';
            readOnlyReason = !isTeamMember ? 'membership' : 'state';
        } else if (activeDocument === 'EVALUACION_PLAN_APRENDIZAJE') {
            isReadOnly = !isAdmin;
            readOnlyReason = !isAdmin ? 'membership' : 'state';
        } else if (activeDocument === 'RUBRICA_EVALUACION') {
            isReadOnly = true;
            readOnlyReason = 'review';
        } else if (activeDocument === 'INFORME_AVANCE') {
            isReadOnly = currentProject.status === 'Finalizado';
            readOnlyReason = 'state';
        } else if (activeDocument === 'INFORME_FINAL_INVESTIGACION') {
            isReadOnly = currentProject.status !== 'En Ejecución' && currentProject.status !== 'Aprobado';
            readOnlyReason = 'state';
        } else if (activeDocument === 'OFICIO_APROBACION') {
            isReadOnly = !isAdmin;
            readOnlyReason = !isAdmin ? 'membership' : 'state';
        } else {
            isReadOnly = currentProject.status === 'Finalizado';
            readOnlyReason = 'state';
        }

        const canSignDocument = (activeDocument === 'OFICIO_APROBACION' || activeDocument === 'EVALUACION_PLAN_APRENDIZAJE')
            ? isAdmin
            : (activeDocument === 'PLAN_APRENDIZAJE' ? (currentProject.puedeFirmar || isAdmin) : currentProject.puedeFirmar);

        return (
            <DocumentEditor
                templateCode={activeDocument}
                initialData={preloadedData}
                entityUuid={resolvedProjectUuid || undefined}
                onClose={handleCloseEditor}
                readOnly={isReadOnly}
                readOnlyReason={readOnlyReason}
                projectStatus={currentProject.status}
                canSign={canSignDocument}
            />
        );
    }

    if (isPreproposalState) {
        if (isAdmin) {
            return (
                <PreproposalAdminView
                    currentProject={currentProject}
                    isSidebarCollapsed={isSidebarCollapsed}
                    urlPrefix={urlPrefix}
                    templateCode={templateCode}
                    feedbackMode={preproposal.feedbackMode}
                    setFeedbackMode={preproposal.setFeedbackMode}
                    activeSectionTab={preproposal.activeSectionTab}
                    setActiveSectionTab={preproposal.setActiveSectionTab}
                    adminObservation={preproposal.adminObservation}
                    setAdminObservation={preproposal.setAdminObservation}
                    sectionObservations={preproposal.sectionObservations}
                    setSectionObservations={preproposal.setSectionObservations}
                    isSubmittingAdminReview={preproposal.isSubmittingAdminReview}
                    handleAdminAprobarPrepropuesta={preproposal.handleAdminAprobarPrepropuesta}
                    handleAdminDevolverPrepropuesta={preproposal.handleAdminDevolverPrepropuesta}
                    trazabilidad={preproposal.trazabilidad}
                    isLoadingTrazabilidad={preproposal.isLoadingTrazabilidad}
                    adminReviewDraft={preproposal.adminReviewDraft}
                />
            );
        }

        return (
            <PreproposalAuthorView
                currentProject={currentProject}
                isSidebarCollapsed={isSidebarCollapsed}
                urlPrefix={urlPrefix}
                templateCode={templateCode}
                editTitulo={preproposal.editTitulo}
                setEditTitulo={preproposal.setEditTitulo}
                editDescripcion={preproposal.editDescripcion}
                setEditDescripcion={preproposal.setEditDescripcion}
                editPresupuesto={preproposal.editPresupuesto}
                setEditPresupuesto={preproposal.setEditPresupuesto}
                docenteCarreras={preproposal.docenteCarreras}
                editIdCarrera={preproposal.editIdCarrera}
                setEditIdCarrera={preproposal.setEditIdCarrera}
                isSavingPreproposal={preproposal.isSavingPreproposal}
                handleGuardarYReenviar={preproposal.handleGuardarYReenviar}
                trazabilidad={preproposal.trazabilidad}
                isLoadingTrazabilidad={preproposal.isLoadingTrazabilidad}
                authorEditDraft={preproposal.authorEditDraft}
            />
        );
    }

    return (
        <PageContainer
            spacing="sm"
            className="w-full transition-colors duration-300"
            innerClassName="animate-fade-up"
        >
                <WorkspaceHeader
                    currentProject={currentProject}
                    isSidebarCollapsed={isSidebarCollapsed}
                    isPublishingDSpace={isPublishingDSpace}
                    urlPrefix={urlPrefix}
                    templateCode={templateCode}
                    onExportCaces={async () => {
                        try {
                            const response = await api.get(`/projects/${currentProject.uuid}/export-caces`, { responseType: 'blob' });
                            const url = window.URL.createObjectURL(new Blob([response.data]));
                            const link = document.createElement('a');
                            link.href = url;
                            link.setAttribute('download', `CACES_METADATA_${currentProject.id}.csv`);
                            document.body.appendChild(link);
                            link.click();
                            link.remove();
                            addToast("Exportación CACES", "Metadatos CACES exportados con éxito.", "success");
                        } catch (err) {
                            console.error("[DIITRA] Error al exportar metadatos CACES", err);
                            addToast("Error de Exportación", "No se pudo realizar la exportación de metadatos CACES", "error");
                        }
                    }}
                    onPublishDSpace={async () => {
                        try {
                            setIsPublishingDSpace(true);
                            const res = await api.post(`/projects/${currentProject.uuid}/publish-dspace`);
                            addToast("Publicación en DSpace", `¡Proyecto publicado con éxito en DSpace! URI: ${res.data.uri}`, "success");
                        } catch (err: any) {
                            console.error("[DIITRA] Error al publicar en DSpace", err);
                            const errMsg = err.response?.data?.error || "No se pudo realizar la publicación en DSpace";
                            addToast("Error de Publicación", errMsg, "error");
                        } finally {
                            setIsPublishingDSpace(false);
                        }
                    }}
                />

                <WorkspaceTitle
                    currentProject={currentProject}
                    user={user}
                    templateCode={templateCode}
                    setActiveDocument={setActiveDocument}
                />

                    <div className="flex flex-col lg:grid lg:grid-cols-[1fr_300px] gap-4 lg:items-start">
                        <div className="flex flex-col gap-3">
                            {currentProject?.modalidad === 'INNOVACION' ? (
                                <InnovationWorkflow
                                    currentProject={currentProject}
                                    projectDocuments={projectDocuments}
                                    templateCode={templateCode}
                                    isAdmin={isAdmin}
                                    resolvingDocument={resolvingDocument}
                                    urlPrefix={urlPrefix}
                                    resolvedProjectUuid={resolvedProjectUuid || ''}
                                    setActiveDocument={setActiveDocument}
                                    resolveDocumentInstance={resolveDocumentInstance}
                                    handleIniciarEjecucion={handleIniciarEjecucion}
                                    navigate={navigate}
                                />
                            ) : (
                                <CacesWorkflow
                                    currentProject={currentProject}
                                    projectDocuments={projectDocuments}
                                    templateCode={templateCode}
                                    assignedRevisionUuid={assignedRevisionUuid}
                                    assignedRevisionStatus={assignedRevisionStatus}
                                    isAdmin={isAdmin}
                                    iniciandoEjecucion={iniciandoEjecucion}
                                    resolvingDocument={resolvingDocument}
                                    urlPrefix={urlPrefix}
                                    resolvedProjectUuid={resolvedProjectUuid}
                                    setActiveDocument={setActiveDocument}
                                    resolveDocumentInstance={resolveDocumentInstance}
                                    handleIniciarEjecucion={handleIniciarEjecucion}
                                    navigate={navigate}
                                />
                            )}
                        </div>

                        <div className="lg:sticky lg:top-0 flex flex-col gap-3">
                            <WorkspaceSidebar
                                currentProject={currentProject}
                                projectDocuments={projectDocuments}
                                resolvedProjectUuid={resolvedProjectUuid}
                                setActiveDocument={setActiveDocument}
                                isAdmin={isAdmin}
                            />
                        </div>
                    </div>
        </PageContainer>
        );
};

export default ProjectWorkspace;
