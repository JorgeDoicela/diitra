import { useState, useEffect, useCallback } from 'react';
import api from '../../../../../../api/axios_config';
import { useNotifications } from '../../../../../../api/NotificationsContext';

interface UseProjectTeamChangeRequestsParams {
    currentProject: any;
    setCurrentProject: React.Dispatch<React.SetStateAction<any>>;
    resolvedProjectUuid: string | null;
    populateTeamFromProject: (data: any) => void;
}

export function useProjectTeamChangeRequests({
    currentProject,
    setCurrentProject,
    resolvedProjectUuid,
    populateTeamFromProject,
}: UseProjectTeamChangeRequestsParams) {
    const { addToast } = useNotifications();

    const [teamChangeRequests, setTeamChangeRequests] = useState<any[]>([]);
    const [isLoadingTeamChangeRequests, setIsLoadingTeamChangeRequests] = useState(false);
    const [isSubmittingTeamChangeRequest, setIsSubmittingTeamChangeRequest] = useState(false);
    const [isChangeRequestsExpanded, setIsChangeRequestsExpanded] = useState(false);
    const [teamChangeForm, setTeamChangeForm] = useState({
        tipo: 'ALTA',
        cedulaObjetivo: '',
        rolPropuesto: 'Co-Investigador',
        motivo: '',
        resolucionReferencia: '',
    });

    const [availableProfessors, setAvailableProfessors] = useState<any[]>([]);
    const [availableStudents, setAvailableStudents] = useState<any[]>([]);
    const [requestSearchQuery, setRequestSearchQuery] = useState('');
    const [requestSearchResults, setRequestSearchResults] = useState<any[]>([]);
    const [isRequestSearching, setIsRequestSearching] = useState(false);
    const [showRequestSearchResults, setShowRequestSearchResults] = useState(false);

    const fetchTeamChangeRequests = useCallback(
        async (projectUuid?: string) => {
            const uuidToUse = projectUuid || currentProject?.uuid || resolvedProjectUuid;
            if (!uuidToUse) {
                setTeamChangeRequests([]);
                return;
            }
            setIsLoadingTeamChangeRequests(true);
            try {
                const res = await api.get(`/projects/${uuidToUse}/team-change-requests`);
                setTeamChangeRequests(res.data || []);
            } catch (err) {
                console.error('[DIITRA] Error al obtener solicitudes de cambio de equipo', err);
            } finally {
                setIsLoadingTeamChangeRequests(false);
            }
        },
        [currentProject?.uuid, resolvedProjectUuid]
    );

    useEffect(() => {
        const fetchAvailableUsers = async () => {
            try {
                const [profRes, alumRes] = await Promise.all([
                    api.get('/Admin/users?type=DOCENTE&soloConHoras=false&pageSize=100'),
                    api.get('/Admin/users?type=ESTUDIANTE&origenEstudiante=TODOS&estadoEstudiante=TODOS&pageSize=100'),
                ]);
                const mapUser = (u: any) => ({
                    cedula: u.id_profesor || u.id_sigafi || '',
                    nombre: u.nombre_completo || u.nombre || '',
                    email: u.email || u.email_institucional || '',
                    carrera: u.carrera || '',
                    telefono: '',
                    nivelAcademico: 'Tercer Nivel',
                    horasDisponibles: u.horas_investigacion || 0,
                    horasAsignadas: u.horas_asignadas || 0,
                    id_usuario: u.id_usuario || 0,
                    tipo: u.type === 'ESTUDIANTE' ? 'alumno' : 'profesor',
                });
                setAvailableProfessors((profRes.data?.items || []).map(mapUser));
                setAvailableStudents((alumRes.data?.items || []).map(mapUser));
            } catch (err) {
                console.error('[DIITRA] Error fetching available users for request form', err);
            }
        };
        if (resolvedProjectUuid && isChangeRequestsExpanded) {
            void fetchAvailableUsers();
        }
    }, [resolvedProjectUuid, isChangeRequestsExpanded]);

    useEffect(() => {
        if (!requestSearchQuery.trim() || requestSearchQuery.length < 2) {
            setRequestSearchResults([]);
            return;
        }

        const isStudentRole = ['Semillerista', 'SEMILLERISTA', 'Auxiliar de Investigación', 'alumno'].some(r =>
            teamChangeForm.rolPropuesto.toLowerCase().includes(r.toLowerCase())
        );
        const targetType = teamChangeForm.tipo === 'CAMBIO_DIRECTOR' ? 'DOCENTE' : isStudentRole ? 'ESTUDIANTE' : 'DOCENTE';

        const isAlreadySelected = (targetType === 'DOCENTE' ? availableProfessors : availableStudents).some(
            u => u.nombre === requestSearchQuery
        );
        if (isAlreadySelected) return;

        const delayDebounceFn = setTimeout(async () => {
            setIsRequestSearching(true);
            try {
                const endpoint = `/Admin/users?type=${targetType}&soloConHoras=false&estadoEstudiante=TODOS&origenEstudiante=TODOS&search=${encodeURIComponent(requestSearchQuery.trim())}&pageSize=30`;
                const res = await api.get(endpoint);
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
                    tipo: targetType === 'ESTUDIANTE' ? 'alumno' : 'profesor',
                }));
                setRequestSearchResults(mapped);
                setShowRequestSearchResults(true);
            } catch (err) {
                console.error('[DIITRA] Error searching users', err);
            } finally {
                setIsRequestSearching(false);
            }
        }, 300);
        return () => clearTimeout(delayDebounceFn);
    }, [requestSearchQuery, teamChangeForm.rolPropuesto, teamChangeForm.tipo, availableProfessors, availableStudents]);

    const handleCreateTeamChangeRequest = async () => {
        if (!currentProject?.uuid) return;
        if (!teamChangeForm.cedulaObjetivo.trim() || !teamChangeForm.motivo.trim()) {
            addToast('Solicitud incompleta', 'Debes indicar cédula objetivo y motivo de la solicitud.', 'warning');
            return;
        }

        setIsSubmittingTeamChangeRequest(true);
        try {
            const payload = {
                tipo: teamChangeForm.tipo,
                cedula_objetivo: teamChangeForm.cedulaObjetivo.trim(),
                rol_propuesto: teamChangeForm.tipo === 'BAJA' ? null : teamChangeForm.rolPropuesto,
                motivo: teamChangeForm.motivo.trim(),
                resolucion_referencia: teamChangeForm.resolucionReferencia.trim() || null,
            };
            const res = await api.post(`/projects/${currentProject.uuid}/team-change-requests`, payload);
            if (res.data?.success) {
                addToast('Solicitud registrada', 'La solicitud de cambio quedó registrada para revisión.', 'success');
                setTeamChangeForm({
                    tipo: 'ALTA',
                    cedulaObjetivo: '',
                    rolPropuesto: 'Co-Investigador',
                    motivo: '',
                    resolucionReferencia: '',
                });
                setRequestSearchQuery('');
                await fetchTeamChangeRequests(currentProject.uuid);
            } else {
                addToast('No se pudo registrar', res.data?.message || 'Error al registrar solicitud.', 'error');
            }
        } catch (err: any) {
            const errMsg = err.response?.data?.message || 'Error al registrar solicitud de cambio.';
            addToast('Error de Solicitud', errMsg, 'error');
        } finally {
            setIsSubmittingTeamChangeRequest(false);
        }
    };

    const handleReviewTeamChangeRequest = async (requestUuid: string, aprobar: boolean) => {
        if (!currentProject?.uuid) return;
        try {
            const res = await api.patch(`/projects/${currentProject.uuid}/team-change-requests/${requestUuid}/review`, {
                aprobar,
                ejecutar: aprobar,
                observacion_revision: aprobar ? 'Aprobado por autoridad competente.' : 'Rechazado por autoridad competente.',
            });
            if (res.data?.success) {
                addToast('Revisión completada', res.data.message || 'Solicitud procesada.', 'success');
                await fetchTeamChangeRequests(currentProject.uuid);
                const refreshed = await api.get(`/projects/${currentProject.uuid}/detail`);
                populateTeamFromProject(refreshed.data);
                setCurrentProject((prev: any) => ({
                    ...prev,
                    investigadores: refreshed.data.investigadores || [],
                }));
                window.dispatchEvent(
                    new CustomEvent('diitra-project-team-updated', {
                        detail: {
                            projectUuid: currentProject.uuid,
                            team: refreshed.data.investigadores || [],
                        },
                    })
                );
            } else {
                addToast('Error de revisión', res.data?.message || 'No se pudo revisar la solicitud.', 'error');
            }
        } catch (err: any) {
            const errMsg = err.response?.data?.message || 'No se pudo revisar la solicitud.';
            addToast('Error de revisión', errMsg, 'error');
        }
    };

    return {
        teamChangeRequests,
        isLoadingTeamChangeRequests,
        isSubmittingTeamChangeRequest,
        isChangeRequestsExpanded,
        setIsChangeRequestsExpanded,
        teamChangeForm,
        setTeamChangeForm,
        availableProfessors,
        setAvailableProfessors,
        availableStudents,
        setAvailableStudents,
        requestSearchQuery,
        setRequestSearchQuery,
        requestSearchResults,
        isRequestSearching,
        showRequestSearchResults,
        setShowRequestSearchResults,
        fetchTeamChangeRequests,
        handleCreateTeamChangeRequest,
        handleReviewTeamChangeRequest,
    };
}
