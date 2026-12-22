import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import api from '../../../../../api/axios_config';
import { fetchCatalogCached } from '../../../../../core/catalogs';
import { useAuth } from '../../../../../api/AuthContext';
import { useNotifications } from '../../../../../api/NotificationsContext';
import { useConfirm } from '../../../../../api/ConfirmContext';
import { mapInvestigador } from './useProjectCore';
import { mapGroupRoleToProjectRole, isProjectDirector, PROJECT_ROLES } from '../../../../../utils/roleCatalog';
import { formatCarrera as formatCareerName } from '../../../../../utils/textFormat';
import { useDirectorTransfer } from './team/useDirectorTransfer';
import { useProjectTeamChangeRequests } from './team/useProjectTeamChangeRequests';

export { formatCareerName };

function isStudentMember(inv: any): boolean {
    const tipo = (inv?.tipo || inv?.TipoParticipante || '').toUpperCase();
    const nivel = (inv?.nivelAcademico || inv?.NivelAcademico || '').toLowerCase();
    const rol = (inv?.rol || inv?.Rol || '').toLowerCase();
    return (
        tipo === 'ESTUDIANTE' ||
        tipo === 'ALUMNO' ||
        nivel === 'pregrado' ||
        rol.includes('semillerista') ||
        rol.includes('estudiante')
    );
}

