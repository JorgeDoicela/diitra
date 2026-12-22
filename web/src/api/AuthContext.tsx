import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from './axios_config';
import { RBAC_ROLES, normalizeRoleCode } from '../core/auth/rbacRoles';
import { invalidateAllCatalogs } from '../core/catalogs';
import { clearAcademicPeriodsCache } from '../core/periods';

interface User {
    id_referencia: string;
    nombre_completo: string;
    role: string;
    tipo_usuario: string;
    permissions: string[];
    administrador: boolean;
    es_super_admin?: boolean;
    roles: string[];
    usuario?: string;
    id_usuario?: number;
    id?: number;
    id_sigafi?: string;
    idSigafi?: string;
    cedula?: string;
    role_codes?: string[];
    acepto_lopdp?: boolean;
    total_revisiones?: number;
    total_certificados?: number;
}

export type WorkspaceViewMode = 'admin' | 'researcher';

const VIEW_MODE_STORAGE_PREFIX = 'diitra_view_mode';

const getViewModeStorageKey = (user: User | null): string => {
    const id = user?.id_referencia || user?.id_sigafi || user?.id_usuario?.toString();
    return id ? `${VIEW_MODE_STORAGE_PREFIX}:${id}` : VIEW_MODE_STORAGE_PREFIX;
};

const readStoredViewMode = (user: User | null): WorkspaceViewMode => {
    if (!user) return 'admin';
    try {
        const saved = localStorage.getItem(getViewModeStorageKey(user));
        return saved === 'researcher' || saved === 'admin' ? saved : 'admin';
    } catch {
        return 'admin';
    }
};

interface AuthContextType {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (credentials: any) => Promise<User>;
    loginWithMicrosoft: (idToken: string) => Promise<User>;
    magicLogin: (token: string) => Promise<{ user: User; pin: string | null; token: string }>;
    confirmMagicLogin: (user: User, token: string) => Promise<void>;
    handoffLogin: (pin: string) => Promise<User>;
    logout: () => Promise<void>;
    refreshUser: () => Promise<void>;
    hasPermission: (module: string, operation: string) => boolean;
    roles: string[];
    isSuperAdmin: boolean;
    isAdmin: boolean;
    isDocente: boolean;
    isEstudiante: boolean;
    isRevisor: boolean;
    roleDisplayName: string;
    viewMode: WorkspaceViewMode;
    canSwitchViewMode: boolean;
    isAdminView: boolean;
    setViewMode: (mode: WorkspaceViewMode) => void;
    toggleViewMode: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [preferredViewMode, setPreferredViewMode] = useState<WorkspaceViewMode>('admin');

    const applyAuthenticatedUser = useCallback((authenticatedUser: User) => {
        setPreferredViewMode(readStoredViewMode(authenticatedUser));
        setUser(authenticatedUser);
    }, []);

    const refreshUser = useCallback(async () => {
        if (!localStorage.getItem('diitra_logged_in')) {
            setUser(null);
            setIsLoading(false);
            return;
        }
        try {
            const response = await api.get('/auth/me');
            const data = response.data;
            const normalizedRoles = data.role_codes || data.roleCodes || data.roles || [];
            const normalized: User = {
                ...data,
                roles: normalizedRoles,
                role: normalizedRoles[0] || data.role,
                permissions: Array.isArray(data.permissions) ? data.permissions : [],
                es_super_admin: Boolean(data.es_super_admin ?? data.esSuperAdmin),
                acepto_lopdp: data.acepto_lopdp !== undefined ? data.acepto_lopdp : data.aceptoLopdp,
                total_revisiones: data.total_revisiones ?? 0,
                total_certificados: data.total_certificados ?? 0
            };
            applyAuthenticatedUser(normalized);
        } catch (error: any) {
            setUser(null);
            setPreferredViewMode('admin');
            localStorage.removeItem('diitra_logged_in');
        } finally {
            setIsLoading(false);
        }
    }, [applyAuthenticatedUser]);

    useEffect(() => {
        // Ejecución única al montar el proveedor
        refreshUser();
    }, [refreshUser]);

