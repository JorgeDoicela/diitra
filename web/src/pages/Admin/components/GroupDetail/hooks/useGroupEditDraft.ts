import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api from '../../../../../api/axios_config';
import { useFormDraft } from '../../../../../core/drafts';
import type { Group } from '../useGroupDetail';

interface GroupEditFormState {
    nombre: string;
    siglas: string;
    tipo_grupo: string;
    id_dominio: string;
    id_profesor_coordinador: string;
    objetivo_general: string;
    mision: string;
    vision: string;
    resolucion_aprobacion: string;
    fecha_creacion: string;
    categoria_consolidacion: string;
    lineas_ids: number[];
    carreras_ids: number[];
    link_whatsapp: string;
    telefono_coordinador: string;
}

interface GroupEditDraftPayload {
    formData: GroupEditFormState;
    selectedCoordName: string;
}

interface UseGroupEditDraftProps {
    isOpen: boolean;
    detailGroup: Group | null;
    isEditingInitial?: boolean;
    restoreDraftOnOpen?: boolean;
    fetchData?: () => void;
    refreshGroupDetail: () => Promise<void>;
    onClose: () => void;
    confirm: (options: any) => Promise<boolean>;
    setIsFieldModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
    setActiveFieldKey: React.Dispatch<React.SetStateAction<string | null>>;
}

const buildFormFromGroup = (group: Group | null): GroupEditFormState => ({
    nombre: group?.nombre || '',
    siglas: group?.siglas || '',
    tipo_grupo: group?.tipo_grupo || 'Investigación',
    id_dominio: group?.id_dominio ? group.id_dominio.toString() : '',
    id_profesor_coordinador: group?.id_profesor_coordinador || '',
    objetivo_general: group?.objetivo_general || '',
    mision: group?.mision || '',
    vision: group?.vision || '',
    resolucion_aprobacion: group?.resolucion_aprobacion || '',
    fecha_creacion: group?.fecha_creacion ? group.fecha_creacion.split('T')[0] : '',
    categoria_consolidacion: group?.categoria_consolidacion || 'En Formación',
    lineas_ids: group?.lineas_ids || [],
    carreras_ids: group?.carreras_ids || [],
    link_whatsapp: group?.link_whatsapp || '',
    telefono_coordinador: group?.telefono_coordinador || '',
});

const isValidGroupEditDraft = (raw: unknown): raw is GroupEditDraftPayload => {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    return Boolean(obj.formData && typeof obj.formData === 'object');
};

