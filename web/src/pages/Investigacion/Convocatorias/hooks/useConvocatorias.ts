import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../../api/axios_config';
import { useNotifications } from '../../../../api/NotificationsContext';
import { useConfirm } from '../../../../api/ConfirmContext';
import { useFormDraft, useExternalDraft, type DraftMeta } from '../../../../core/drafts';
import { fetchAcademicPeriods } from '../../../../core/periods';
import { invalidateCatalog } from '../../../../core/catalogs';
import { toISODate, parseLocalDate } from '../../../../utils/dateFormat';
import { type Convocatoria, type Periodo, type Catalogo, resolveConvocatoriaTipoIds } from '../types';

const areSameTipoIds = (a: number[], b: number[]): boolean => {
    if (a.length !== b.length) return false;
    const sortedA = [...a].sort((x, y) => x - y);
    const sortedB = [...b].sort((x, y) => x - y);
    return sortedA.every((val, idx) => val === sortedB[idx]);
};

// Constants
const DIAS_PROXIMO_CIERRE = 30;

// Utility functions
export const codigoDuplicadoMessage = (codigo: string) =>
    `Ya existe una convocatoria con el código "${codigo}". Usa un código diferente.`;

export const parseCodigoDuplicadoFromApi = (raw?: string) => {
    if (!raw) return null;
    const duplicateMatch = raw.match(/Duplicate entry '([^']+)'/i);
    if (duplicateMatch) return codigoDuplicadoMessage(duplicateMatch[1]);
    if (raw.toLowerCase().includes('ya existe') && raw.toLowerCase().includes('código')) return raw;
    return null;
};

export const getConvocatoriaSaveErrorMessage = (error: unknown, fallback = 'Error al guardar la convocatoria.') => {
    const data = (error as { response?: { data?: Record<string, string> } })?.response?.data;
    if (!data) return fallback;

    const dupMessage =
        parseCodigoDuplicadoFromApi(data.inner_exception)
        ?? parseCodigoDuplicadoFromApi(data.innerException)
        ?? parseCodigoDuplicadoFromApi(data.message);
    if (dupMessage) return dupMessage;

    if (data.message && !data.message.includes('An error occurred while saving')) {
        return data.message;
    }

    return fallback;
};

export { parseLocalDate };

export const getProximasACerrar = (items: Convocatoria[]) => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const limite = new Date(hoy);
    limite.setDate(limite.getDate() + DIAS_PROXIMO_CIERRE);

    return items.filter(c => {
        if (c.estado !== 'Abierta' || !c.fecha_cierre) return false;
        const cierre = parseLocalDate(c.fecha_cierre);
        if (!cierre) return false;
        cierre.setHours(0, 0, 0, 0);
        return cierre >= hoy && cierre <= limite;
    }).length;
};

export const canEditConvocatoria = (estado: Convocatoria['estado']) => estado !== 'Anulada';

export const getAnioDisplay = (conv: Convocatoria) => {
    if (!conv.fecha_apertura || !conv.fecha_cierre) return conv.anio.toString();
    try {
        const start = parseLocalDate(conv.fecha_apertura);
        const end = parseLocalDate(conv.fecha_cierre);
        if (start && end) {
            const startYear = start.getFullYear();
            const endYear = end.getFullYear();
            if (startYear !== endYear) {
                return `${startYear} - ${endYear}`;
            }
        }
    } catch (e) {
        // Fallback
    }
    return conv.anio.toString();
};

export const getStatusTextClass = (estado: string) => {
    switch (estado) {
        case 'Abierta': return 'text-xs font-semibold text-success';
        case 'Borrador': return 'text-xs font-semibold text-text-dim';
        case 'Cerrada': return 'text-xs font-semibold text-error';
        case 'Anulada': return 'text-xs font-semibold text-error';
        default: return 'text-xs font-semibold text-text-dim';
    }
};

