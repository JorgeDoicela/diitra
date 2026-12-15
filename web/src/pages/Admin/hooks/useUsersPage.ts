import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../api/axios_config';
import { useFormDraft, useExternalDraft } from '../../../core/drafts';

export interface ManagedUser {
    id_profesor: string;
    nombre_completo: string;
    email: string;
    user_uuid: string;
    type: string;
    roles: string[];
    role_codes: string[];
    orcid_id?: string;
    firma_habilitada: boolean;
    horas_investigacion?: number;
    horas_asignadas?: number;
    tiene_horas_investigacion?: boolean;
    departamento?: string;
    cargo_instituto?: string;
    tipo_contrato?: string;
    carrera?: string;
    nivel?: string;
    es_graduado?: boolean;
    es_instituto?: boolean;
}

export interface Role {
    id_rol: number;
    nombre: string;
    codigo_rol: string;
}

export interface PendingUserDraft {
    type: 'edit';
    uuid: string;
    userName: string;
    timestamp: number;
}

export interface PendingExternalDraft {
    name: string;
    timestamp: number;
}

export interface ConfirmDialog {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
    type: 'danger' | 'warning' | 'info' | 'success';
}

export interface ExternalForm {
    cedula: string;
    nombres: string;
    apellidos: string;
    email: string;
    especialidad: string;
    grado_academico: string;
    institucion: string;
    orcid_id: string;
}