    const login = async (credentials: any) => {
        const response = await api.post('/auth/login', credentials);
        const data = response.data;

        // Normalizar los roles para usar los códigos de roles (role_codes) en lugar de los nombres descriptivos.
        // Esto mantiene la coherencia entre el estado posterior al login y el obtenido al refrescar la página.
        const normalizedUser: User = {
            ...data,
            roles: data.role_codes || data.roles || [],
            role: data.role_codes?.[0] || data.role,
            es_super_admin: Boolean(data.es_super_admin ?? data.esSuperAdmin),
            acepto_lopdp: data.acepto_lopdp !== undefined ? data.acepto_lopdp : data.aceptoLopdp
        };

        applyAuthenticatedUser(normalizedUser);
        localStorage.setItem('diitra_logged_in', 'true');
        return normalizedUser;
    };

    const loginWithMicrosoft = async (idToken: string) => {
        const response = await api.post('/auth/microsoft-login', { idToken });
        const data = response.data;

        const normalizedUser: User = {
            ...data,
            roles: data.role_codes || data.roles || [],
            role: data.role_codes?.[0] || data.role,
            es_super_admin: Boolean(data.es_super_admin ?? data.esSuperAdmin),
            acepto_lopdp: data.acepto_lopdp !== undefined ? data.acepto_lopdp : data.aceptoLopdp
        };

        applyAuthenticatedUser(normalizedUser);
        localStorage.setItem('diitra_logged_in', 'true');
        return normalizedUser;
    };

    const magicLogin = async (token: string) => {
        const response = await api.post('/auth/magic-login', { token });
        const { auth, pin } = response.data;

        const normalizedUser: User = {
            ...auth,
            roles: auth.role_codes || auth.roles || [],
            role: auth.role_codes?.[0] || auth.role,
            es_super_admin: Boolean(auth.es_super_admin ?? auth.esSuperAdmin),
            acepto_lopdp: auth.acepto_lopdp !== undefined ? auth.acepto_lopdp : auth.aceptoLopdp
        };

        // Retornamos sin iniciar la sesión en este dispositivo de forma automática.
        // La sesión se establecerá explícitamente cuando el usuario confirme el acceso.
        return { user: normalizedUser, pin: pin || null, token: auth.token };
    };

    const confirmMagicLogin = async (user: User, token: string) => {
        await api.post('/auth/magic-confirm', { token });
        applyAuthenticatedUser(user);
        localStorage.setItem('diitra_logged_in', 'true');
    };

    const handoffLogin = async (pin: string) => {
        const response = await api.post('/auth/magic-handoff', { pin });
        const data = response.data;

        const normalizedUser: User = {
            ...data,
            roles: data.role_codes || data.roles || [],
            role: data.role_codes?.[0] || data.role,
            es_super_admin: Boolean(data.es_super_admin ?? data.esSuperAdmin),
            acepto_lopdp: data.acepto_lopdp !== undefined ? data.acepto_lopdp : data.aceptoLopdp
        };

        applyAuthenticatedUser(normalizedUser);
        localStorage.setItem('diitra_logged_in', 'true');
        return normalizedUser;
    };

    const logout = async () => {
        // 1. Limpieza local inmediata para que la UI responda al instante (milisegundos)
        setUser(null);
        localStorage.removeItem('diitra_logged_in');
        localStorage.removeItem('web_push_active');
        invalidateAllCatalogs();
        clearAcademicPeriodsCache();

        // 2. Ejecutar desuscripción y logout en segundo plano de forma no bloqueante
        (async () => {
            try {
                const logoutTasks: Promise<any>[] = [];

                if ('serviceWorker' in navigator && 'PushManager' in window) {
                    // getRegistration() no bloquea la ejecución si el service worker no está listo
                    const registration = await navigator.serviceWorker.getRegistration();
                    if (registration) {
                        const subscription = await registration.pushManager.getSubscription();
                        if (subscription) {
                            const subJson = subscription.toJSON();
                            const tokenString = `${subJson.endpoint}|${subJson.keys?.p256dh || ''}|${subJson.keys?.auth || ''}`;
                            logoutTasks.push(
                                api.post('/Admin/notifications/unsubscribe', { device_token: tokenString })
                                    .catch(e => console.error('Error unsubscribing push on server:', e))
                            );
                            logoutTasks.push(
                                subscription.unsubscribe()
                                    .catch(e => console.error('Error unsubscribing browser push:', e))
                            );
                        }
                    }
                }

                // Cierre de sesión en el backend
                logoutTasks.push(api.post('/auth/logout').catch(() => { }));

                await Promise.all(logoutTasks);
            } catch (err) {
                console.error('Error procesando deslogueo en segundo plano:', err);
            }
        })();
    };

