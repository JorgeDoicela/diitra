import { useMemo, useCallback, useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useFormDraft } from '../../../../../core/drafts';
import type { GroupFormData, GroupMember } from '../types';

const getInitialFormData = (): GroupFormData => ({
    nombre: '',
    siglas: '',
    tipo_grupo: 'Investigación',
    id_dominio: '',
    id_profesor_coordinador: '',
    objetivo_general: '',
    mision: '',
    vision: '',
    resolucion_aprobacion: '',
    fecha_creacion: new Date().toISOString().split('T')[0],
    categoria_consolidacion: 'En Formación',
    lineas_ids: [],
    carreras_ids: [],
    link_whatsapp: '',
    telefono_coordinador: '',
});

interface GroupNewDraftPayload {
    formData: GroupFormData;
    selectedCoordName: string;
    selectedCoordCareer: string;
    groupMembers: GroupMember[];
}

interface UseGroupFormDraftProps {
    isOpen: boolean;
    formData: GroupFormData;
    setFormData: Dispatch<SetStateAction<GroupFormData>>;
    selectedCoordName: string;
    setSelectedCoordName: Dispatch<SetStateAction<string>>;
    selectedCoordCareer: string;
    setSelectedCoordCareer: Dispatch<SetStateAction<string>>;
    groupMembers: GroupMember[];
    setGroupMembers: Dispatch<SetStateAction<GroupMember[]>>;
    onDraftCleared?: () => void;
    restoreDraftOnOpen?: boolean;
}

const isValidGroupDraft = (raw: unknown): raw is GroupNewDraftPayload => {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    return Boolean(obj.formData && typeof obj.formData === 'object');
};

export function useGroupFormDraft({
    isOpen,
    formData,
    setFormData,
    selectedCoordName,
    setSelectedCoordName,
    selectedCoordCareer,
    setSelectedCoordCareer,
    groupMembers,
    setGroupMembers,
    onDraftCleared,
    restoreDraftOnOpen = false,
}: UseGroupFormDraftProps) {
    const baseline = useMemo<GroupNewDraftPayload>(
        () => ({
            formData: getInitialFormData(),
            selectedCoordName: '',
            selectedCoordCareer: '',
            groupMembers: [],
        }),
        []
    );

    const currentPayload = useMemo<GroupNewDraftPayload>(
        () => ({
            formData,
            selectedCoordName,
            selectedCoordCareer,
            groupMembers,
        }),
        [formData, selectedCoordName, selectedCoordCareer, groupMembers]
    );

    const resetState = useCallback(() => {
        setFormData(getInitialFormData());
        setSelectedCoordName('');
        setSelectedCoordCareer('');
        setGroupMembers([]);
    }, [setFormData, setSelectedCoordName, setSelectedCoordCareer, setGroupMembers]);

    // Reiniciar al abrir si no existe borrador (useFormDraft sobrescribirá si sí hay)
    useEffect(() => {
        if (isOpen) {
            resetState();
        }
    }, [isOpen, resetState]);

    const handleRestore = useCallback(
        (parsed: GroupNewDraftPayload) => {
            const fd = parsed.formData;
            setFormData({
                nombre: fd.nombre || '',
                siglas: fd.siglas || '',
                tipo_grupo: fd.tipo_grupo || 'Investigación',
                id_dominio: fd.id_dominio || '',
                id_profesor_coordinador: fd.id_profesor_coordinador || '',
                objetivo_general: fd.objetivo_general || '',
                mision: fd.mision || '',
                vision: fd.vision || '',
                resolucion_aprobacion: fd.resolucion_aprobacion || '',
                fecha_creacion: fd.fecha_creacion || '',
                categoria_consolidacion: fd.categoria_consolidacion || 'En Formación',
                lineas_ids: Array.isArray(fd.lineas_ids) ? fd.lineas_ids : [],
                carreras_ids: Array.isArray(fd.carreras_ids) ? fd.carreras_ids : [],
                link_whatsapp: fd.link_whatsapp || '',
                telefono_coordinador: fd.telefono_coordinador || '',
            });
            setSelectedCoordName(parsed.selectedCoordName || '');
            setSelectedCoordCareer(parsed.selectedCoordCareer || '');
            setGroupMembers(Array.isArray(parsed.groupMembers) ? parsed.groupMembers : []);
        },
        [setFormData, setSelectedCoordName, setSelectedCoordCareer, setGroupMembers]
    );

    const formDraft = useFormDraft<GroupNewDraftPayload>({
        draftId: 'group:new',
        data: currentPayload,
        baseline,
        enabled: isOpen,
        mode: 'prompt',
        restoreOnOpen: restoreDraftOnOpen,
        actionType: 'new',
        validate: isValidGroupDraft,
        getLabel: d => d.formData.nombre.trim() || 'Borrador de Nueva Propuesta',
        isDirty: d =>
            d.formData.nombre.trim() !== '' ||
            d.formData.siglas.trim() !== '' ||
            d.formData.objetivo_general.trim() !== '' ||
            d.formData.mision.trim() !== '' ||
            d.formData.vision.trim() !== '' ||
            d.formData.id_dominio !== '' ||
            d.formData.id_profesor_coordinador !== '' ||
            d.formData.lineas_ids.length > 0 ||
            d.formData.carreras_ids.length > 0 ||
            d.formData.link_whatsapp.trim() !== '' ||
            d.formData.telefono_coordinador.trim() !== '' ||
            d.groupMembers.length > 0,
        onRestore: handleRestore,
        onReset: resetState,
    });
    const { isRestored: isDraftRestored, clear, discard } = formDraft;

    const clearDraft = useCallback(() => {
        clear();
        onDraftCleared?.();
    }, [clear, onDraftCleared]);

    const discardDraft = useCallback(() => {
        discard();
        onDraftCleared?.();
    }, [discard, onDraftCleared]);

    return {
        isDraftRestored,
        formDraft,
        clearDraft,
        discardDraft,
    };
}
