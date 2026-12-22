import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../../../api/axios_config';
import { useAuth } from '../../../../../api/AuthContext';
import { useNotifications } from '../../../../../api/NotificationsContext';
import type { Group, ResearchLine, Domain, Career, ConfirmDialogState } from '../types';
import { useGroupsReview } from './useGroupsReview';
import { useExternalDraft, type DraftMeta } from '../../../../../core/drafts';
import { fetchCatalog } from '../../../../../core/catalogs';

export function useGroupsPage() {
    const { user, isAdminView, isEstudiante } = useAuth();
    const { addToast } = useNotifications();
    const canManageAllGroups = Boolean(isAdminView);
    const [searchParams, setSearchParams] = useSearchParams();
    const openUuid = searchParams.get('open');

    const [groups, setGroups] = useState<Group[]>([]);
    const [lines, setLines] = useState<ResearchLine[]>([]);
    const [dominios, setDominios] = useState<Domain[]>([]);
    const [carreras, setCarreras] = useState<Career[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [viewMode, setViewMode] = useState<'all' | 'my'>('my');

    useEffect(() => {
        if (!canManageAllGroups && viewMode !== 'my') {
            setViewMode('my');
        }
    }, [canManageAllGroups, viewMode]);

    // Drawer / Modal states for creation and edit
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [restoreGroupDraftOnOpen, setRestoreGroupDraftOnOpen] = useState(false);
    const [isReadOnly, setIsReadOnly] = useState(false);
    const [editingGroup, setEditingGroup] = useState<Group | null>(null);

    // Draft state (centralizado vía core/drafts)
    const {
        drafts: groupDrafts,
        discardDraft: discardExternalGroupDraft,
        discardAll: discardAllGroupDrafts,
        refresh: refreshDraftMetadata,
    } = useExternalDraft('group:', !isEstudiante);

    // Detail drawer state
    const [detailGroup, setDetailGroup] = useState<Group | null>(null);
    const [detailGroupIsEditing, setDetailGroupIsEditing] = useState(false);
    const [lastActiveGroupId, setLastActiveGroupId] = useState<string | null>(null);
    const lastOpenedUuidRef = useRef<string | null>(null);

    // Confirmation dialog state
    const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: () => { },
        type: 'warning'
    });

    // Carga de catálogos estáticos (una sola vez al montar)
    useEffect(() => {
        let isMounted = true;
        const loadCatalogs = async () => {
            try {
                const [linesData, dominiosData, carrerasData] = await Promise.all([
                    fetchCatalog<ResearchLine[]>('lineas'),
                    fetchCatalog<Domain[]>('dominios'),
                    fetchCatalog<Career[]>('carreras')
                ]);
                if (isMounted) {
                    setLines(linesData || []);
                    setDominios(dominiosData || []);
                    setCarreras(carrerasData || []);
                }
            } catch (err) {
                console.error("Error fetching static catalogs:", err);
            }
        };
        loadCatalogs();
        return () => { isMounted = false; };
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const groupsRes = await api.get(`/Groups?search=${encodeURIComponent(search)}`);
            setGroups(groupsRes.data || []);

            if (detailGroup) {
                const updated = (groupsRes.data || []).find((g: Group) => g.uuid === detailGroup.uuid);
                if (updated) {
                    setDetailGroup(prev => prev ? { ...prev, ...updated } : updated);
                }
            }
        } catch (err) {
            console.error("Error fetching groups data:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [search]);

    // Deep-link handling from notifications, emails, or CommandPalette: ?open=GROUP_UUID
    useEffect(() => {
        if (!openUuid || loading) return;
        if (openUuid === lastOpenedUuidRef.current) return;
        lastOpenedUuidRef.current = openUuid;
        let cancelled = false;

        const clearOpenParam = () => {
            setSearchParams(prev => {
                const next = new URLSearchParams(prev);
                next.delete('open');
                return next;
            });
        };

        const openFromDeepLink = async () => {
            const target = groups.find(g => g.uuid === openUuid);
            if (target) {
                if (cancelled) return;
                setDetailGroup(target);
                setSearch(target.nombre);
                setLastActiveGroupId(null);
                clearOpenParam();
                return;
            }

            try {
                const res = await api.get(`/Groups/${openUuid}`);
                if (cancelled) return;
                setDetailGroup(res.data);
                setSearch(res.data.nombre);
                setLastActiveGroupId(null);
                clearOpenParam();
            } catch (err) {
                if (cancelled) return;
                console.error('No se pudo abrir el grupo desde el enlace:', openUuid, err);
            }
        };

        openFromDeepLink();
        return () => {
            cancelled = true;
            lastOpenedUuidRef.current = null;
        };
    }, [openUuid, groups, loading, setSearchParams]);

    const handleCloseGroupDetail = () => {
        if (detailGroup) {
            setLastActiveGroupId(detailGroup.uuid);
        }
        setDetailGroup(null);
        setDetailGroupIsEditing(false);
        setRestoreGroupDraftOnOpen(false);
    };

    const handleRestoreDraft = async (draft: DraftMeta) => {
        if (draft.actionType !== 'edit') {
            setEditingGroup(null);
            setIsReadOnly(false);
            setRestoreGroupDraftOnOpen(true);
            setIsModalOpen(true);
            return;
        }

        const targetUuid = draft.entityId || draft.draftId.replace('group:edit:', '');
        if (!targetUuid) return;

        const group = groups.find(g => g.uuid === targetUuid);
        if (group) {
            setRestoreGroupDraftOnOpen(true);
            setDetailGroup(group);
            setDetailGroupIsEditing(true);
            setLastActiveGroupId(null);
            return;
        }

        try {
            const res = await api.get(`/Groups/${targetUuid}`);
            if (res.data) {
                setRestoreGroupDraftOnOpen(true);
                setDetailGroup(res.data);
                setDetailGroupIsEditing(true);
                setLastActiveGroupId(null);
                return;
            }
        } catch (err) {
            console.error('Error al cargar grupo desde borrador:', err);
        }

        addToast(
            'Grupo no disponible',
            'No se pudo encontrar el grupo original. Es posible que haya sido eliminado o no tenga permisos.',
            'warning'
        );
    };

    const handleDiscardDraft = (draftId?: string) => {
        discardExternalGroupDraft(draftId);
    };

    const handleDiscardAllDrafts = () => {
        discardAllGroupDrafts();
    };

    const handleOpenModal = (group?: Group, readOnly = false) => {
        if (isEstudiante && !readOnly && !group) return;
        setRestoreGroupDraftOnOpen(false);
        setIsReadOnly(readOnly);
        setEditingGroup(group || null);
        setIsModalOpen(true);
    };

    const handleDelete = (uuid: string, name: string) => {
        if (isEstudiante) return;
        const title = canManageAllGroups ? 'Desactivar Grupo' : 'Eliminar Propuesta';
        const confirmMsg = canManageAllGroups
            ? `¿Está seguro de desactivar el grupo "${name}"?`
            : `¿Está seguro de eliminar su propuesta de grupo "${name}"? Se enviará a la papelera de reciclaje y se conservará por 30 días antes de eliminarse de forma automática y definitiva.`;

        setConfirmDialog({
            isOpen: true,
            title,
            message: confirmMsg,
            type: 'danger',
            onConfirm: async () => {
                try {
                    await api.delete(`/Groups/${uuid}`);
                    fetchData();
                    if (canManageAllGroups) {
                        addToast(
                            'Grupo Desactivado',
                            `El grupo "${name}" ha sido desactivado.`,
                            'success',
                            undefined,
                            async () => {
                                try {
                                    await api.patch(`/Groups/${uuid}/reactivate`);
                                    addToast('Acción Revertida', `El grupo "${name}" ha sido reactivado con éxito.`, 'success');
                                    await fetchData();
                                } catch (err: unknown) {
                                    console.error('[Undo Deactivate Group] Failed:', err);
                                    const errMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
                                        || 'No se pudo reactivar el grupo.';
                                    addToast('Error al Reactivar', errMsg, 'error');
                                }
                            }
                        );
                    } else {
                        addToast(
                            'Propuesta Eliminada',
                            `El grupo "${name}" se envió a la papelera de reciclaje.`,
                            'success',
                            undefined,
                            async () => {
                                try {
                                    await api.post(`/recyclebin/restore/group/${uuid}`);
                                    addToast('Acción Revertida', `El grupo "${name}" ha sido restaurado con éxito.`, 'success');
                                    await fetchData();
                                } catch (err: unknown) {
                                    console.error('[Undo Delete Group] Failed:', err);
                                    const errMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
                                        || 'No se pudo restaurar el grupo.';
                                    addToast('Error al Restaurar', errMsg, 'error');
                                }
                            }
                        );
                    }
                } catch (error: unknown) {
                    console.error('Error deactivating/deleting group:', error);
                    const errMsg = (error as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message
                        || (error as { message?: string })?.message
                        || 'No se pudo procesar la acción.';
                    addToast('Error al Eliminar', errMsg, 'error');
                }
            }
        });
    };

    const review = useGroupsReview({
        fetchData,
        setConfirmDialog,
        setDetailGroup
    });

    return {
        user,
        isAdmin: canManageAllGroups,
        canManageAllGroups,
        groups,
        lines,
        dominios,
        carreras,
        loading,
        search,
        setSearch,
        viewMode,
        setViewMode,
        isModalOpen,
        setIsModalOpen,
        restoreGroupDraftOnOpen,
        setRestoreGroupDraftOnOpen,
        isReadOnly,
        editingGroup,
        handleOpenModal,
        groupDrafts,
        refreshDraftMetadata,
        handleRestoreDraft,
        handleDiscardDraft,
        handleDiscardAllDrafts,
        detailGroup,
        setDetailGroup,
        detailGroupIsEditing,
        setDetailGroupIsEditing,
        lastActiveGroupId,
        setLastActiveGroupId,
        handleCloseGroupDetail,
        handleDelete,
        confirmDialog,
        setConfirmDialog,
        fetchData,
        review
    };
}