export function useProjectTeam(
    currentProject: any,
    setCurrentProject: React.Dispatch<React.SetStateAction<any>>,
    resolvedProjectUuid: string | null,
    isLoadingProject: boolean,
    _isPreproposalState: boolean
) {
    const { user, isAdminView } = useAuth();
    const isAdmin = isAdminView;
    const { addToast } = useNotifications();
    const confirm = useConfirm();

    const [investigadores, setInvestigadores] = useState<any[]>([]);
    const [modalidadEquipo, setModalidadEquipo] = useState<'INDIVIDUAL' | 'EQUIPO' | 'GRUPO'>('EQUIPO');
    const [tieneGrupo, setTieneGrupo] = useState<boolean>(false);
    const [grupoInvestigacion, setGrupoInvestigacion] = useState<string>('');
    const [availableGroups, setAvailableGroups] = useState<any[]>([]);
    const [isSyncingGroupMembers, setIsSyncingGroupMembers] = useState(false);
    const [isSavingTeam, setIsSavingTeam] = useState(false);
    const [teamMessage, setTeamMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
    const lastSyncedGroupRef = useRef<string | null>(null);
    const fetchChangeRequestsRef = useRef<((uuid?: string) => Promise<void>) | null>(null);

    const [detailGroup, setDetailGroup] = useState<any>(null);
    const [isGroupDetailOpen, setIsGroupDetailOpen] = useState(false);
    const [dominios, setDominios] = useState<any[]>([]);
    const [carreras, setCarreras] = useState<any[]>([]);
    const [lines, setLines] = useState<any[]>([]);

    const approvedGroups = useMemo(
        () => availableGroups.filter(g => g.activo && g.estado === 'Aprobado'),
        [availableGroups]
    );
    const canReviewTeamChanges = isAdminView;

    const handleOpenGroupDetail = async (groupUuid: string) => {
        const group = approvedGroups.find(g => g.uuid === groupUuid);
        if (!group) return;

        setDetailGroup(group);
        setIsGroupDetailOpen(true);

        if (dominios.length === 0 || carreras.length === 0 || lines.length === 0) {
            try {
                const [domRes, carRes, linRes] = await Promise.all([
                    fetchCatalogCached('/catalogs/dominios', () => api.get('/catalogs/dominios')),
                    fetchCatalogCached('/catalogs/carreras', () => api.get('/catalogs/carreras')),
                    fetchCatalogCached('/Convocatorias/catalogos/lineas', () => api.get('/Convocatorias/catalogos/lineas')),
                ]);
                setDominios(Array.isArray(domRes) ? domRes : domRes?.data || []);
                setCarreras(Array.isArray(carRes) ? carRes : carRes?.data || []);
                setLines(Array.isArray(linRes) ? linRes : linRes?.data || []);
            } catch (e) {
                console.error('Error loading catalogs for GroupDetailDrawer', e);
            }
        }
    };

    const handleCloseGroupDetail = () => {
        setIsGroupDetailOpen(false);
        setDetailGroup(null);
    };

    const fetchGroups = useCallback(async () => {
        try {
            const params: Record<string, string> = {};
            if (!isAdmin && user?.id_referencia) {
                params.memberCedula = user.id_referencia;
            }
            const res = await api.get('/groups', { params });
            setAvailableGroups(res.data || []);
        } catch (err) {
            console.error('[DIITRA] Error al cargar grupos de investigación', err);
        }
    }, [isAdmin, user]);

    useEffect(() => {
        fetchGroups();
    }, [fetchGroups]);

    useEffect(() => {
        if (!grupoInvestigacion || approvedGroups.length === 0) return;

        const alreadyUuid = approvedGroups.some(g => g.uuid === grupoInvestigacion);
        if (alreadyUuid) return;

        const byLegacyName = approvedGroups.find(g => g.nombre === grupoInvestigacion || g.siglas === grupoInvestigacion);
        if (byLegacyName?.uuid) {
            setGrupoInvestigacion(byLegacyName.uuid);
        }
    }, [approvedGroups, grupoInvestigacion]);

    const handleSyncGroupMembers = useCallback(
        async (options?: { groupUuid?: string; silent?: boolean }) => {
            const targetGroupUuid = options?.groupUuid ?? grupoInvestigacion;
            const silent = options?.silent ?? false;

            if (!targetGroupUuid) {
                if (!silent) {
                    addToast('Sincronización', 'Por favor seleccione un grupo de investigación adscrito primero.', 'warning');
                }
                return;
            }

            const selectedGroup = approvedGroups.find(g => g.uuid === targetGroupUuid);
            if (!selectedGroup) {
                if (!silent) {
                    addToast('Sincronización', 'Debe seleccionar un grupo aprobado y activo de la lista institucional.', 'error');
                }
                return;
            }

            setIsSyncingGroupMembers(true);
            try {
                const res = await api.get(`/groups/${selectedGroup.uuid}`);
                const groupDetail = res.data;
                const groupMembers = groupDetail?.miembros || [];
                const activeMembers = groupMembers.filter((m: any) => m.activo !== false && m.cedula?.trim());

                if (activeMembers.length === 0) {
                    if (!silent) {
                        addToast('Sincronización', 'El grupo seleccionado no tiene miembros activos registrados.', 'warning');
                    }
                    return;
                }

                const memberHoursMap: Record<string, { horasDisponibles: number; horasAsignadas: number; isStudent: boolean }> = {};
                await Promise.all(
                    activeMembers.map(async (m: any) => {
                        const ced = m.cedula.trim();
                        try {
                            const searchRes = await api.get('/Admin/users', {
                                params: { search: ced, pageSize: 5 },
                            });
                            const items = searchRes.data?.items || [];
                            const found = items.find(
                                (u: any) => u.id_profesor?.trim() === ced || u.id_sigafi?.trim() === ced
                            );
                            if (found) {
                                memberHoursMap[ced] = {
                                    horasDisponibles: found.horas_investigacion ?? 0,
                                    horasAsignadas: found.horas_asignadas ?? 0,
                                    isStudent: found.type === 'ESTUDIANTE' || found.tabla_sigafi === 'alumno',
                                };
                            }
                        } catch (e) {
                            console.error('[DIITRA] Error al consultar capacidad de miembro: ' + ced, e);
                        }
                    })
                );

                setInvestigadores(prev => {
                    const prevByCedula = new Map<string, any>();
                    prev.forEach(inv => {
                        const key = (inv.cedula || '').trim().toLowerCase();
                        if (key) prevByCedula.set(key, inv);
                    });

                    const syncedList: any[] = [];
                    let hasDirector = false;

                    activeMembers.forEach((m: any) => {
                        const memberCedula = m.cedula.trim();
                        const key = memberCedula.toLowerCase();
                        if (syncedList.some(item => item.cedula.toLowerCase() === key)) return;

                        const existing = prevByCedula.get(key);
                        const hoursInfo = memberHoursMap[memberCedula];
                        const isStudent =
                            hoursInfo?.isStudent ||
                            (m.rol || '').toLowerCase().includes('semillerista') ||
                            (m.rol || '').toLowerCase().includes('estudiante');

                        const projectRol = isStudent
                            ? PROJECT_ROLES.SEMILLERISTA
                            : mapGroupRoleToProjectRole(m.rol, 'DOCENTE', hasDirector);

                        const esDirector = !isStudent && isProjectDirector(projectRol);
                        if (esDirector) hasDirector = true;

                        syncedList.push({
                            nombre: m.nombre_completo || m.nombreCompleto || 'Desconocido',
                            cedula: memberCedula,
                            email: existing?.email || '',
                            rol: projectRol,
                            esDirector,
                            nivelAcademico: isStudent ? 'Pregrado' : existing?.nivelAcademico || 'Tercer Nivel',
                            telefono: m.telefono_contacto || existing?.telefono || '',
                            horasSemanales: existing?.horasSemanales ?? 0,
                            horasDisponibles: hoursInfo?.horasDisponibles ?? existing?.horasDisponibles ?? 0,
                            horasAsignadas: hoursInfo?.horasAsignadas ?? existing?.horasAsignadas ?? 0,
                            carrera: m.carrera || existing?.carrera || '',
                            activo: true,
                            tipo: isStudent ? 'ESTUDIANTE' : 'DOCENTE',
                        });
                    });

                    if (!hasDirector) {
                        const firstDocenteIdx = syncedList.findIndex(item => !isStudentMember(item));
                        if (firstDocenteIdx !== -1) {
                            syncedList[firstDocenteIdx] = {
                                ...syncedList[firstDocenteIdx],
                                rol: PROJECT_ROLES.DIRECTOR,
                                esDirector: true,
                            };
                        }
                    }

                    return syncedList;
                });

                if (!silent) {
                    addToast(
                        'Equipo actualizado',
                        `Se sincronizaron ${activeMembers.length} integrante${activeMembers.length !== 1 ? 's' : ''} del grupo formal.`,
                        'success'
                    );
                }
            } catch (err) {
                console.error('[DIITRA] Error al sincronizar miembros del grupo', err);
                lastSyncedGroupRef.current = null;
                addToast('Error de Sincronización', 'No se pudieron obtener los miembros del grupo de investigación.', 'error');
            } finally {
                setIsSyncingGroupMembers(false);
            }
        },
        [grupoInvestigacion, approvedGroups, addToast]
    );

    useEffect(() => {
        if (!grupoInvestigacion) {
            lastSyncedGroupRef.current = null;
            return;
        }
        if (!tieneGrupo || isLoadingProject || currentProject?.puedeEditar === false) return;
        if (lastSyncedGroupRef.current === grupoInvestigacion) return;

        const selectedGroup = availableGroups.find(
            g => g.uuid === grupoInvestigacion && g.activo && g.estado === 'Aprobado'
        );
        if (!selectedGroup) return;

        lastSyncedGroupRef.current = grupoInvestigacion;
        handleSyncGroupMembers({ groupUuid: grupoInvestigacion, silent: true });
    }, [tieneGrupo, grupoInvestigacion, availableGroups, currentProject?.puedeEditar, isLoadingProject, handleSyncGroupMembers]);

    const hasActiveDirector = useMemo(
        () => investigadores.some(inv => inv.activo !== false && !isStudentMember(inv) && (isProjectDirector(inv.rol) || inv.esDirector)),
        [investigadores]
    );

    const handleUpdateMember = (cedula: string, field: string, value: any) => {
        if (tieneGrupo && field !== 'horasSemanales') {
            addToast('Acción no permitida', 'En proyectos asociativos la edición del equipo se realiza únicamente en /grupos.', 'warning');
            return;
        }
        setInvestigadores(prev => {
            const target = prev.find(inv => inv.cedula === cedula);
            if (field === 'rol' && isProjectDirector(value) && target && isStudentMember(target)) {
                addToast('Regla Institucional', 'Un estudiante no puede ser asignado como Director de Proyecto.', 'warning');
                return prev;
            }

            const isSettingDirector = field === 'rol' && isProjectDirector(value);
            const updated = prev.map(inv => {
                if (inv.cedula === cedula) {
                    return {
                        ...inv,
                        [field]: value,
                        ...(field === 'rol' ? { esDirector: isSettingDirector } : {}),
                    };
                }
                if (isSettingDirector && (isProjectDirector(inv.rol) || inv.esDirector)) {
                    return {
                        ...inv,
                        rol: PROJECT_ROLES.CO_INVESTIGADOR,
                        esDirector: false,
                    };
                }
                return inv;
            });

            if (field === 'rol' && !isSettingDirector) {
                const hasActiveDir = updated.some(inv => (isProjectDirector(inv.rol) || inv.esDirector) && inv.activo !== false);
                if (!hasActiveDir) {
                    const activeDocente = updated.find(inv => inv.activo !== false && inv.cedula !== cedula && !isStudentMember(inv));
                    if (activeDocente) {
                        return updated.map(inv =>
                            inv.cedula === activeDocente.cedula ? { ...inv, rol: PROJECT_ROLES.DIRECTOR, esDirector: true } : inv
                        );
                    }
                }
            }

            return updated;
        });

        if (field === 'rol' && isProjectDirector(value)) {
            addToast('Dirección de Proyecto', 'Se ha reasignado la dirección del proyecto. El director anterior pasa a Co-Investigador.', 'info');
        }
    };

    const handleRemoveMember = (cedula: string) => {
        if (tieneGrupo) {
            addToast('Acción no permitida', 'No puedes remover integrantes de un grupo aprobado desde aquí. Hazlo en la sección de grupos.', 'warning');
            return;
        }

        const remaining = investigadores.filter(inv => (inv.cedula || '').trim().toLowerCase() !== cedula.trim().toLowerCase());

        let promotedMemberName: string | null = null;
        if (remaining.length > 0) {
            const hasOtherActiveDir = remaining.some(inv => isProjectDirector(inv.rol) || inv.esDirector || inv.EsDirector);
            if (!hasOtherActiveDir) {
                const nextDocente = remaining.find(inv => inv.activo !== false && !isStudentMember(inv));
                if (nextDocente) {
                    promotedMemberName = nextDocente.nombre;
                }
            }
        }

        setInvestigadores(prev => {
            const rem = prev.filter(inv => (inv.cedula || '').trim().toLowerCase() !== cedula.trim().toLowerCase());
            if (rem.length === 0) return rem;

            const hasActiveDir = rem.some(inv => isProjectDirector(inv.rol) || inv.esDirector || inv.EsDirector);
            if (!hasActiveDir) {
                const nextDocenteIdx = rem.findIndex(inv => inv.activo !== false && !isStudentMember(inv));
                if (nextDocenteIdx !== -1) {
                    return rem.map((inv, idx) =>
                        idx === nextDocenteIdx ? { ...inv, rol: PROJECT_ROLES.DIRECTOR, esDirector: true } : inv
                    );
                }
            }

            return rem;
        });

        if (promotedMemberName) {
            addToast('Dirección Transferida', `Se removió al director. La dirección del proyecto fue transferida automáticamente a ${promotedMemberName}.`, 'info');
        } else {
            addToast('Integrante removido', 'El integrante ha sido retirado del equipo del proyecto.', 'success');
        }
    };

    const populateTeamFromProject = useCallback((data: any) => {
        if (!data) return;
        const mapped = (data.investigadores || []).map(mapInvestigador);

        let hasAssignedDirector = false;
        const normalized = mapped.map((inv: any) => {
            if (isStudentMember(inv)) {
                return {
                    ...inv,
                    rol: PROJECT_ROLES.SEMILLERISTA,
                    esDirector: false,
                };
            }

            const isDir = isProjectDirector(inv.rol) || inv.esDirector;
            if (isDir) {
                if (!hasAssignedDirector && inv.activo !== false) {
                    hasAssignedDirector = true;
                    return {
                        ...inv,
                        rol: PROJECT_ROLES.DIRECTOR,
                        esDirector: true,
                    };
                }
                return {
                    ...inv,
                    rol: PROJECT_ROLES.CO_INVESTIGADOR,
                    esDirector: false,
                };
            }

            return inv;
        });

        if (!hasAssignedDirector && normalized.some((i: any) => i.activo !== false)) {
            const firstDocente = normalized.find((i: any) => i.activo !== false && !isStudentMember(i));
            if (firstDocente) {
                setInvestigadores(
                    normalized.map((i: any) =>
                        i.cedula === firstDocente.cedula ? { ...i, rol: PROJECT_ROLES.DIRECTOR, esDirector: true } : i
                    )
                );
            } else {
                setInvestigadores(normalized);
            }
        } else {
            setInvestigadores(normalized);
        }

        const groupUuid = data.grupo_investigacion_uuid ?? data.grupoInvestigacionUuid ?? data.grupo_invest_uuid ?? data.grupoInvestigacion ?? '';
        const hasGroup = !!(data.tiene_grupo_investigacion ?? data.tieneGrupoInvestigacion ?? false) || !!groupUuid;
        setTieneGrupo(hasGroup);
        setGrupoInvestigacion(groupUuid);

        const rawMod = (data.modalidad_equipo ?? data.modalidadEquipo ?? data.modalidad_proyecto ?? data.modalidadProyecto ?? '').toUpperCase();
        if (rawMod === 'INDIVIDUAL' || rawMod === 'EQUIPO' || rawMod === 'GRUPO') {
            setModalidadEquipo(rawMod as 'INDIVIDUAL' | 'EQUIPO' | 'GRUPO');
        } else if (hasGroup) {
            setModalidadEquipo('GRUPO');
        } else if (normalized.filter((i: any) => i.activo !== false).length > 1) {
            setModalidadEquipo('EQUIPO');
        } else {
            setModalidadEquipo('INDIVIDUAL');
        }

        if (data.estado !== 'Prepropuesta' && data.estado !== 'Prepropuesta Rechazada') {
            fetchChangeRequestsRef.current?.(data.uuid);
        }
    }, []);

    const transfer = useDirectorTransfer({
        currentProject,
        setCurrentProject,
        setInvestigadores,
        setTieneGrupo,
    });

    const changeRequests = useProjectTeamChangeRequests({
        currentProject,
        setCurrentProject,
        resolvedProjectUuid,
        populateTeamFromProject,
    });

    useEffect(() => {
        fetchChangeRequestsRef.current = changeRequests.fetchTeamChangeRequests;
    }, [changeRequests.fetchTeamChangeRequests]);

    const handleSaveTeam = async () => {
        setIsSavingTeam(true);
        setTeamMessage(null);
        try {
            if (tieneGrupo && !grupoInvestigacion) {
                addToast('Validación CACES', 'Para proyectos asociativos debes seleccionar un grupo de investigación aprobado.', 'warning');
                return;
            }

            const payload = investigadores.map(inv => ({
                nombre: inv.nombre,
                cedula: inv.cedula,
                email: inv.email || '',
                rol: inv.rol,
                nivel_academico: inv.nivelAcademico,
                telefono: inv.telefono || '',
                carrera: inv.carrera || '',
                es_director: Boolean(inv.esDirector || isProjectDirector(inv.rol)),
                activo: inv.activo !== false,
                horas_semanales:
                    inv.horasSemanales !== undefined && inv.horasSemanales !== null && inv.horasSemanales !== ''
                        ? Number.parseFloat(inv.horasSemanales)
                        : null,
            }));

            const res = await api.patch(`/projects/${currentProject.uuid}/team`, payload, {
                params: {
                    grupoInvestigacion: grupoInvestigacion || null,
                    tieneGrupoInvestigacion: modalidadEquipo === 'GRUPO',
                    modalidadProyecto: modalidadEquipo,
                },
            });

            if (res.data.success) {
                const toastTitle =
                    modalidadEquipo === 'GRUPO'
                        ? 'Equipo Asociativo'
                        : modalidadEquipo === 'INDIVIDUAL'
                            ? 'Proyecto Individual'
                            : 'Equipo de Proyecto';
                const toastMsg =
                    modalidadEquipo === 'GRUPO'
                        ? 'Equipo asociativo guardado y sincronizado con el grupo.'
                        : modalidadEquipo === 'INDIVIDUAL'
                            ? 'Datos de investigación individual guardados con éxito.'
                            : 'Equipo de proyecto guardado con éxito.';

                addToast(toastTitle, toastMsg, 'success');

                const refreshed = await api.get(`/projects/${currentProject.uuid}/detail`);
                if (refreshed.data) {
                    populateTeamFromProject(refreshed.data);
                }

                const refreshedGroupUuid =
                    refreshed.data?.grupo_investigacion_uuid ??
                    refreshed.data?.grupoInvestigacionUuid ??
                    refreshed.data?.grupo_investigacion ??
                    refreshed.data?.grupoInvestigacion ??
                    null;
                const hasGroup =
                    !!(refreshed.data?.tiene_grupo_investigacion ?? refreshed.data?.tieneGrupoInvestigacion ?? false) ||
                    !!refreshedGroupUuid;

                setCurrentProject((prev: any) => ({
                    ...prev,
                    investigadores: refreshed.data?.investigadores || [],
                    tieneGrupoInvestigacion: hasGroup,
                    grupoInvestigacion: refreshed.data?.grupo_investigacion ?? refreshed.data?.grupoInvestigacion ?? null,
                    grupoInvestigacionUuid: refreshedGroupUuid,
                }));
                window.dispatchEvent(
                    new CustomEvent('diitra-project-team-updated', {
                        detail: {
                            projectUuid: currentProject.uuid,
                            team: refreshed.data?.investigadores || [],
                        },
                    })
                );
                await changeRequests.fetchTeamChangeRequests(currentProject.uuid);
            } else {
                addToast('Error al Guardar', res.data.message || 'Error al guardar los cambios.', 'error');
            }
        } catch (err: any) {
            console.error('[DIITRA] Error al guardar equipo de trabajo', err);
            const errMsg = err.response?.data?.message || err.response?.data?.error || 'Ocurrió un error inesperado al guardar.';
            addToast('Error al Guardar', errMsg, 'error');
        } finally {
            setIsSavingTeam(false);
        }
    };

    const handleSelectModalidad = async (newMod: 'INDIVIDUAL' | 'EQUIPO' | 'GRUPO') => {
        if (newMod === modalidadEquipo) return;

        if (newMod === 'INDIVIDUAL') {
            const activeMembers = investigadores.filter(m => m.activo !== false);
            if (activeMembers.length > 1) {
                const confirmed = await confirm({
                    title: 'Cambiar a Modalidad Individual',
                    message:
                        'La modalidad Individual es unipersonal y admite exclusivamente al Director del Proyecto. Al cambiar a Individual se conservará al Director y se removerán los demás integrantes. ¿Deseas proceder?',
                    confirmText: 'Conservar solo Director y Cambiar',
                    cancelText: 'Cancelar',
                });
                if (!confirmed) return;

                const dir =
                    investigadores.find(i => (isProjectDirector(i.rol) || i.esDirector) && i.activo !== false && !isStudentMember(i)) ||
                    investigadores.find(i => i.activo !== false && !isStudentMember(i)) ||
                    investigadores[0];
                setInvestigadores([{ ...dir, rol: PROJECT_ROLES.DIRECTOR, esDirector: true }]);
            }
            setTieneGrupo(false);
            setGrupoInvestigacion('');
            lastSyncedGroupRef.current = null;
            setModalidadEquipo('INDIVIDUAL');
            addToast('Modalidad Individual', 'Proyecto configurado en modalidad Individual (unipersonal).', 'info');
            return;
        }

        if (newMod === 'EQUIPO') {
            setTieneGrupo(false);
            setGrupoInvestigacion('');
            lastSyncedGroupRef.current = null;
            setModalidadEquipo('EQUIPO');
            addToast('Equipo de Proyecto', 'Modalidad Equipo de Proyecto activada. Ahora puedes gestionar libremente directores, co-investigadores y semilleristas.', 'info');
            return;
        }

        if (newMod === 'GRUPO') {
            setTieneGrupo(true);
            setModalidadEquipo('GRUPO');
            addToast('Modalidad Asociativa', 'Modalidad Asociativa activada. Selecciona un grupo de investigación aprobado para sincronizar a sus miembros.', 'info');
        }
    };

    const handleToggleTieneGrupo = async (val: boolean) => {
        if (val) {
            await handleSelectModalidad('GRUPO');
        } else {
            const activeCount = investigadores.filter(m => m.activo !== false).length;
            await handleSelectModalidad(activeCount > 1 ? 'EQUIPO' : 'INDIVIDUAL');
        }
    };

    const handleAddMember = async (newMember: any) => {
        if (modalidadEquipo === 'GRUPO' || tieneGrupo) {
            addToast('Acción no permitida', 'En proyectos asociativos la nómina proviene del grupo de investigación institucional.', 'warning');
            return;
        }

        if (modalidadEquipo === 'INDIVIDUAL') {
            const confirmed = await confirm({
                title: 'Cambiar a Equipo de Proyecto',
                message:
                    "El proyecto se encuentra en modalidad Individual (unipersonal). Para incorporar más investigadores o semilleristas, el proyecto cambiará a modalidad 'Equipo de Proyecto'. ¿Deseas continuar?",
                confirmText: 'Cambiar a Equipo y Añadir',
                cancelText: 'Cancelar',
            });
            if (!confirmed) return;
            setModalidadEquipo('EQUIPO');
        }

        const cedula = (newMember.cedula || '').trim();
        if (!cedula) return;

        const exists = investigadores.some(inv => (inv.cedula || '').trim().toLowerCase() === cedula.toLowerCase());
        if (exists) {
            addToast('Ya registrado', 'Esta persona ya forma parte del equipo de investigación.', 'warning');
            return;
        }

        const hasDirectorAlready = investigadores.some(inv => !isStudentMember(inv) && (isProjectDirector(inv.rol) || inv.esDirector));
        const adjusted = { ...newMember };
        if (isStudentMember(adjusted)) {
            adjusted.rol = PROJECT_ROLES.SEMILLERISTA;
            adjusted.esDirector = false;
        } else if (hasDirectorAlready && isProjectDirector(adjusted.rol)) {
            adjusted.rol = PROJECT_ROLES.CO_INVESTIGADOR;
            adjusted.esDirector = false;
        }

        setInvestigadores(prev => [...prev, adjusted]);
        addToast('Integrante añadido', `${newMember.nombre} se incorporó al equipo del proyecto. Recuerda guardar los cambios.`, 'success');
    };

    return {
        investigadores,
        setInvestigadores,
        hasActiveDirector,
        tieneGrupo,
        setTieneGrupo,
        grupoInvestigacion,
        setGrupoInvestigacion,
        availableGroups,
        approvedGroups,
        isSyncingGroupMembers,
        isSavingTeam,
        teamMessage,
        canReviewTeamChanges,
        isHistoryExpanded,
        setIsHistoryExpanded,
        detailGroup,
        setDetailGroup,
        isGroupDetailOpen,
        dominios,
        carreras,
        lines,
        ...changeRequests,
        ...transfer,
        handleOpenGroupDetail,
        handleCloseGroupDetail,
        handleSyncGroupMembers,
        handleUpdateMember,
        handleRemoveMember,
        handleAddMember,
        handleSaveTeam,
        modalidadEquipo,
        setModalidadEquipo,
        handleSelectModalidad,
        handleToggleTieneGrupo,
        populateTeamFromProject,
        formatCareerName,
    };
}
