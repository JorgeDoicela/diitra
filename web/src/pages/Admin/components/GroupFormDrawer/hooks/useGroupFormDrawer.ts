import React, { useState } from 'react';
import api from '../../../../../api/axios_config';
import { useNotifications } from '../../../../../api/NotificationsContext';
import type { GroupFormData, GroupFormDrawerProps } from '../types';
import { useGroupFormDraft } from './useGroupFormDraft';
import { useGroupMembers } from './useGroupMembers';
import { formatNombre } from '../../../../../utils/textFormat';
import { FEATURES } from '../../../../../core/config/features';

export { formatNombre };

export function useGroupFormDrawer({
    isOpen,
    onClose,
    carreras,
    fetchData,
    setConfirmDialog,
    onDraftCleared,
    restoreDraftOnOpen = false,
}: GroupFormDrawerProps) {
    const { addToast } = useNotifications();
    const [formData, setFormData] = useState<GroupFormData>({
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
        telefono_coordinador: ''
    });

    const [selectedCoordName, setSelectedCoordName] = useState('');
    const [selectedCoordCareer, setSelectedCoordCareer] = useState('');

    const members = useGroupMembers({
        carreras,
        formData,
        setFormData,
        selectedCoordCareer,
        setSelectedCoordName,
        setSelectedCoordCareer
    });

    const draft = useGroupFormDraft({
        isOpen,
        formData,
        setFormData,
        selectedCoordName,
        setSelectedCoordName,
        selectedCoordCareer,
        setSelectedCoordCareer,
        groupMembers: members.groupMembers,
        setGroupMembers: members.setGroupMembers,
        onDraftCleared,
        restoreDraftOnOpen,
    });

    const toggleLine = (id: number) => {
        setFormData(prev => ({
            ...prev,
            lineas_ids: prev.lineas_ids.includes(id)
                ? prev.lineas_ids.filter(lineId => lineId !== id)
                : [...prev.lineas_ids, id]
        }));
    };

    const handleSubmitForm = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.nombre.trim()) {
            addToast('Validación', 'El nombre de la propuesta es obligatorio.', 'warning');
            return;
        }
        if (!formData.siglas.trim()) {
            addToast('Validación', 'El acrónimo o siglas del grupo es obligatorio.', 'warning');
            return;
        }
        if (FEATURES.SHOW_ACADEMIC_DOMAINS && !formData.id_dominio) {
            addToast('Validación', 'Debe seleccionar un dominio académico para la propuesta.', 'warning');
            return;
        }
        if (formData.lineas_ids.length === 0) {
            addToast('Validación', 'Debe seleccionar al menos una línea de investigación vinculada.', 'warning');
            return;
        }

        try {
            const payload = {
                ...formData,
                id_profesor_coordinador: formData.id_profesor_coordinador || null,
                id_dominio: formData.id_dominio ? parseInt(formData.id_dominio) : null,
                miembros: members.groupMembers.map(m => ({
                    id_usuario: m.id_usuario || 0,
                    cedula: m.cedula,
                    nombre_completo: m.nombre_completo,
                    rol: m.rol,
                    activo: true,
                    telefono_contacto: m.telefono_contacto
                }))
            };

            await api.post('/Groups', payload);
            addToast('Propuesta registrada', 'El grupo de investigación fue guardado con éxito.', 'success');
            draft.clearDraft();
            onClose();
            fetchData();
        } catch (error: any) {
            console.error('Error saving group:', error);
            const detail = error.response?.data?.detail || error.response?.data?.message || error.message || 'Error inesperado.';
            addToast('Error al guardar el grupo', detail, 'error');
        }
    };

    const handleCloseModal = () => {
        if (draft.formDraft.isDirty) {
            setConfirmDialog({
                isOpen: true,
                title: 'Salir del Formulario',
                message: 'Sus cambios se conservarán automáticamente como borrador local para continuar más tarde.',
                type: 'warning',
                onConfirm: () => {
                    draft.formDraft.flush();
                    onClose();
                    setConfirmDialog((prev: any) => ({ ...prev, isOpen: false }));
                }
            });
        } else {
            onClose();
        }
    };

    return {
        isDraftRestored: draft.isDraftRestored,
        formDraft: draft.formDraft,
        discardDraft: draft.discardDraft,
        formData,
        setFormData,
        groupMembers: members.groupMembers,
        selectedCoordName,
        selectedCoordCareer,
        handleSelectCoordinator: members.handleSelectCoordinator,
        handleAddMember: members.handleAddMember,
        handleRemoveMember: members.handleRemoveMember,
        toggleLine,
        handleSubmitForm,
        handleCloseModal
    };
}