    const hasPermission = useCallback((module: string, operation: string): boolean => {
        if (!user) return false;
        if (user.es_super_admin) return true;
        if (!user.permissions) return false;
        const target = `${module}:${operation}`.toLowerCase();
        return user.permissions.some(p => p.toLowerCase() === target);
    }, [user]);

    const roles = React.useMemo(() => {
        if (!user) return [];
        const rawRoles = user.roles || (user.role ? [user.role] : []);
        return rawRoles.map(normalizeRoleCode).filter(Boolean);
    }, [user]);

    const isSuperAdmin = React.useMemo(() => {
        return Boolean(user?.es_super_admin);
    }, [user]);

    const isAdmin = React.useMemo(() => {
        return isSuperAdmin || Boolean(user?.administrador || roles.includes(RBAC_ROLES.ADMIN));
    }, [user, roles, isSuperAdmin]);

    const canSwitchViewMode = isAdmin;
    const viewMode: WorkspaceViewMode = canSwitchViewMode ? preferredViewMode : 'researcher';
    const isAdminView = canSwitchViewMode && viewMode === 'admin';

    const setViewMode = useCallback((mode: WorkspaceViewMode) => {
        if (!canSwitchViewMode) return;
        setPreferredViewMode(mode);
        try {
            localStorage.setItem(getViewModeStorageKey(user), mode);
        } catch {
            // Ignorar si el almacenamiento local no está disponible
        }
    }, [canSwitchViewMode, user]);

    const toggleViewMode = useCallback(() => {
        setViewMode(viewMode === 'admin' ? 'researcher' : 'admin');
    }, [setViewMode, viewMode]);

    const isDocente = React.useMemo(() => {
        return roles.includes(RBAC_ROLES.DOCENTE);
    }, [roles]);

    const isEstudiante = React.useMemo(() => {
        if (isAdmin) return false;
        return roles.includes(RBAC_ROLES.ESTUDIANTE) || roles.includes('estudiante');
    }, [roles, isAdmin]);

    const isRevisor = React.useMemo(() => {
        return roles.includes(RBAC_ROLES.REVISOR_EXTERNO) || roles.includes('diitra_revisor') || roles.includes('diitra_externo');
    }, [roles]);

    const roleDisplayName = React.useMemo(() => {
        if (canSwitchViewMode && viewMode === 'researcher') return 'Investigador';
        if (isSuperAdmin) return 'Super Administrador';
        if (isAdmin) return 'Administrador';
        if (isDocente) return 'Investigador';
        if (isEstudiante) return 'Estudiante';
        if (isRevisor) return 'Revisor';
        return 'Usuario';
    }, [canSwitchViewMode, viewMode, isSuperAdmin, isAdmin, isDocente, isEstudiante, isRevisor]);

    return (
        <AuthContext.Provider value={{
            user,
            isAuthenticated: !!user,
            isLoading,
            login,
            loginWithMicrosoft,
            magicLogin,
            confirmMagicLogin,
            handoffLogin,
            logout,
            refreshUser,
            hasPermission,
            roles,
            isSuperAdmin,
            isAdmin,
            isDocente,
            isEstudiante,
            isRevisor,
            roleDisplayName,
            viewMode,
            canSwitchViewMode,
            isAdminView,
            setViewMode,
            toggleViewMode
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
