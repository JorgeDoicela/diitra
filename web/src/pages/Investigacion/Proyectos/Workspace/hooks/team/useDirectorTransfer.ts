import { useState, useEffect } from 'react';
import api from '../../../../../../api/axios_config';
import { useNotifications } from '../../../../../../api/NotificationsContext';
import { mapInvestigador } from '../useProjectCore';

interface UseDirectorTransferParams {
    currentProject: any;
    setCurrentProject: React.Dispatch<React.SetStateAction<any>>;
    setInvestigadores: React.Dispatch<React.SetStateAction<any[]>>;
    setTieneGrupo: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useDirectorTransfer({
    currentProject,
    setCurrentProject,
    setInvestigadores,
    setTieneGrupo,
}: UseDirectorTransferParams) {
    const { addToast } = useNotifications();

    const [showTransferModal, setShowTransferModal] = useState(false);
    const [transferDirector, setTransferDirector] = useState<any>(null);
    const [newDirectorCedula, setNewDirectorCedula] = useState('');
    const [transferMotivo, setTransferMotivo] = useState('Reasignación institucional');
    const [transferDescripcion, setTransferDescripcion] = useState('');
    const [isTransferring, setIsTransferring] = useState(false);
    const [transferSearchQuery, setTransferSearchQuery] = useState('');
    const [transferSearchResults, setTransferSearchResults] = useState<any[]>([]);
    const [isTransferSearching, setIsTransferSearching] = useState(false);
    const [showTransferSearchResults, setShowTransferSearchResults] = useState(false);

    useEffect(() => {
        if (!transferSearchQuery.trim()) {
            setTransferSearchResults([]);
            return;
        }
        const delayDebounceFn = setTimeout(async () => {
            setIsTransferSearching(true);
            try {
                const res = await api.get(
                    `/Admin/users?type=DOCENTE&soloConHoras=false&search=${encodeURIComponent(transferSearchQuery.trim())}&pageSize=30`
                );
                const mapped = (res.data?.items || []).map((u: any) => ({
                    cedula: u.id_profesor || u.id_sigafi || '',
                    nombre: u.nombre_completo || u.nombre || '',
                    email: u.email || u.email_institucional || '',
                    carrera: u.carrera || '',
                    telefono: '',
                    nivelAcademico: 'Tercer Nivel',
                    horasDisponibles: u.horas_investigacion || 0,
                    horasAsignadas: u.horas_asignadas || 0,
                    id_usuario: u.id_usuario || 0,
                    tipo: 'profesor',
                }));
                setTransferSearchResults(mapped);
                setShowTransferSearchResults(true);
            } catch (err) {
                console.error('[DIITRA] Error al buscar directores', err);
            } finally {
                setIsTransferSearching(false);
            }
        }, 300);
        return () => clearTimeout(delayDebounceFn);
    }, [transferSearchQuery]);

    const handleOpenTransferModal = (director: any) => {
        setTransferDirector(director);
        setNewDirectorCedula('');
        setTransferSearchQuery('');
        setTransferMotivo('Reasignación institucional');
        setTransferDescripcion('');
        setShowTransferModal(true);
    };

    const handleConfirmTransfer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newDirectorCedula) {
            addToast('Validación de Relevo', 'Por favor selecciona un nuevo director.', 'warning');
            return;
        }
        setIsTransferring(true);
        try {
            const res = await api.post(`/projects/${currentProject.uuid}/transfer-director`, {
                nuevo_director_cedula: newDirectorCedula,
                motivo: transferMotivo,
                descripcion: transferDescripcion,
            });
            if (res.data.success) {
                addToast('Transferencia Exitosa', 'Transferencia de dirección realizada con éxito.', 'success');
                setShowTransferModal(false);
                const updatedProjectRes = await api.get(`/projects/${currentProject.uuid}/detail`);
                setInvestigadores((updatedProjectRes.data.investigadores || []).map(mapInvestigador));

                const groupUuid =
                    updatedProjectRes.data.grupo_investigacion_uuid ??
                    updatedProjectRes.data.grupoInvestigacionUuid ??
                    updatedProjectRes.data.grupo_investigacion ??
                    updatedProjectRes.data.grupoInvestigacion ??
                    '';
                const hasGroup =
                    !!(updatedProjectRes.data.tiene_grupo_investigacion ?? updatedProjectRes.data.tieneGrupoInvestigacion ?? false) ||
                    !!groupUuid;
                setTieneGrupo(hasGroup);

                setCurrentProject((prev: any) => ({
                    ...prev,
                    investigadores: updatedProjectRes.data.investigadores || [],
                    tieneGrupoInvestigacion: hasGroup,
                }));
                window.dispatchEvent(
                    new CustomEvent('diitra-project-team-updated', {
                        detail: {
                            projectUuid: currentProject.uuid,
                            team: updatedProjectRes.data.investigadores || [],
                        },
                    })
                );
            } else {
                addToast('Error de Transferencia', res.data.message || 'Error al realizar la transferencia.', 'error');
            }
        } catch (err: any) {
            console.error('[DIITRA] Error en transferencia de director', err);
            const errMsg = err.response?.data?.message || err.response?.data?.error || 'Error al realizar la transferencia.';
            addToast('Error de Transferencia', errMsg, 'error');
        } finally {
            setIsTransferring(false);
        }
    };

    return {
        showTransferModal,
        setShowTransferModal,
        transferDirector,
        newDirectorCedula,
        setNewDirectorCedula,
        transferMotivo,
        setTransferMotivo,
        transferDescripcion,
        setTransferDescripcion,
        isTransferring,
        transferSearchQuery,
        setTransferSearchQuery,
        transferSearchResults,
        isTransferSearching,
        showTransferSearchResults,
        setShowTransferSearchResults,
        handleOpenTransferModal,
        handleConfirmTransfer,
    };
}