export const useUsersPage = () => {
    const [users, setUsers] = useState<ManagedUser[]>([]);
    const [roles, setRoles] = useState<Role[]>([]);
    const [search, setSearch] = useState('');
    const [searchParams, setSearchParams] = useSearchParams();
    const searchInputRef = useRef<HTMLInputElement>(null);
    const lastOpenedUuidRef = useRef<string | null>(null);
    const openedAtRef = useRef<number>(0);
    const isOverlayMouseDownRef = useRef(false);
    const typeParam = searchParams.get('type');
    const userType: 'DOCENTE' | 'ADMINISTRATIVO' | 'ESTUDIANTE' | 'EXTERNO' = 
        (typeParam === 'DOCENTE' || typeParam === 'ADMINISTRATIVO' || typeParam === 'ESTUDIANTE' || typeParam === 'EXTERNO') ? typeParam : 'DOCENTE';
    const openUuid = searchParams.get('open');

    // Subfiltros de segmentación
    const [soloConHoras, setSoloConHoras] = useState(true);
    const [estadoEstudiante, setEstadoEstudiante] = useState<'ACTIVO' | 'GRADUADO' | 'TODOS'>('ACTIVO');
    const [origenEstudiante, setOrigenEstudiante] = useState<'INSTITUTO' | 'CONDUCCION' | 'TODOS'>('INSTITUTO');
    const [departamento, setDepartamento] = useState('');

    const setUserType = (type: 'DOCENTE' | 'ADMINISTRATIVO' | 'ESTUDIANTE' | 'EXTERNO') => {
        setSearch('');
        setDetailUser(null);
        setPage(1);
        lastOpenedUuidRef.current = null;
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            next.set('type', type);
            next.delete('open');
            return next;
        });
    };

    const [page, setPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [pageSize] = useState(10);

    const [loading, setLoading] = useState(false);
    const [updating, setUpdating] = useState<string | null>(null);
    const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
    const [detailUser, setDetailUser] = useState<ManagedUser | null>(null);
    const [lastActiveUserId, setLastActiveUserId] = useState<string | null>(null);
    const [showExternalForm, setShowExternalForm] = useState(false);
    const [error, setError] = useState('');

    const [confirmDialog, setConfirmDialog] = useState<ConfirmDialog>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: () => { },
        type: 'warning'
    });

    const emptyExternalForm = useMemo<ExternalForm>(
        () => ({
            cedula: '',
            nombres: '',
            apellidos: '',
            email: '',
            especialidad: '',
            grado_academico: '',
            institucion: '',
            orcid_id: '',
        }),
        []
    );

    const [externalForm, setExternalForm] = useState<ExternalForm>(emptyExternalForm);

    // Researcher profile metadata external draft
    const {
        latestDraft: rawUserDraft,
        discardDraft: discardExternalUserDraft,
    } = useExternalDraft('user-profile:edit:');

    const pendingUserDraft: PendingUserDraft | null = rawUserDraft
        ? {
              type: 'edit',
              uuid: rawUserDraft.entityId || rawUserDraft.draftId.replace('user-profile:edit:', ''),
              userName: rawUserDraft.label,
              timestamp: rawUserDraft.timestamp,
          }
        : null;

    // External reviewer registration draft
    const {
        latestDraft: rawExternalDraft,
        discardDraft: discardExternalFormDraftMeta,
    } = useExternalDraft('external-evaluator:new');

    const pendingExternalDraft: PendingExternalDraft | null = rawExternalDraft
        ? {
              name: rawExternalDraft.label,
              timestamp: rawExternalDraft.timestamp,
          }
        : null;

    const handleRestoreExternalPayload = useCallback((restored: ExternalForm) => {
        setExternalForm({
            cedula: typeof restored.cedula === 'string' ? restored.cedula : '',
            nombres: typeof restored.nombres === 'string' ? restored.nombres : '',
            apellidos: typeof restored.apellidos === 'string' ? restored.apellidos : '',
            email: typeof restored.email === 'string' ? restored.email : '',
            especialidad: typeof restored.especialidad === 'string' ? restored.especialidad : '',
            grado_academico: typeof restored.grado_academico === 'string' ? restored.grado_academico : '',
            institucion: typeof restored.institucion === 'string' ? restored.institucion : '',
            orcid_id: typeof restored.orcid_id === 'string' ? restored.orcid_id : '',
        });
    }, []);

    const [restoreUserDraftOnOpen, setRestoreUserDraftOnOpen] = useState(false);
    const [restoreExternalDraftOnOpen, setRestoreExternalDraftOnOpen] = useState(false);

    const externalDraft = useFormDraft<ExternalForm>({
        draftId: 'external-evaluator:new',
        data: externalForm,
        baseline: emptyExternalForm,
        enabled: showExternalForm,
        mode: 'prompt',
        restoreOnOpen: restoreExternalDraftOnOpen,
        actionType: 'new',
        getLabel: f => `${f.nombres} ${f.apellidos}`.trim() || 'Evaluador sin nombre',
        onRestore: handleRestoreExternalPayload,
        onReset: () => setExternalForm(emptyExternalForm),
    });
    const {
        isRestored: isExternalDraftRestored,
        clear: clearExternalDraft,
        discard: discardActiveExternalDraft,
    } = externalDraft;

    const fetchUsers = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                search,
                type: userType,
                page: String(page),
                pageSize: String(pageSize),
                soloConHoras: String(soloConHoras),
                estadoEstudiante,
                origenEstudiante,
                departamento
            });
            const response = await api.get(`/Admin/users?${params.toString()}`);
            const items: ManagedUser[] = response.data.items;
            setUsers(items);
            setTotalCount(response.data.total_count);
            setTotalPages(response.data.total_pages);
        } catch (error) {
            console.error('Error fetching users:', error);
        } finally {
            setLoading(false);
        }
    };

    // Deep-link from CommandPalette
    useEffect(() => {
        if (!openUuid) {
            lastOpenedUuidRef.current = null;
            return;
        }
        if (openUuid === lastOpenedUuidRef.current) return;
        lastOpenedUuidRef.current = openUuid; // Synchronous ref assignment to prevent race-conditions on fast re-renders
        let cancelled = false;

        const resolveOpenUser = async () => {
            try {
                const res = await api.get(
                    `/Admin/users?search=${encodeURIComponent(openUuid)}&type=${userType}&page=1&pageSize=5`
                );
                if (cancelled) return;

                const items: ManagedUser[] = res.data.items ?? [];
                const searchLower = openUuid.trim().toLowerCase();
                const target = items.find(
                    u => 
                        (u.id_profesor && u.id_profesor.trim().toLowerCase() === searchLower) ||
                        (u.user_uuid && u.user_uuid.trim().toLowerCase() === searchLower)
                ) ?? items[0];

                if (target) {
                    setDetailUser(target);
                    setSearch(target.id_profesor || target.nombre_completo);
                    setPage(1);
                    openedAtRef.current = Date.now();
                    setLastActiveUserId(null);
                }
            } catch (err) {
                console.error('[resolveOpenUser] Error en petición API:', err);
            }
        };

        resolveOpenUser();
        return () => { 
            cancelled = true; 
            lastOpenedUuidRef.current = null; // Permite que re-montajes de React StrictMode vuelvan a ejecutar la petición
        };
    }, [openUuid, userType]);

    const handleCloseDetail = () => {
        if (Date.now() - openedAtRef.current < 300) {
            return;
        }
        if (detailUser) {
            setLastActiveUserId(detailUser.id_profesor);
        }
        setDetailUser(null);
        lastOpenedUuidRef.current = null;
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            next.delete('open');
            return next;
        }, { replace: true });
    };

    const [availableDepartments, setAvailableDepartments] = useState<string[]>([]);

    const fetchRoles = async () => {
        try {
            const response = await api.get('/Admin/roles');
            setRoles(response.data);
        } catch (error) {
            console.error('Error fetching roles:', error);
        }
    };

    const fetchDepartments = async () => {
        try {
            const response = await api.get('/Admin/departments');
            setAvailableDepartments(response.data);
        } catch (error) {
            console.error('Error fetching departments:', error);
        }
    };

    useEffect(() => {
        fetchRoles();
        fetchDepartments();
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const activeEl = document.activeElement;
            if (activeEl && (
                activeEl.tagName === 'INPUT' ||
                activeEl.tagName === 'TEXTAREA' ||
                activeEl.tagName === 'SELECT' ||
                activeEl.getAttribute('contenteditable') === 'true'
            )) {
                return;
            }

            if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
                e.preventDefault();
                searchInputRef.current?.focus();
                searchInputRef.current?.select();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    useEffect(() => {
        setPage(1);
    }, [search, userType, soloConHoras, estadoEstudiante, origenEstudiante, departamento]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchUsers();
        }, 300);
        return () => clearTimeout(timer);
    }, [search, userType, page, soloConHoras, estadoEstudiante, origenEstudiante, departamento]);

    // Researcher profile draft handlers
    const handleRestoreUserDraft = () => {
        if (!pendingUserDraft) return;
        setRestoreUserDraftOnOpen(true);
        const user = users.find(u => u.user_uuid === pendingUserDraft.uuid);
        if (user) {
            setSelectedUser(user);
        } else {
            // Partial user since UserProfileModal only needs uuid and name
            setSelectedUser({
                user_uuid: pendingUserDraft.uuid,
                nombre_completo: pendingUserDraft.userName,
                id_profesor: '',
                email: '',
                type: '',
                roles: [],
                role_codes: [],
                firma_habilitada: false
            } as any);
        }
    };

    const handleDiscardUserDraft = () => {
        discardExternalUserDraft();
    };

    // External reviewer draft handlers
    const handleRestoreExternalDraft = () => {
        setRestoreExternalDraftOnOpen(true);
        setShowExternalForm(true);
    };

    const handleDiscardExternalDraft = () => {
        if (showExternalForm) {
            discardActiveExternalDraft();
        } else {
            discardExternalFormDraftMeta();
            setExternalForm(emptyExternalForm);
        }
    };

    const handleCloseExternalModal = () => {
        const hasChanges = Object.values(externalForm).some(v => v.trim() !== '');
        if (hasChanges) {
            setConfirmDialog({
                isOpen: true,
                title: 'Salir del Formulario',
                message: 'Sus cambios se conservarán automáticamente como borrador local para continuar más tarde.',
                type: 'warning',
                onConfirm: () => {
                    setShowExternalForm(false);
                    setRestoreExternalDraftOnOpen(false);
                    setExternalForm(emptyExternalForm);
                    setConfirmDialog(p => ({ ...p, isOpen: false }));
                }
            });
        } else {
            setShowExternalForm(false);
            setRestoreExternalDraftOnOpen(false);
        }
    };

    const toggleRole = async (userId: string, roleCode: string, hasRole: boolean) => {
        setUpdating(`${userId}-${roleCode}`);
        try {
            if (hasRole) {
                await api.post('/Admin/roles/revoke', { id_usuario: userId, role_code: roleCode, user_type: userType });
            } else {
                await api.post('/Admin/roles/assign', { id_usuario: userId, role_code: roleCode, user_type: userType });
            }
            await fetchUsers();
        } catch (error) {
            console.error('Error updating role:', error);
        } finally {
            setUpdating(null);
        }
    };

    const handleRoleToggle = (userId: string, userName: string, roleCode: string, roleName: string, hasRole: boolean) => {
        setConfirmDialog({
            isOpen: true,
            title: hasRole ? 'Revocar Rol' : 'Asignar Rol',
            message: hasRole
                ? `¿Está seguro de revocar el rol "${roleName}" al usuario "${userName}"?`
                : `¿Está seguro de asignar el rol "${roleName}" al usuario "${userName}"?`,
            type: hasRole ? 'danger' : 'success',
            onConfirm: async () => {
                await toggleRole(userId, roleCode, hasRole);
            }
        });
    };

    const handleRegisterExternal = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        const registeredCedula = externalForm.cedula;
        const registeredNombre = `${externalForm.nombres} ${externalForm.apellidos}`.toUpperCase().trim();
        try {
            await api.post('/Admin/external', externalForm);
            clearExternalDraft();
            setShowExternalForm(false);
            setExternalForm({ cedula: '', nombres: '', apellidos: '', email: '', especialidad: '', grado_academico: '', institucion: '', orcid_id: '' });
            await fetchUsers();

            setConfirmDialog({
                isOpen: true,
                title: 'Evaluador Registrado con Éxito',
                message: `El evaluador externo "${registeredNombre}" ha sido registrado en el sistema.\n\n` +
                    `Credenciales de acceso convencional por defecto:\n` +
                    `• Usuario: ${registeredCedula}\n` +
                    `• Contraseña temporal: Diitra2026*\n\n` +
                    `Nota: Por favor comparta estas credenciales con el evaluador por si prefiere acceder utilizando el inicio de sesión convencional con contraseña.`,
                type: 'success',
                onConfirm: () => { }
            });
        } catch (err: any) {
            console.error('Error registering external:', err);
            const serverMsg = err?.response?.data?.message || err?.response?.data?.title || 'Error al registrar el evaluador.';
            setError(serverMsg);
        }
    };

    return {
        users,
        roles,
        search,
        setSearch,
        userType,
        setUserType,
        soloConHoras,
        setSoloConHoras,
        estadoEstudiante,
        setEstadoEstudiante,
        origenEstudiante,
        setOrigenEstudiante,
        departamento,
        setDepartamento,
        availableDepartments,
        page,
        setPage,
        pageSize,
        totalCount,
        totalPages,
        loading,
        updating,
        selectedUser,
        setSelectedUser,
        detailUser,
        setDetailUser,
        lastActiveUserId,
        setLastActiveUserId,
        showExternalForm,
        setShowExternalForm,
        error,
        setError,
        pendingUserDraft,
        restoreUserDraftOnOpen,
        setRestoreUserDraftOnOpen,
        isExternalDraftRestored,
        externalDraft,
        pendingExternalDraft,
        confirmDialog,
        setConfirmDialog,
        externalForm,
        setExternalForm,
        searchInputRef,
        isOverlayMouseDownRef,
        fetchUsers,
        handleCloseDetail,
        handleRestoreUserDraft,
        handleDiscardUserDraft,
        handleRestoreExternalDraft,
        handleDiscardExternalDraft,
        handleCloseExternalModal,
        handleRoleToggle,
        handleRegisterExternal
    };
};
