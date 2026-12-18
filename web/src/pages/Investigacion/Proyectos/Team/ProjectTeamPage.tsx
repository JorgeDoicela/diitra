import React, { useState, useEffect } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { PageBreadcrumb } from '../../../../components/Common/PageBreadcrumb';
import { PageContainer } from '../../../../components/Common/PageContainer';
import api from '../../../../api/axios_config';
import { useAuth } from '../../../../api/AuthContext';
import { useProjectTeam } from '../Workspace/hooks/useProjectTeam';
import TeamManagement from '../Workspace/components/TeamManagement';
import DirectorTransferModal from '../Workspace/components/DirectorTransferModal';
import { GroupDetailDrawer } from '../../../Admin/components/GroupDetailDrawer';

export const ProjectTeamPage: React.FC = () => {
    const { projectUuid } = useParams<{ projectUuid: string }>();
    const location = useLocation();
    const { user, isAdminView } = useAuth();
    const isAdmin = isAdminView;

    const [project, setProject] = useState<any>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const isMisProyectos = location.pathname.includes('/mis-proyectos');
    const isInnovacionRoute = location.pathname.includes('/innovacion');
    const isInnovacion = isInnovacionRoute || String(project?.modalidad || '').toUpperCase().includes('INNOV');
    const templateCode = (project?.template_code || project?.templateCode || (isInnovacion ? 'PROTOCOLO_INNOVACION' : 'PROTOCOLO_INVESTIGACION')).toLowerCase().replace(/_/g, '-');

    const baseSection = isInnovacionRoute
        ? (isMisProyectos ? '/investigacion/mis-proyectos' : '/innovacion')
        : (isMisProyectos ? '/investigacion/mis-proyectos' : '/investigacion');

    const workspaceUrl = projectUuid
        ? `${isInnovacionRoute ? '/innovacion' : (isMisProyectos ? '/investigacion/mis-proyectos' : '/investigacion')}/workspace/${templateCode}/${projectUuid}`
        : baseSection;

    const team = useProjectTeam(
        project,
        setProject,
        projectUuid || null,
        loading,
        false
    );

    useEffect(() => {
        if (!projectUuid) return;
        const fetchProject = async () => {
            try {
                setLoading(true);
                setError(null);
                const res = await api.get(`/projects/${projectUuid}/detail`);
                const normalizedProject = res.data
                    ? {
                        ...res.data,
                        puedeEditar: res.data.puede_editar ?? res.data.puedeEditar ?? false,
                        puedeSolicitarCambioEquipo:
                            res.data.puede_solicitar_cambio_equipo ?? res.data.puedeSolicitarCambioEquipo ?? false,
                    }
                    : null;
                setProject(normalizedProject);
                team.populateTeamFromProject(res.data);
            } catch (err: any) {
                console.error('[ProjectTeamPage] Error fetching project:', err);
                setError(err.response?.data?.message || 'No se pudo cargar la información del proyecto.');
            } finally {
                setLoading(false);
            }
        };

        fetchProject();
    }, [projectUuid]);

    if (loading && !project) {
        return (
            <div className="flex-1 bg-bg-deep min-h-screen p-6 md:p-10 space-y-6 animate-pulse">
                <div className="h-6 bg-surface-hover/60 rounded w-1/4"></div>
                <div className="h-10 bg-surface-hover/40 rounded w-1/2"></div>
                <div className="h-96 bg-surface-hover/20 rounded-2xl"></div>
            </div>
        );
    }

    if (error && !project) {
        return (
            <div className="flex-1 bg-bg-deep min-h-screen flex items-center justify-center p-6 text-center">
                <div className="bento-card bg-surface p-8 max-w-md space-y-4 shadow-xl border border-border-thin">
                    <h3 className="text-red-500 font-bold text-base">Error al Cargar Equipo</h3>
                    <p className="text-xs text-text-dim">{error}</p>
                    <Link to={workspaceUrl} className="btn-vercel-primary text-xs py-2 px-4 inline-block no-underline">
                        Volver al Workspace
                    </Link>
                </div>
            </div>
        );
    }

    const title = project?.titulo || project?.title || (isInnovacion ? 'Proyecto de Innovación' : 'Proyecto de Investigación');
    const code = project?.codigo_institucional || project?.codigoInstitucional || project?.codigo || (projectUuid ? `#${projectUuid.slice(0, 8).toUpperCase()}` : '');
    const estado = project?.estado || 'En Ejecución';
    const rootLabel = isMisProyectos ? 'Mis Proyectos' : (isInnovacionRoute ? 'Innovación' : 'Investigación');

    return (
        <PageContainer
            spacing="md"
            className="min-h-screen"
            breadcrumb={
                <PageBreadcrumb
                    backTo={workspaceUrl}
                    backTitle="Volver al Workspace del Proyecto"
                    className="animate-fade-in"
                    items={[
                        { label: rootLabel, to: baseSection },
                        { label: `Proyecto ${code}`, to: workspaceUrl, mono: true },
                        { label: isInnovacion ? 'Equipo del Proyecto' : 'Equipo de Investigación' },
                    ]}
                />
            }
        >
            {/* Cabecera del Proyecto */}
            <div className="border-b border-border-thin pb-4">
                <div className="pt-1">
                    <div className="flex items-center gap-2">
                        <span className="badge-vercel badge-vercel-neutral font-mono text-[10px] font-bold">
                            {code}
                        </span>
                        <span className="badge-vercel text-[10px] font-medium">
                            {estado}
                        </span>
                    </div>
                    <h1 className="text-xl md:text-2xl font-bold tracking-tight text-text-main mt-1">
                        {title}
                    </h1>
                </div>
            </div>

            {/* Módulo Principal de Gestión de Equipo */}
            <div className="animate-fade-in max-w-7xl mx-auto">
                <TeamManagement
                    currentProject={project}
                    investigadores={team.investigadores}
                    tieneGrupo={team.tieneGrupo}
                    grupoInvestigacion={team.grupoInvestigacion}
                    approvedGroups={team.approvedGroups}
                    isSyncingGroupMembers={team.isSyncingGroupMembers}
                    isSavingTeam={team.isSavingTeam}
                    teamMessage={team.teamMessage}
                    teamChangeRequests={team.teamChangeRequests}
                    isLoadingTeamChangeRequests={team.isLoadingTeamChangeRequests}
                    isSubmittingTeamChangeRequest={team.isSubmittingTeamChangeRequest}
                    teamChangeForm={team.teamChangeForm}
                    setTeamChangeForm={team.setTeamChangeForm}
                    availableProfessors={team.availableProfessors}
                    setAvailableProfessors={team.setAvailableProfessors}
                    availableStudents={team.availableStudents}
                    setAvailableStudents={team.setAvailableStudents}
                    requestSearchQuery={team.requestSearchQuery}
                    setRequestSearchQuery={team.setRequestSearchQuery}
                    requestSearchResults={team.requestSearchResults}
                    isRequestSearching={team.isRequestSearching}
                    showRequestSearchResults={team.showRequestSearchResults}
                    setShowRequestSearchResults={team.setShowRequestSearchResults}
                    canReviewTeamChanges={team.canReviewTeamChanges}
                    isHistoryExpanded={team.isHistoryExpanded}
                    setIsHistoryExpanded={team.setIsHistoryExpanded}
                    isChangeRequestsExpanded={team.isChangeRequestsExpanded}
                    setIsChangeRequestsExpanded={team.setIsChangeRequestsExpanded}
                    modalidad={team.modalidadEquipo}
                    onSelectModalidad={team.handleSelectModalidad}
                    onToggleTieneGrupo={team.handleToggleTieneGrupo}
                    onSetGrupoInvestigacion={team.setGrupoInvestigacion}
                    onSaveTeam={team.handleSaveTeam}
                    onCreateTeamChangeRequest={team.handleCreateTeamChangeRequest}
                    onReviewTeamChangeRequest={team.handleReviewTeamChangeRequest}
                    onOpenTransferModal={team.handleOpenTransferModal}
                    onUpdateMember={team.handleUpdateMember}
                    onRemoveMember={team.handleRemoveMember}
                    onAddMember={team.handleAddMember}
                    onOpenGroupDetail={team.handleOpenGroupDetail}
                />
            </div>

            {/* Modal de Relevo / Traspaso de Director */}
            <DirectorTransferModal
                isOpen={team.showTransferModal}
                onClose={() => team.setShowTransferModal(false)}
                onSubmit={team.handleConfirmTransfer}
                transferDirector={team.transferDirector}
                transferSearchQuery={team.transferSearchQuery}
                setTransferSearchQuery={team.setTransferSearchQuery}
                showTransferSearchResults={team.showTransferSearchResults}
                setShowTransferSearchResults={team.setShowTransferSearchResults}
                transferSearchResults={team.transferSearchResults}
                isTransferSearching={team.isTransferSearching}
                newDirectorCedula={team.newDirectorCedula}
                setNewDirectorCedula={team.setNewDirectorCedula}
                transferMotivo={team.transferMotivo}
                setTransferMotivo={team.setTransferMotivo}
                transferDescripcion={team.transferDescripcion}
                setTransferDescripcion={team.setTransferDescripcion}
                isTransferring={team.isTransferring}
                investigadores={team.investigadores}
            />

            {/* Drawer de Detalle de Grupo Formal de Investigación */}
            <GroupDetailDrawer
                isOpen={team.isGroupDetailOpen}
                onClose={team.handleCloseGroupDetail}
                detailGroup={team.detailGroup}
                setDetailGroup={team.setDetailGroup}
                isAdmin={isAdmin}
                user={user}
                dominios={team.dominios}
                carreras={team.carreras}
                lines={team.lines}
                formatCareerName={team.formatCareerName}
                handleOpenReview={() => { }}
            />
        </PageContainer>
    );
};

export default ProjectTeamPage;