export const useConvocatorias = () => {
    const { addToast } = useNotifications();
    const confirm = useConfirm();
    const [searchParams, setSearchParams] = useSearchParams();
    const openUuid = searchParams.get('open');

    // States
    const [convocatorias, setConvocatorias] = useState<Convocatoria[]>([]);
    const [periodos, setPeriodos] = useState<Periodo[]>([]);
    const [tiposConv, setTiposConv] = useState<Catalogo[]>([]);
    const [selectedConvocatoria, setSelectedConvocatoria] = useState<Convocatoria | null>(null);
    const [lastActiveUuid, setLastActiveUuid] = useState<string | null>(null);

    const [loading, setLoading] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [restoreDraftOnOpen, setRestoreDraftOnOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
    const [formFieldErrors, setFormFieldErrors] = useState<{ codigo_convocatoria?: string; anio?: string }>({});

    // Publish with audience drawer states
    const [publishDrawerTarget, setPublishDrawerTarget] = useState<Convocatoria | null>(null);
    const [isPublishDrawerOpen, setIsPublishDrawerOpen] = useState(false);
    const [returnToPublishUuid, setReturnToPublishUuid] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        codigo_convocatoria: '',
        titulo: '',
        id_periodo: '',
        anio: new Date().getFullYear().toString(),
        id_tipo_convocatoria: undefined as number | undefined,
        tipos_convocatoria_ids: [] as number[],
        fecha_apertura: '',
        fecha_cierre: ''
    });

    const emptyFormBaseline = useMemo(
        () => ({
            codigo_convocatoria: '',
            titulo: '',
            id_periodo: '',
            anio: new Date().getFullYear().toString(),
            id_tipo_convocatoria: undefined as number | undefined,
            tipos_convocatoria_ids: [] as number[],
            fecha_apertura: '',
            fecha_cierre: '',
        }),
        []
    );

    const editingBaseline = useMemo(() => {
        if (!isEditing || !selectedUuid) return emptyFormBaseline;
        const orig = convocatorias.find(c => c.uuid === selectedUuid);
        if (!orig) return emptyFormBaseline;
        const tipoIds = resolveConvocatoriaTipoIds(orig);
        return {
            codigo_convocatoria: orig.codigo_convocatoria || '',
            titulo: orig.titulo || '',
            id_periodo: orig.id_periodo || '',
            anio: String(orig.anio || new Date().getFullYear()),
            id_tipo_convocatoria: tipoIds[0],
            tipos_convocatoria_ids: tipoIds,
            fecha_apertura: orig.fecha_apertura || '',
            fecha_cierre: orig.fecha_cierre || '',
        };
    }, [isEditing, selectedUuid, convocatorias, emptyFormBaseline]);

    const {
        drafts: convocatoriaDrafts,
        discardDraft: discardExternalConvDraft,
        discardAll: discardAllConvDrafts,
    } = useExternalDraft('convocatoria:');

    const handleRestoreConvDraft = useCallback((restored: typeof formData) => {
        const tipoIds = resolveConvocatoriaTipoIds(restored);
        setFormData({
            codigo_convocatoria: restored.codigo_convocatoria || '',
            titulo: restored.titulo || '',
            id_periodo: restored.id_periodo || '',
            anio:
                typeof restored.anio === 'number' || typeof restored.anio === 'string'
                    ? String(restored.anio)
                    : new Date().getFullYear().toString(),
            id_tipo_convocatoria: tipoIds[0],
            tipos_convocatoria_ids: tipoIds,
            fecha_apertura: restored.fecha_apertura || '',
            fecha_cierre: restored.fecha_cierre || '',
        });
    }, []);

    const isConvFormDirty = useCallback(
        (cur: typeof formData, base: typeof formData) => {
            if (!isEditing) {
                return (
                    cur.codigo_convocatoria.trim() !== '' ||
                    cur.titulo.trim() !== '' ||
                    cur.fecha_apertura !== '' ||
                    cur.fecha_cierre !== '' ||
                    !areSameTipoIds(cur.tipos_convocatoria_ids, base.tipos_convocatoria_ids) ||
                    String(cur.anio) !== String(base.anio)
                );
            }
            return (
                cur.codigo_convocatoria !== base.codigo_convocatoria ||
                cur.titulo !== base.titulo ||
                cur.id_periodo !== base.id_periodo ||
                String(cur.anio) !== String(base.anio) ||
                !areSameTipoIds(cur.tipos_convocatoria_ids, base.tipos_convocatoria_ids) ||
                cur.fecha_apertura !== base.fecha_apertura ||
                cur.fecha_cierre !== base.fecha_cierre
            );
        },
        [isEditing]
    );

    const convocatoriaDraft = useFormDraft({
        draftId: isEditing && selectedUuid ? `convocatoria:edit:${selectedUuid}` : 'convocatoria:new',
        data: formData,
        baseline: editingBaseline,
        enabled: showModal,
        mode: 'prompt',
        restoreOnOpen: restoreDraftOnOpen,
        actionType: isEditing ? 'edit' : 'new',
        entityId: isEditing ? selectedUuid || undefined : undefined,
        isDirty: isConvFormDirty,
        getLabel: d => d.titulo.trim() || (isEditing ? 'Convocatoria sin título' : 'Nueva Convocatoria'),
        onRestore: handleRestoreConvDraft,
        onReset: () => setFormData(editingBaseline),
    });
    const {
        isRestored: isDraftRestored,
        clear: clearDraft,
        discard: discardActiveDraft,
    } = convocatoriaDraft;

    const fetchConvocatorias = async () => {
        setLoading(true);
        try {
            const response = await api.get('/Convocatorias');
            const data: Convocatoria[] = response.data;
            setConvocatorias(data);
            return data;
        } catch (error) {
            console.error('Error fetching convocatorias:', error);
            return [];
        } finally {
            setLoading(false);
        }
    };

    // Deep-link handling reactively for Convocatorias (e.g. from CommandPalette or notifications)
    useEffect(() => {
        if (!openUuid || convocatorias.length === 0) return;
        const target = convocatorias.find(c => c.uuid === openUuid);
        if (target) {
            if (target.estado === 'Borrador') {
                handleOpenPublishDrawer(target);
            } else {
                setSelectedConvocatoria(target);
            }
            setLastActiveUuid(null);
            setSearchParams(prev => {
                const next = new URLSearchParams(prev);
                next.delete('open');
                return next;
            }, { replace: true });
        }
    }, [openUuid, convocatorias, setSearchParams]);

    const fetchCatalogos = async () => {
        try {
            const [pList, tRes] = await Promise.all([
                fetchAcademicPeriods(),
                api.get('/Convocatorias/catalogos/tipos')
            ]);
            setPeriodos(pList);
            setTiposConv(tRes.data);

            if (pList.length > 0 && !formData.id_periodo) {
                setFormData(prev => ({ ...prev, id_periodo: pList[0].id_periodo }));
            }
        } catch (error) {
            console.error('Error fetching catalogos:', error);
        }
    };

    // Load convocatorias and catalogos on mount
    useEffect(() => {
        fetchConvocatorias();
        fetchCatalogos();
    }, []);

    const handleRestoreDraft = (draft: DraftMeta) => {
        if (draft.actionType !== 'edit') {
            setIsEditing(false);
            setSelectedUuid(null);
            setFormData({
                ...emptyFormBaseline,
                id_periodo: periodos.length > 0 ? periodos[0].id_periodo : '',
            });
            setRestoreDraftOnOpen(true);
            setShowModal(true);
            return;
        }

        const targetUuid = draft.entityId || draft.draftId.replace('convocatoria:edit:', '');
        const item = convocatorias.find(c => c.uuid === targetUuid);
        if (item && !canEditConvocatoria(item.estado)) {
            addToast('Edición no permitida', 'No se puede editar una convocatoria cerrada.', 'error');
            discardExternalConvDraft(draft.draftId);
            return;
        }
        if (item) {
            const tipoIds = resolveConvocatoriaTipoIds(item);
            setIsEditing(true);
            setSelectedUuid(item.uuid);
            setFormData({
                codigo_convocatoria: item.codigo_convocatoria,
                titulo: item.titulo,
                id_periodo: item.id_periodo,
                anio: String(item.anio),
                id_tipo_convocatoria: tipoIds[0],
                tipos_convocatoria_ids: tipoIds,
                fecha_apertura: item.fecha_apertura,
                fecha_cierre: item.fecha_cierre,
            });
            setRestoreDraftOnOpen(true);
            setShowModal(true);
        } else {
            addToast('Error', 'No se pudo encontrar el registro original de la convocatoria.', 'error');
        }
    };

    const handleDiscardDraft = (draftId?: string) => {
        if (showModal && !draftId) {
            discardActiveDraft();
        } else {
            discardExternalConvDraft(draftId);
        }
    };

    const handleDiscardAllDrafts = () => {
        discardAllConvDrafts();
    };

    const handleNewConvocatoria = () => {
        setRestoreDraftOnOpen(false);
        setReturnToPublishUuid(null);
        resetForm();
        setShowModal(true);
    };

    const handleCloseModal = async () => {
        let hasChanges = false;
        if (isEditing && selectedUuid) {
            const conv = convocatorias.find(c => c.uuid === selectedUuid);
            if (conv) {
                hasChanges =
                    formData.codigo_convocatoria !== conv.codigo_convocatoria ||
                    formData.titulo !== conv.titulo ||
                    formData.id_periodo !== conv.id_periodo ||
                    formData.anio !== conv.anio ||
                    !areSameTipoIds(formData.tipos_convocatoria_ids, resolveConvocatoriaTipoIds(conv)) ||
                    formData.fecha_apertura !== conv.fecha_apertura ||
                    formData.fecha_cierre !== conv.fecha_cierre;
            }
        } else {
            hasChanges =
                formData.codigo_convocatoria.trim() !== '' ||
                formData.titulo.trim() !== '' ||
                formData.fecha_apertura.trim() !== '' ||
                formData.fecha_cierre.trim() !== '';
        }

        if (hasChanges) {
            if (await confirm({
                title: "Salir del Formulario",
                message: "Sus cambios se conservarán automáticamente como borrador local para continuar más tarde.",
                confirmText: "Salir",
                cancelText: "Continuar editando",
                variant: "warning"
            })) {
                const targetUuid = returnToPublishUuid;
                setShowModal(false);
                setRestoreDraftOnOpen(false);
                setReturnToPublishUuid(null);
                resetForm();
                if (targetUuid) {
                    const targetConv = convocatorias.find(c => c.uuid === targetUuid) ?? publishDrawerTarget;
                    if (targetConv) {
                        handleOpenPublishDrawer(targetConv);
                    }
                }
            }
        } else {
            const targetUuid = returnToPublishUuid;
            setShowModal(false);
            setRestoreDraftOnOpen(false);
            setReturnToPublishUuid(null);
            resetForm();
            if (targetUuid) {
                const targetConv = convocatorias.find(c => c.uuid === targetUuid) ?? publishDrawerTarget;
                if (targetConv) {
                    handleOpenPublishDrawer(targetConv);
                }
            }
        }
    };

    const handleSave = async (e: React.FormEvent, options?: { openPublishAfterSave?: boolean }) => {
        e.preventDefault();
        if (isEditing && selectedUuid) {
            const conv = convocatorias.find(c => c.uuid === selectedUuid);
            if (conv && !canEditConvocatoria(conv.estado)) {
                addToast('Edición no permitida', 'No se puede editar una convocatoria cerrada.', 'error');
                return;
            }
        }
        try {
            const codigo = formData.codigo_convocatoria.trim();
            if (!codigo) {
                addToast('Código requerido', 'Ingresa un código único para la convocatoria.', 'error');
                return;
            }
            const codigoDuplicado = convocatorias.some(c =>
                c.codigo_convocatoria.trim().toLowerCase() === codigo.toLowerCase()
                && (!isEditing || c.uuid !== selectedUuid)
            );
            if (codigoDuplicado) {
                const msg = codigoDuplicadoMessage(codigo);
                setFormFieldErrors({ codigo_convocatoria: msg });
                addToast('Código duplicado', msg, 'error');
                return;
            }

            const titulo = formData.titulo.trim();
            if (!titulo) {
                addToast('Título requerido', 'Ingresa un título para la convocatoria.', 'error');
                return;
            }

            const anioVal = formData.anio.trim();
            if (!anioVal) {
                addToast('Año requerido', 'Ingresa el año o periodo de la convocatoria.', 'error');
                return;
            }
            
            const anioRegex = /^(?:19|20|21)\d{2}(?:\s*[-\/]\s*(?:19|20|21)\d{2})?$/;
            if (!anioRegex.test(anioVal)) {
                addToast('Año inválido', 'El año debe ser de 4 dígitos (ej: 2026) o un rango de años válido (ej: 2026 - 2027).', 'error');
                return;
            }

            const tipoIds = resolveConvocatoriaTipoIds(formData);
            if (tipoIds.length === 0) {
                addToast('Tipo de Convocatoria requerido', 'Selecciona al menos un tipo de convocatoria.', 'error');
                return;
            }

            const aperturaStr = toISODate(formData.fecha_apertura);
            const cierreStr = toISODate(formData.fecha_cierre);

            if (!aperturaStr || !cierreStr) {
                addToast('Fechas requeridas', 'Ingresa la fecha de apertura y cierre.', 'error');
                return;
            }

            const apertura = parseLocalDate(aperturaStr);
            const cierre = parseLocalDate(cierreStr);
            if (!apertura || !cierre || apertura > cierre) {
                addToast('Fechas inválidas', 'La fecha de apertura debe ser anterior o igual a la fecha de cierre.', 'error');
                return;
            }

            setFormFieldErrors({});
            const payload = {
                ...formData,
                id_tipo_convocatoria: tipoIds[0],
                tipos_convocatoria_ids: tipoIds,
                fecha_apertura: aperturaStr,
                fecha_cierre: cierreStr,
                anio: anioVal
            };
            if (isEditing && selectedUuid) {
                const editedUuid = selectedUuid;
                const shouldReturnToPublish = options?.openPublishAfterSave ?? (returnToPublishUuid === editedUuid);
                await api.put(`/Convocatorias/${editedUuid}`, payload);
                invalidateCatalog('convocatorias');
                clearDraft();
                setShowModal(false);
                setReturnToPublishUuid(null);
                resetForm();
                const updatedList = await fetchConvocatorias();
                const updatedConv = updatedList.find(c => c.uuid === editedUuid);

                if (updatedConv && selectedConvocatoria?.uuid === editedUuid) {
                    setSelectedConvocatoria(updatedConv);
                }

                addToast('Convocatoria Actualizada', 'Los parámetros de la convocatoria se guardaron correctamente.', 'success');

                if (shouldReturnToPublish && updatedConv) {
                    handleOpenPublishDrawer(updatedConv);
                }
            } else {
                const shouldOpenPublish = options?.openPublishAfterSave ?? true;
                const res = await api.post('/Convocatorias', payload);
                invalidateCatalog('convocatorias');
                clearDraft();
                setShowModal(false);
                resetForm();
                const updatedList = await fetchConvocatorias();
                
                const createdUuid = res.data?.uuid;
                const createdConv = updatedList.find(c => 
                    (createdUuid && c.uuid === createdUuid) || 
                    c.codigo_convocatoria.trim().toLowerCase() === codigo.toLowerCase()
                );

                if (shouldOpenPublish && createdConv) {
                    handleOpenPublishDrawer(createdConv);
                } else {
                    addToast('Borrador Guardado', 'La convocatoria se guardó como borrador. Puedes publicarla cuando estés listo.', 'success');
                }
            }
        } catch (error: unknown) {
            console.error('Error saving convocatoria:', error);
            const message = getConvocatoriaSaveErrorMessage(error);
            const isCodigoDuplicado = message.toLowerCase().includes('código') && message.toLowerCase().includes('existe');
            setFormFieldErrors(isCodigoDuplicado ? { codigo_convocatoria: message } : {});
            addToast(isCodigoDuplicado ? 'Código duplicado' : 'Error', message, 'error');
        }
    };

    const handleEdit = (conv: Convocatoria) => {
        if (!canEditConvocatoria(conv.estado)) {
            addToast('Edición no permitida', 'No se puede editar una convocatoria cerrada.', 'error');
            return;
        }
        const tipoIds = resolveConvocatoriaTipoIds(conv);
        setRestoreDraftOnOpen(false);
        setIsEditing(true);
        setSelectedUuid(conv.uuid);
        setFormData({
            codigo_convocatoria: conv.codigo_convocatoria,
            titulo: conv.titulo,
            id_periodo: conv.id_periodo,
            anio: conv.anio,
            id_tipo_convocatoria: tipoIds[0],
            tipos_convocatoria_ids: tipoIds,
            fecha_apertura: conv.fecha_apertura,
            fecha_cierre: conv.fecha_cierre,
        });
        setShowModal(true);
    };

    const handleDelete = async (uuid: string) => {
        if (!await confirm({
            title: "Eliminar Convocatoria",
            message: "¿Estás seguro de eliminar esta convocatoria? Se enviará a la papelera de reciclaje y se conservará por 30 días antes de eliminarse de forma automática y definitiva.",
            confirmText: "Eliminar",
            cancelText: "Cancelar",
            variant: "destructive"
        })) return;
        try {
            await api.delete(`/Convocatorias/${uuid}`);
            fetchConvocatorias();
            addToast(
                'Convocatoria Eliminada',
                'La convocatoria se envió a la papelera de reciclaje.',
                'success',
                undefined,
                async () => {
                    try {
                        await api.post(`/recyclebin/restore/convocatoria/${uuid}`);
                        addToast('Acción Revertida', 'La convocatoria ha sido restaurada con éxito.', 'success');
                        fetchConvocatorias();
                    } catch (err: any) {
                        console.error('[Undo Delete Convocatoria] Failed:', err);
                        addToast('Error al Restaurar', err.response?.data?.message || 'No se pudo restaurar la convocatoria.', 'error');
                    }
                }
            );
        } catch (error: any) {
            const errorMsg = error.response?.data?.message || 'Ocurrió un error inesperado al intentar eliminar la convocatoria.';
            addToast('Error al Eliminar', errorMsg, 'error');
        }
    };

    const handleStatusChange = async (uuid: string, newStatus: string) => {
        if (newStatus === 'Abierta') {
            if (!await confirm({
                title: "Publicar Convocatoria",
                message: "¿Estás seguro de publicar esta convocatoria? Una vez publicada, estará visible para que los docentes inicien sus postulaciones.",
                confirmText: "Publicar",
                cancelText: "Cancelar",
                variant: "warning"
            })) return;
        }

        const previousConvocatorias = [...convocatorias];
        const previousSelected = selectedConvocatoria;

        // Optimistically update
        setConvocatorias(prev => prev.map(c => c.uuid === uuid ? { ...c, estado: newStatus as any } : c));
        if (selectedConvocatoria && selectedConvocatoria.uuid === uuid) {
            setSelectedConvocatoria(prev => prev ? { ...prev, estado: newStatus as any } : null);
        }

        try {
            await api.patch(`/Convocatorias/${uuid}/status?status=${newStatus}`);
            invalidateCatalog('convocatorias');
            if (newStatus === 'Abierta') {
                addToast('Publicación Exitosa', 'Convocatoria publicada exitosamente. Se ha notificado a los docentes en segundo plano.', 'success');
            } else {
                addToast('Estado Actualizado', `Estado actualizado a ${newStatus}.`, 'success');
            }
            fetchConvocatorias();
        } catch (error: any) {
            setConvocatorias(previousConvocatorias);
            setSelectedConvocatoria(previousSelected);

            const message = error?.response?.status === 403
                ? 'No tienes permisos para realizar esta acción.'
                : `Error al cambiar el estado: ${error?.response?.data?.message || error.message}`;
            addToast('Error', message, 'error');
        }
    };

    const resetForm = () => {
        setFormFieldErrors({});
        setFormData({
            codigo_convocatoria: '',
            titulo: '',
            id_periodo: periodos[0]?.id_periodo || '',
            anio: new Date().getFullYear().toString(),
            id_tipo_convocatoria: undefined,
            tipos_convocatoria_ids: [],
            fecha_apertura: '',
            fecha_cierre: ''
        });
        setIsEditing(false);
        setSelectedUuid(null);
    };

    const handleOpenPublishDrawer = (conv: Convocatoria) => {
        setPublishDrawerTarget(conv);
        setIsPublishDrawerOpen(true);
    };

    const handleClosePublishDrawer = () => {
        setIsPublishDrawerOpen(false);
        setPublishDrawerTarget(null);
        setReturnToPublishUuid(null);
    };

    const handleEditFromPublishDrawer = (conv: Convocatoria) => {
        if (!canEditConvocatoria(conv.estado)) {
            addToast('Edición no permitida', 'No se puede editar una convocatoria cerrada.', 'error');
            return;
        }
        setPublishDrawerTarget(conv);
        setIsPublishDrawerOpen(false);
        setReturnToPublishUuid(conv.uuid);
        handleEdit(conv);
    };

    const handlePublishSuccess = () => {
        invalidateCatalog('convocatorias');
        addToast('Convocatoria Publicada', 'La convocatoria ha sido abierta y los comunicados se han despachado a los destinatarios seleccionados.', 'success');
        fetchConvocatorias();
    };

    const handleCreateTipoConvocatoria = async (nombre: string): Promise<Catalogo | null> => {
        const cleanName = nombre.trim();
        if (!cleanName) return null;
        try {
            const response = await api.post('/Convocatorias/catalogos/tipos', { nombre: cleanName });
            const created: Catalogo = {
                id: Number(response.data?.id),
                nombre: String(response.data?.nombre || cleanName)
            };
            setTiposConv(prev => [...prev, created]);
            setFormData(prev => {
                const nextIds = prev.tipos_convocatoria_ids.includes(created.id)
                    ? prev.tipos_convocatoria_ids
                    : [...prev.tipos_convocatoria_ids, created.id];
                return {
                    ...prev,
                    id_tipo_convocatoria: nextIds[0],
                    tipos_convocatoria_ids: nextIds
                };
            });
            addToast('Tipo añadido', `Se agregó "${created.nombre}" al catálogo de tipos.`, 'success');
            return created;
        } catch (error: any) {
            const msg = error?.response?.data?.message || 'No se pudo añadir el tipo de convocatoria.';
            addToast('Error al añadir tipo', msg, 'error');
            return null;
        }
    };

    const handleUpdateTipoConvocatoria = async (id: number, nombre: string): Promise<Catalogo | null> => {
        const cleanName = nombre.trim();
        if (!cleanName) return null;
        const previousNombre = tiposConv.find(t => t.id === id)?.nombre;
        try {
            const response = await api.put(`/Convocatorias/catalogos/tipos/${id}`, { nombre: cleanName });
            const updated: Catalogo = {
                id: Number(response.data?.id ?? id),
                nombre: String(response.data?.nombre || cleanName)
            };
            setTiposConv(prev => prev.map(t => (t.id === id ? updated : t)));
            const undoRename = previousNombre && previousNombre !== updated.nombre
                ? async () => {
                    try {
                        const revertRes = await api.put(`/Convocatorias/catalogos/tipos/${id}`, { nombre: previousNombre });
                        const reverted: Catalogo = {
                            id: Number(revertRes.data?.id ?? id),
                            nombre: String(revertRes.data?.nombre || previousNombre)
                        };
                        setTiposConv(prev => prev.map(t => (t.id === id ? reverted : t)));
                        addToast('Acción Revertida', `Se restauró el nombre "${reverted.nombre}".`, 'success');
                    } catch (err: unknown) {
                        const errMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
                            || 'No se pudo revertir el cambio de nombre.';
                        addToast('Error al Revertir', errMsg, 'error');
                    }
                }
                : undefined;
            addToast('Tipo actualizado', `Se actualizó el tipo a "${updated.nombre}".`, 'success', undefined, undoRename);
            return updated;
        } catch (error: unknown) {
            const msg = (error as { response?: { data?: { message?: string } } })?.response?.data?.message
                || 'No se pudo actualizar el tipo de convocatoria.';
            addToast('Error al actualizar tipo', msg, 'error');
            return null;
        }
    };

    const handleDeleteTipoConvocatoria = async (id: number): Promise<boolean> => {
        const deletedTipo = tiposConv.find(t => t.id === id);
        const confirmed = await confirm({
            title: 'Eliminar Tipo de Convocatoria',
            message: deletedTipo
                ? `¿Estás seguro de eliminar "${deletedTipo.nombre}" del catálogo de tipos?`
                : '¿Estás seguro de eliminar este tipo de convocatoria?',
            confirmText: 'Eliminar',
            cancelText: 'Cancelar',
            variant: 'destructive',
            position: 'center'
        });
        if (!confirmed) return false;

        const wasSelected = formData.tipos_convocatoria_ids.includes(id) || formData.id_tipo_convocatoria === id;
        try {
            await api.delete(`/Convocatorias/catalogos/tipos/${id}`);
            setTiposConv(prev => prev.filter(t => t.id !== id));
            setFormData(prev => {
                const nextIds = prev.tipos_convocatoria_ids.filter(tid => tid !== id);
                return {
                    ...prev,
                    id_tipo_convocatoria: nextIds[0],
                    tipos_convocatoria_ids: nextIds
                };
            });
            const undoDelete = deletedTipo
                ? async () => {
                    try {
                        const restoreRes = await api.post('/Convocatorias/catalogos/tipos', { nombre: deletedTipo.nombre });
                        const restored: Catalogo = {
                            id: Number(restoreRes.data?.id),
                            nombre: String(restoreRes.data?.nombre || deletedTipo.nombre)
                        };
                        setTiposConv(prev => (prev.some(t => t.id === restored.id) ? prev : [...prev, restored]));
                        if (wasSelected) {
                            setFormData(prev => {
                                const nextIds = prev.tipos_convocatoria_ids.includes(restored.id)
                                    ? prev.tipos_convocatoria_ids
                                    : [...prev.tipos_convocatoria_ids, restored.id];
                                return {
                                    ...prev,
                                    id_tipo_convocatoria: nextIds[0],
                                    tipos_convocatoria_ids: nextIds
                                };
                            });
                        }
                        addToast('Acción Revertida', `Se restauró "${restored.nombre}" al catálogo de tipos.`, 'success');
                    } catch (err: unknown) {
                        const errMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
                            || 'No se pudo restaurar el tipo de convocatoria.';
                        addToast('Error al Restaurar', errMsg, 'error');
                    }
                }
                : undefined;
            addToast(
                'Tipo eliminado',
                deletedTipo ? `Se eliminó "${deletedTipo.nombre}" del catálogo.` : 'El tipo de convocatoria fue eliminado del catálogo.',
                'success',
                undefined,
                undoDelete
            );
            return true;
        } catch (error: unknown) {
            const msg = (error as { response?: { data?: { message?: string } } })?.response?.data?.message
                || 'No se pudo eliminar el tipo de convocatoria.';
            addToast('No se pudo eliminar', msg, 'error');
            return false;
        }
    };

    const convocatoriasAbiertas = convocatorias.filter(c => c.estado === 'Abierta').length;
    const proximasACerrar = getProximasACerrar(convocatorias);
    const editingEstado = isEditing && selectedUuid
        ? convocatorias.find(c => c.uuid === selectedUuid)?.estado
        : undefined;

    return {
        // States
        convocatorias,
        periodos,
        tiposConv,
        selectedConvocatoria,
        setSelectedConvocatoria,
        lastActiveUuid,
        setLastActiveUuid,
        loading,
        showModal,
        isEditing,
        editingEstado,
        selectedUuid,
        formFieldErrors,
        setFormFieldErrors,
        isDraftRestored,
        convocatoriaDraft,
        convocatoriaDrafts,
        formData,
        setFormData,
        convocatoriasAbiertas,
        proximasACerrar,
        publishDrawerTarget,
        isPublishDrawerOpen,
        returnToPublish: Boolean(returnToPublishUuid),

        // Handlers
        fetchConvocatorias,
        handleRestoreDraft,
        handleDiscardDraft,
        handleDiscardAllDrafts,
        handleNewConvocatoria,
        handleCloseModal,
        handleSave,
        handleEdit,
        handleEditFromPublishDrawer,
        handleDelete,
        handleStatusChange,
        handleOpenPublishDrawer,
        handleClosePublishDrawer,
        handlePublishSuccess,
        handleCreateTipoConvocatoria,
        handleUpdateTipoConvocatoria,
        handleDeleteTipoConvocatoria,
        resetForm
    };
};