export const useGroupEditDraft = ({
    isOpen,
    detailGroup,
    restoreDraftOnOpen = false,
    fetchData,
    refreshGroupDetail,
    onClose,
    confirm,
    setIsFieldModalOpen,
    setActiveFieldKey,
}: UseGroupEditDraftProps) => {
    const [isEditing, setIsEditing] = useState(false);
    const [savingInline, setSavingInline] = useState(false);

    const [editFormData, setEditFormData] = useState<GroupEditFormState>(() =>
        buildFormFromGroup(detailGroup)
    );
    const [selectedCoordName, setSelectedCoordName] = useState(detailGroup?.nombre_coordinador || '');

    const baseline = useMemo<GroupEditDraftPayload>(
        () => ({
            formData: buildFormFromGroup(detailGroup),
            selectedCoordName: detailGroup?.nombre_coordinador || '',
        }),
        [detailGroup]
    );

    const currentPayload = useMemo<GroupEditDraftPayload>(
        () => ({
            formData: editFormData,
            selectedCoordName,
        }),
        [editFormData, selectedCoordName]
    );

    const initializedEditUuidRef = useRef<string | null>(null);

    const resetToOfficial = useCallback(() => {
        setEditFormData(buildFormFromGroup(detailGroup));
        setSelectedCoordName(detailGroup?.nombre_coordinador || '');
    }, [detailGroup]);

    useEffect(() => {
        if (!isOpen || !isEditing || !detailGroup?.uuid) {
            initializedEditUuidRef.current = null;
            return;
        }
        // Solo reinicializar al entrar a editar un UUID nuevo para evitar que refreshGroupDetail() sobrescriba borradores restaurados
        if (initializedEditUuidRef.current !== detailGroup.uuid) {
            initializedEditUuidRef.current = detailGroup.uuid;
            resetToOfficial();
        }
    }, [isOpen, isEditing, detailGroup?.uuid, resetToOfficial]);

    const compareChanges = useCallback(
        (cur: GroupEditDraftPayload, base: GroupEditDraftPayload): boolean => {
            const a = cur.formData;
            const b = base.formData;
            const sameLines =
                JSON.stringify(a.lineas_ids.slice().sort()) ===
                JSON.stringify(b.lineas_ids.slice().sort());
            const sameCareers =
                JSON.stringify(a.carreras_ids.slice().sort()) ===
                JSON.stringify(b.carreras_ids.slice().sort());
            return (
                a.nombre !== b.nombre ||
                a.siglas !== b.siglas ||
                a.tipo_grupo !== b.tipo_grupo ||
                a.id_dominio !== b.id_dominio ||
                a.id_profesor_coordinador !== b.id_profesor_coordinador ||
                a.objetivo_general !== b.objetivo_general ||
                a.mision !== b.mision ||
                a.vision !== b.vision ||
                a.resolucion_aprobacion !== b.resolucion_aprobacion ||
                a.fecha_creacion !== b.fecha_creacion ||
                a.categoria_consolidacion !== b.categoria_consolidacion ||
                !sameLines ||
                !sameCareers ||
                a.link_whatsapp !== b.link_whatsapp ||
                a.telefono_coordinador !== b.telefono_coordinador
            );
        },
        []
    );

    const handleRestore = useCallback((parsed: GroupEditDraftPayload) => {
        setEditFormData(parsed.formData);
        setSelectedCoordName(parsed.selectedCoordName || '');
    }, []);

    const editDraft = useFormDraft<GroupEditDraftPayload>({
        draftId: detailGroup?.uuid ? `group:edit:${detailGroup.uuid}` : null,
        data: currentPayload,
        baseline,
        enabled: Boolean(isOpen && isEditing && detailGroup?.uuid),
        mode: 'prompt',
        restoreOnOpen: restoreDraftOnOpen,
        actionType: 'edit',
        entityId: detailGroup?.uuid,
        validate: isValidGroupEditDraft,
        isDirty: compareChanges,
        getLabel: d => d.formData.nombre.trim() || detailGroup?.nombre || 'Borrador sin nombre',
        onRestore: handleRestore,
        onReset: resetToOfficial,
    });
    const { isRestored: isDraftRestored, discard, clear } = editDraft;

    const clearDraft = useCallback(() => {
        discard();
    }, [discard]);

    const toggleLine = (lineId: number) => {
        setEditFormData(prev => {
            const linesList = prev.lineas_ids.includes(lineId)
                ? prev.lineas_ids.filter(id => id !== lineId)
                : [...prev.lineas_ids, lineId];
            return { ...prev, lineas_ids: linesList };
        });
    };

    const hasChangesFromDb = () => {
        if (!detailGroup) return false;
        return compareChanges(currentPayload, baseline);
    };

    const handleCloseAttempt = async (action: 'cancel-edit' | 'close-drawer') => {
        if (isEditing && hasChangesFromDb()) {
            const hasConfirmed = await confirm({
                title: 'Salir de la Edición',
                message: 'Tiene cambios sin guardar. Su borrador local se conservará si cierra el panel, o puede descartarlo al cancelar.',
                variant: 'warning',
                confirmText: 'Salir',
                cancelText: 'Permanecer',
            });
            if (!hasConfirmed) return;
        }

        if (action === 'cancel-edit') {
            setIsEditing(false);
            resetToOfficial();
        } else if (action === 'close-drawer') {
            onClose();
            setIsFieldModalOpen(false);
            setActiveFieldKey(null);
        }
    };

    const handleSaveInlineChanges = async () => {
        if (!detailGroup?.uuid) return;

        if (!editFormData.nombre.trim()) {
            alert('El nombre de la propuesta de grupo es obligatorio.');
            return;
        }
        if (!editFormData.siglas.trim()) {
            alert('El acrónimo o siglas del grupo es obligatorio.');
            return;
        }
        if (!editFormData.id_dominio) {
            alert('Debe seleccionar un dominio académico para el grupo.');
            return;
        }
        if (editFormData.lineas_ids.length === 0) {
            alert('Debe seleccionar al menos una línea de investigación vinculada.');
            return;
        }

        setSavingInline(true);
        try {
            const payload = {
                ...editFormData,
                id_profesor_coordinador: editFormData.id_profesor_coordinador || null,
                id_dominio: editFormData.id_dominio ? parseInt(editFormData.id_dominio) : null,
                miembros: [],
            };

            await api.put(`/Groups/${detailGroup.uuid}`, payload);
            clear();
            await refreshGroupDetail();
            setIsEditing(false);
            if (fetchData) {
                fetchData();
            }
        } catch (err: any) {
            console.error('Error al guardar cambios de grupo:', err);
            alert('No se pudieron guardar los cambios: ' + (err.response?.data?.message || err.message));
        } finally {
            setSavingInline(false);
        }
    };

    return {
        isEditing,
        setIsEditing,
        savingInline,
        isDraftRestored,
        editDraft,
        editFormData,
        setEditFormData,
        selectedCoordName,
        setSelectedCoordName,
        clearDraft,
        toggleLine,
        hasChangesFromDb,
        handleCloseAttempt,
        handleSaveInlineChanges,
    };
};
