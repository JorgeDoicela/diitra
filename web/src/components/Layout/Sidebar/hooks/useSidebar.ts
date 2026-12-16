import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, ClipboardList, PenTool, BarChart3, ShieldCheck, Users, Activity, Mail, Bell, Calendar, Award, Gavel, FileCode2, FileText, Sparkles, MessageSquarePlus, Inbox } from 'lucide-react';
import { useAuth, type WorkspaceViewMode } from '../../../../api/AuthContext';
import { useNotifications } from '../../../../api/NotificationsContext';
import api from '../../../../api/axios_config';
import type { MenuItem, SidebarProject, NotificationItem } from '../types';

const NOTIF_PANEL_WIDTH = 380;
const SIDEBAR_WIDTH = 248;
const SIDEBAR_REOPEN_WIDTH = 212;
const SIDEBAR_WIDTH_MAX = 368;
const SIDEBAR_AUTO_COLLAPSE_AT = 140;
const SIDEBAR_OPEN_MIN = 160;
const COLLAPSE_VISIBLE_RATIO = 0.72;
const COLLAPSE_INSTANT_RATIO = 0.9;
const DRAG_CLICK_THRESHOLD = 4;
const SIDEBAR_TRANSITION_MS = 280;
const SIDEBAR_COLLAPSE_MS = 420;

interface UseSidebarProps {
    isCollapsed: boolean;
    onCollapse: () => void;
    onExpand: () => void;
}

export const useSidebar = ({ isCollapsed, onCollapse, onExpand }: UseSidebarProps) => {
    const { logout, hasPermission, roles, isSuperAdmin, isAdmin, isAdminView, canSwitchViewMode, viewMode, setViewMode, isDocente, isEstudiante, isRevisor, user, roleDisplayName } = useAuth();
    const effectiveIsAdmin = isAdminView;
    const effectiveIsSuperAdmin = isSuperAdmin && isAdminView;
    const effectiveIsDocente = isDocente || (canSwitchViewMode && !isAdminView);
    const navigate = useNavigate();
    const location = useLocation();

    const isMac = typeof window !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
    const searchShortcut = isMac ? '⌥K' : 'Alt+K';

    const [expandedWidth, setExpandedWidth] = useState(() => {
        const saved = localStorage.getItem('sidebar_width');
        const parsed = saved ? parseInt(saved, 10) : SIDEBAR_WIDTH;
        if (!Number.isFinite(parsed)) return SIDEBAR_WIDTH;
        if (parsed < SIDEBAR_WIDTH) return SIDEBAR_REOPEN_WIDTH;
        return Math.min(SIDEBAR_WIDTH_MAX, parsed);
    });

    const prevCollapsedRef = useRef(isCollapsed);
    const skipNextExpandEffectRef = useRef(false);
    const [isDragging, setIsDragging] = useState(false);
    const [isClosingAnim, setIsClosingAnim] = useState(false);
    const [peekWidth, setPeekWidth] = useState<number | null>(null);
    const peekWidthRef = useRef<number | null>(null);

    const setPeek = (w: number | null) => {
        peekWidthRef.current = w;
        setPeekWidth(w);
    };

    const desktopWidth = peekWidth ?? (isCollapsed ? 0 : expandedWidth);
    const contentWidth = peekWidth ?? (isCollapsed ? SIDEBAR_WIDTH : expandedWidth);
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    const sidebarReveal = isDesktop
        ? Math.min(1, Math.max(0, desktopWidth / expandedWidth))
        : 1;
    const isSidebarClosing = isDesktop && sidebarReveal < 1;

    const bellRef = useRef<HTMLButtonElement>(null);
    const [notifPanelPos, setNotifPanelPos] = useState({ bottom: 0, left: 0, width: NOTIF_PANEL_WIDTH });
    const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
    const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

    const updateNotifPanelPos = useCallback(() => {
        if (!bellRef.current) return;
        const rect = bellRef.current.getBoundingClientRect();
        const panelWidth = Math.min(NOTIF_PANEL_WIDTH, window.innerWidth - 24);
        const bellCenterX = rect.left + rect.width / 2;
        const left = Math.min(
            Math.max(bellCenterX - panelWidth / 2, 16),
            window.innerWidth - panelWidth - 16
        );
        setNotifPanelPos({
            bottom: window.innerHeight - rect.top + 10,
            left,
            width: panelWidth
        });
    }, []);

    useEffect(() => {
        if (!isNotificationsOpen) return;
        updateNotifPanelPos();
        window.addEventListener('resize', updateNotifPanelPos);
        window.addEventListener('scroll', updateNotifPanelPos, true);
        return () => {
            window.removeEventListener('resize', updateNotifPanelPos);
            window.removeEventListener('scroll', updateNotifPanelPos, true);
        };
    }, [isNotificationsOpen, updateNotifPanelPos]);

    const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(
        location.pathname.startsWith('/analiticas')
    );
    const [isUsersOpen, setIsUsersOpen] = useState(
        location.pathname.startsWith('/usuarios')
    );
    const [isParametrosOpen, setIsParametrosOpen] = useState(
        location.pathname.startsWith('/parametros-normativos')
    );
    const isInnovacionWorkspace = location.pathname.includes('/protocolo-innovacion');
    const [isInvestigacionOpen, setIsInvestigacionOpen] = useState(
        !isInnovacionWorkspace && (location.pathname === '/investigacion' || (location.pathname.startsWith('/investigacion/') && !location.pathname.startsWith('/investigacion/mis-proyectos') && !location.pathname.startsWith('/investigacion/adopcion')))
    );
    const [isMisProyectosOpen, setIsMisProyectosOpen] = useState(
        !isInnovacionWorkspace && location.pathname.startsWith('/investigacion/mis-proyectos')
    );
    const [isInnovacionOpen, setIsInnovacionOpen] = useState(
        location.pathname.startsWith('/innovacion') || isInnovacionWorkspace
    );
    const [isSolicitudesOpen, setIsSolicitudesOpen] = useState(
        location.pathname.startsWith('/solicitudes') || location.pathname.startsWith('/grupos') || location.pathname.startsWith('/investigacion/adopcion') || location.pathname.startsWith('/incidencias') || location.pathname.startsWith('/admin/incidencias')
    );
    const [sidebarProjects, setSidebarProjects] = useState<SidebarProject[]>([]);
    const [sidebarProjectsLoading, setSidebarProjectsLoading] = useState(false);
    const [showAllProjects, setShowAllProjects] = useState(false);

    const handleSwitchViewMode = useCallback((nextMode: WorkspaceViewMode) => {
        if (nextMode === viewMode) return;
        setViewMode(nextMode);

        const currentPath = location.pathname;
        if (nextMode === 'researcher') {
            const adminOnlyPrefixes = [
                '/usuarios',
                '/analiticas',
                '/emails',
                '/auditoria',
                '/lopdp',
                '/evaluacion-pares',
                '/admin',
                '/notificaciones'
            ];

            if (adminOnlyPrefixes.some(prefix => currentPath === prefix || currentPath.startsWith(`${prefix}/`))) {
                navigate('/dashboard', { replace: true });
                return;
            }
            if (currentPath === '/investigacion') {
                navigate('/investigacion/mis-proyectos', { replace: true });
                return;
            }
            if (currentPath.startsWith('/investigacion/') && !currentPath.startsWith('/investigacion/mis-proyectos') && !currentPath.startsWith('/investigacion/adopcion') && !currentPath.startsWith('/investigacion/revision-tecnica')) {
                navigate(currentPath.replace(/^\/investigacion\//, '/investigacion/mis-proyectos/'), { replace: true });
                return;
            }
            if (currentPath.startsWith('/investigacion/revision-tecnica')) {
                navigate('/investigacion/mis-proyectos', { replace: true });
            }
        } else {
            if (currentPath === '/investigacion/mis-proyectos') {
                navigate('/investigacion', { replace: true });
                return;
            }
            if (currentPath.startsWith('/investigacion/mis-proyectos/')) {
                navigate(currentPath.replace(/^\/investigacion\/mis-proyectos\//, '/investigacion/'), { replace: true });
            }
        }
    }, [viewMode, setViewMode, location.pathname, navigate]);

    const isFirstRender = useRef(true);

    const fetchSidebarProjects = useCallback(async () => {
        if (!user) return;
        try {
            setSidebarProjectsLoading(true);
            const endpoint = effectiveIsAdmin ? '/projects' : '/projects/my';
            const res = await api.get(endpoint);

            const sorted = (res.data || []).sort((a: any, b: any) => {
                const dateA = a.fecha_modificacion || a.fecha_registro || '';
                const dateB = b.fecha_modificacion || b.fecha_registro || '';
                return new Date(dateB).getTime() - new Date(dateA).getTime();
            });

            setSidebarProjects(sorted);
        } catch (err) {
            console.error('[DIITRA Sidebar] Error al cargar proyectos para el menú:', err);
        } finally {
            setSidebarProjectsLoading(false);
        }
    }, [user, effectiveIsAdmin]);

    useEffect(() => {
        if (!user) {
            setSidebarProjects([]);
            return;
        }
        fetchSidebarProjects();
    }, [user, effectiveIsAdmin, fetchSidebarProjects]);

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        if (location.pathname === '/investigacion' || location.pathname === '/investigacion/mis-proyectos') {
            fetchSidebarProjects();
        }
    }, [location.pathname, fetchSidebarProjects]);

    const [hasReviews, setHasReviews] = useState<boolean>(() => {
        return (user?.total_revisiones ?? 0) > 0;
    });
    const [hasCertificates, setHasCertificates] = useState<boolean>(() => {
        return (user?.total_certificados ?? 0) > 0;
    });

    useEffect(() => {
        if (user?.total_revisiones !== undefined) {
            setHasReviews(user.total_revisiones > 0);
        }
        if (user?.total_certificados !== undefined) {
            setHasCertificates(user.total_certificados > 0);
        }
    }, [user?.total_revisiones, user?.total_certificados]);

    // Sincronización en segundo plano para usuarios sin registros conocidos (incluye admin y superadmin)
    useEffect(() => {
        if (!user) return;

        let isMounted = true;
        if (!hasReviews) {
            api.get('/PeerReviews/my').then(res => {
                if (isMounted && Array.isArray(res.data) && res.data.length > 0) {
                    setHasReviews(true);
                }
            }).catch(() => {});
        }

        if (!hasCertificates) {
            api.get('/certificates/my-certificates').then(res => {
                if (isMounted && Array.isArray(res.data) && res.data.length > 0) {
                    setHasCertificates(true);
                }
            }).catch(() => {});
        }

        return () => { isMounted = false; };
    }, [user]);

    // Escuchar eventos globales del sistema para reactividad en tiempo real
    useEffect(() => {
        const handleReviewSubmitted = () => setHasReviews(true);
        const handleCertificateIssued = () => setHasCertificates(true);

        window.addEventListener('diitra-review-submitted', handleReviewSubmitted);
        window.addEventListener('diitra-certificate-issued', handleCertificateIssued);

        return () => {
            window.removeEventListener('diitra-review-submitted', handleReviewSubmitted);
            window.removeEventListener('diitra-certificate-issued', handleCertificateIssued);
        };
    }, []);

    useEffect(() => {
        const handleProjectsChanged = () => {
            fetchSidebarProjects();
        };
        window.addEventListener('diitra-projects-changed', handleProjectsChanged);
        return () => {
            window.removeEventListener('diitra-projects-changed', handleProjectsChanged);
        };
    }, [fetchSidebarProjects]);

    const collapseAllMenus = useCallback(() => {
        setIsAnalyticsOpen(false);
        setIsUsersOpen(false);
        setIsParametrosOpen(false);
        setIsInvestigacionOpen(false);
        setIsMisProyectosOpen(false);
        setIsInnovacionOpen(false);
        setIsSolicitudesOpen(false);
    }, []);

    useEffect(() => {
        if (location.pathname.startsWith('/analiticas')) {
            setIsAnalyticsOpen(true);
        }
        if (location.pathname.startsWith('/usuarios')) {
            setIsUsersOpen(true);
        }
        if (location.pathname.startsWith('/parametros-normativos')) {
            setIsParametrosOpen(true);
        }
        if (location.pathname.startsWith('/investigacion/mis-proyectos')) {
            setIsMisProyectosOpen(true);
        }
        if (location.pathname.startsWith('/solicitudes') || location.pathname.startsWith('/grupos') || location.pathname.startsWith('/investigacion/adopcion') || location.pathname.startsWith('/incidencias') || location.pathname.startsWith('/admin/incidencias')) {
            setIsSolicitudesOpen(true);
        }
        
        const isInvestigacionRoute = (location.pathname.startsWith('/investigacion') && !location.pathname.startsWith('/investigacion/adopcion') && !location.pathname.startsWith('/investigacion/mis-proyectos')) ||
            (location.pathname.includes('/workspace/') && !location.pathname.includes('/mis-proyectos/'));
        if (isInvestigacionRoute) {
            setIsInvestigacionOpen(true);
        }
    }, [location.pathname]);

    let notifications: NotificationItem[] = [];
    let unreadCount = 0;
    let markAsRead = async (_uuid: string) => {};
    let markAllAsRead = async () => {};
    let addToast: ReturnType<typeof useNotifications>['addToast'] = (_title: string, _body: string, _type?: any, _url?: string, _onUndo?: any, _actionLabel?: string, _silent?: boolean) => {};

    try {
        const notificationsData = useNotifications();
        notifications = notificationsData.notifications;
        unreadCount = notificationsData.unreadCount;
        markAsRead = notificationsData.markAsRead;
        markAllAsRead = notificationsData.markAllAsRead;
        addToast = notificationsData.addToast;
    } catch (e) {
        // Fallback if context is not loaded
    }

    const handleNotificationClick = async (n: NotificationItem) => {
        if (!n.leido) {
            await markAsRead(n.uuid);
        }

        setIsNotificationsOpen(false);

        const isWelcomeNotif = n.titulo?.includes('¡Bienvenido a DIITRA') || n.titulo?.toLowerCase().includes('bienvenido a diitra');
        if (!n.url_accion || isWelcomeNotif) {
            addToast('Notificación consultada', 'El registro se ha marcado como leído en su historial.', 'info', undefined, undefined, undefined, true);
            return;
        }

        let targetPath = n.url_accion;
        let isExternal = false;

        if (targetPath.startsWith('http://') || targetPath.startsWith('https://')) {
            try {
                const urlObj = new URL(targetPath);
                if (urlObj.host === window.location.host) {
                    targetPath = urlObj.pathname + urlObj.search + urlObj.hash;
                } else {
                    isExternal = true;
                }
            } catch {
                isExternal = true;
            }
        }

        if (isExternal) {
            window.open(targetPath, '_blank');
            return;
        }

        const currentFullPath = location.pathname + location.search + location.hash;
        if (currentFullPath === targetPath) {
            window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
            addToast('Estado sincronizado', 'Ya se encuentra en la vista correspondiente. Información actualizada al estado más reciente.', 'info', undefined, undefined, undefined, true);
        } else {
            navigate(targetPath);
            addToast('Navegando al proyecto', 'Consultando el estado actual del proyecto en curso.', 'info', undefined, undefined, undefined, true);
        }
    };

    const allMenuItems: MenuItem[] = [
        // ── Orientación y contexto personal ────────────────────────────────
        { name: 'Tablero', icon: Home, path: '/dashboard', roles: ['ANY'], group: 1 },
        { name: 'Notificaciones', icon: Bell, path: '/notificaciones', roles: ['diitra_admin'], group: 1 },
        { name: 'Calendario', icon: Calendar, path: '/calendario', roles: ['ANY'], group: 1 },
        { name: 'Convocatorias', icon: PenTool, path: '/convocatorias', roles: ['diitra_admin', 'diitra_docente'], group: 1 },
        // ── Ciclo de investigación e innovación (inicio → postulación → revisión → evaluación) ──
        { name: 'Investigación', icon: ClipboardList, path: '/investigacion', roles: ['diitra_admin'], group: 1, hasChevron: true },
        { name: 'Investigación', icon: ClipboardList, path: '/investigacion/mis-proyectos', roles: ['diitra_docente', 'diitra_estudiante'], group: 1, hasChevron: true },
        { name: 'Innovación', icon: Sparkles, path: '/innovacion', roles: ['ANY'], group: 1, hasChevron: true },
        { name: 'Mis Revisiones', icon: ShieldCheck, path: '/revisiones', roles: ['diitra_admin', 'diitra_docente', 'diitra_revisor_externo'], group: 1 },
        { name: 'Pares', icon: Gavel || ShieldCheck, path: '/evaluacion-pares', roles: ['diitra_admin'], group: 1 },
        // ── Resultados, evidencias y observabilidad ─────────────────────────
        { name: 'Mis Certificados', icon: Award, path: '/mis-certificados', roles: ['ANY'], group: (effectiveIsDocente || isEstudiante) ? 1 : 2 },
        { name: 'Solicitudes', icon: Inbox, path: '/solicitudes', roles: ['ANY'], group: (effectiveIsDocente || isEstudiante) ? 1 : 2, hasChevron: true },
        { name: 'Verificación', icon: ShieldCheck, path: '/verificacion', roles: ['ANY'], group: (effectiveIsDocente || isEstudiante) ? 1 : 2 },
        { name: 'Analíticas', icon: BarChart3, path: '/analiticas', roles: ['diitra_admin'], group: 2, hasChevron: true },
        // ── Administración del sistema ──────────────────────────────────────
        { name: 'Usuarios', icon: Users, path: '/usuarios', permission: 'usuarios:ver', group: 3, hasChevron: true },
        { name: (effectiveIsDocente || isEstudiante) ? 'Formatos' : 'Plantillas', icon: (effectiveIsDocente || isEstudiante) ? FileText : FileCode2, path: '/plantillas', roles: ['ANY'], group: (effectiveIsDocente || isEstudiante) ? 1 : 3 },
        { name: 'Correos', icon: Mail, path: '/emails', roles: ['diitra_admin'], group: 3 },
        { name: 'Auditoría', icon: Activity, path: '/auditoria', roles: ['diitra_admin'], group: 3 },
        { name: 'Incidencias', icon: MessageSquarePlus, path: '/admin/incidencias', roles: ['diitra_admin'], group: 3 },
    ];

    const menuItems = allMenuItems.filter(item => {
        if (item.path === '/investigacion/mis-proyectos' && effectiveIsAdmin) return false;
        if (item.path === '/investigacion' && !effectiveIsAdmin) return false;
        if ((item.path === '/admin/incidencias' || item.path === '/admin/feedback') && !effectiveIsSuperAdmin) return false;
        if (item.path === '/auditoria' && !effectiveIsSuperAdmin) return false;
        if (item.path === '/notificaciones' && !effectiveIsSuperAdmin) return false;

        // En modo investigador (o para usuarios no superadmin), ocultar items de gestión exclusivos
        if (!effectiveIsAdmin && (item.path === '/usuarios' || item.path === '/analiticas' || item.path === '/emails' || item.path === '/evaluacion-pares')) {
            return false;
        }

        // Ocultar Mis Revisiones si no es superadmin en modo gestión y no tiene ninguna revisión en su haber
        if (item.path === '/revisiones' && !effectiveIsSuperAdmin && !hasReviews) return false;

        // Ocultar Mis Certificados si no es superadmin en modo gestión y no tiene ningún certificado emitido
        if (item.path === '/mis-certificados' && !effectiveIsSuperAdmin && !hasCertificates) return false;

        if (effectiveIsAdmin) return true;
        if (item.permission) {
            const [module, op] = item.permission.split(':');
            return hasPermission(module, op);
        }
        if (item.roles) {
            if (item.roles.includes('ANY')) return true;
            const checkRoles = item.roles.map(r => r.toLowerCase());
            if (checkRoles.includes('diitra_docente')) {
                if (effectiveIsDocente) return true;
            }
            if (checkRoles.includes('diitra_estudiante')) {
                if (isEstudiante) return true;
            }
            if (checkRoles.includes('diitra_revisor_externo')) {
                if (isRevisor) return true;
            }
            return checkRoles.some(r => roles.includes(r));
        }
        return true;
    });

    const activeItem = menuItems.reduce<MenuItem | null>((best, item) => {
        if (isInnovacionWorkspace) {
            if (item.name === 'Innovación') return item;
            if (item.name === 'Investigación' || item.name === 'Mis Proyectos') return best;
        }

        const isMatch = location.pathname === item.path
            || (item.path !== '/dashboard' && location.pathname.startsWith(item.path));

        if (isMatch && (!best || item.path.length > best.path.length)) {
            return item;
        }
        return best;
    }, null);

    const group1 = menuItems.filter(item => item.group === 1);
    const group2 = menuItems.filter(item => item.group === 2);
    const group3 = menuItems.filter(item => item.group === 3);

    const resolveExpandTarget = () => SIDEBAR_REOPEN_WIDTH;

    const persistExpandedWidth = (width: number) => {
        const clamped = Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_OPEN_MIN, Math.round(width)));
        setExpandedWidth(clamped);
        localStorage.setItem('sidebar_width', String(clamped));
        return clamped;
    };

    const animatePeekWidth = (target: number, onDone?: () => void) => {
        const from = peekWidthRef.current ?? (isCollapsed ? 0 : expandedWidth);
        const isClosing = target === 0;
        const duration = isClosing ? SIDEBAR_COLLAPSE_MS : SIDEBAR_TRANSITION_MS;

        if (isClosing) {
            setIsClosingAnim(true);
        }

        setPeek(from);

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                setPeek(target);
                window.setTimeout(() => {
                    onDone?.();
                    setPeek(null);
                    if (isClosing) {
                        setIsClosingAnim(false);
                    }
                }, duration);
            });
        });
    };

    const collapseWithAnimation = () => {
        if (isCollapsed || isClosingAnim) return;
        animatePeekWidth(0, onCollapse);
    };

    useEffect(() => {
        const wasCollapsed = prevCollapsedRef.current;
        prevCollapsedRef.current = isCollapsed;

        if (!wasCollapsed || isCollapsed) return;

        const target = resolveExpandTarget();
        if (target !== expandedWidth) {
            setExpandedWidth(target);
            localStorage.setItem('sidebar_width', String(target));
        }

        if (skipNextExpandEffectRef.current) {
            skipNextExpandEffectRef.current = false;
            return;
        }

        if (peekWidthRef.current === null) {
            animatePeekWidth(target);
        }
    }, [isCollapsed]);

    const cleanupDragListeners = (
        doDrag: (e: MouseEvent) => void,
        stopDrag: () => void
    ) => {
        document.body.style.removeProperty('user-select');
        document.body.style.removeProperty('cursor');
        document.removeEventListener('mousemove', doDrag);
        document.removeEventListener('mouseup', stopDrag);
    };

    const startResizing = (mouseDownEvent: React.MouseEvent) => {
        mouseDownEvent.preventDefault();
        setIsDragging(true);
        const startWidth = peekWidthRef.current ?? expandedWidth;
        setPeek(startWidth);
        const startX = mouseDownEvent.clientX;
        let maxDelta = 0;

        const stopDrag = () => {
            setIsDragging(false);
            cleanupDragListeners(doDrag, stopDrag);

            const currentWidth = peekWidthRef.current ?? expandedWidth;
            const clicked = maxDelta <= DRAG_CLICK_THRESHOLD;
            const releasedInCollapseZone = maxDelta > DRAG_CLICK_THRESHOLD
                && currentWidth < SIDEBAR_AUTO_COLLAPSE_AT;
            const shouldCollapse = clicked || releasedInCollapseZone;

            if (shouldCollapse) {
                collapseWithAnimation();
            } else {
                const finalWidth = persistExpandedWidth(currentWidth);
                if (Math.abs(finalWidth - currentWidth) > 2) {
                    animatePeekWidth(finalWidth);
                } else {
                    setPeek(null);
                }
            }
        };

        const doDrag = (mouseMoveEvent: MouseEvent) => {
            const delta = mouseMoveEvent.clientX - startX;
            maxDelta = Math.max(maxDelta, Math.abs(delta));
            const nextWidth = startWidth + delta;
            setPeek(Math.min(SIDEBAR_WIDTH_MAX, Math.max(0, nextWidth)));
        };

        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'col-resize';
        document.addEventListener('mousemove', doDrag);
        document.addEventListener('mouseup', stopDrag);
    };

    const startExpandDrag = (mouseDownEvent: React.MouseEvent) => {
        mouseDownEvent.preventDefault();
        setIsDragging(true);
        setPeek(0);
        const startX = mouseDownEvent.clientX;
        const expandTarget = resolveExpandTarget();
        let lastReveal = 0;

        const stopDrag = () => {
            setIsDragging(false);
            cleanupDragListeners(doDrag, stopDrag);

            const currentWidth = peekWidthRef.current ?? 0;
            const clicked = lastReveal <= DRAG_CLICK_THRESHOLD;
            const shouldExpand = clicked || currentWidth >= expandTarget * COLLAPSE_VISIBLE_RATIO;

            if (shouldExpand) {
                if (expandTarget !== expandedWidth) {
                    setExpandedWidth(expandTarget);
                    localStorage.setItem('sidebar_width', String(expandTarget));
                }
                skipNextExpandEffectRef.current = true;
                animatePeekWidth(expandTarget, onExpand);
            } else {
                animatePeekWidth(0);
            }
        };

        const doDrag = (mouseMoveEvent: MouseEvent) => {
            const reveal = Math.max(0, mouseMoveEvent.clientX - startX);
            lastReveal = reveal;

            if (reveal >= expandTarget * COLLAPSE_INSTANT_RATIO) {
                setIsDragging(false);
                document.body.style.removeProperty('user-select');
                document.body.style.removeProperty('cursor');
                document.removeEventListener('mousemove', doDrag);
                document.removeEventListener('mouseup', stopDrag);
                if (expandTarget !== expandedWidth) {
                    setExpandedWidth(expandTarget);
                    localStorage.setItem('sidebar_width', String(expandTarget));
                }
                skipNextExpandEffectRef.current = true;
                onExpand();
                setPeek(null);
                return;
            }

            setPeek(Math.min(expandTarget, reveal));
        };

        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'col-resize';
        document.addEventListener('mousemove', doDrag);
        document.addEventListener('mouseup', stopDrag);
    };

    const triggerCommandPalette = () => {
        const event = new KeyboardEvent('keydown', {
            key: 'k',
            altKey: true,
            bubbles: true
        });
        window.dispatchEvent(event);
    };

    const userInitials = user?.nombre_completo
        ?.split(' ')
        .map((n: string) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'JD';

    const username = user?.usuario?.split('@')[0] || user?.nombre_completo || 'jorgedoicela';

    return {
        logout,
        isAdmin: effectiveIsAdmin,
        isSuperAdmin: effectiveIsSuperAdmin,
        canSwitchViewMode,
        viewMode,
        handleSwitchViewMode,
        user,
        roleDisplayName,
        navigate,
        location,
        searchShortcut,
        isDragging,
        isClosingAnim,
        peekWidth,
        desktopWidth,
        contentWidth,
        isDesktop,
        sidebarReveal,
        isSidebarClosing,
        bellRef,
        notifPanelPos,
        isUserMenuOpen,
        setIsUserMenuOpen,
        isNotificationsOpen,
        setIsNotificationsOpen,
        isAnalyticsOpen,
        setIsAnalyticsOpen,
        isUsersOpen,
        setIsUsersOpen,
        isParametrosOpen,
        setIsParametrosOpen,
        isInvestigacionOpen,
        setIsInvestigacionOpen,
        isMisProyectosOpen,
        setIsMisProyectosOpen,
        isInnovacionOpen,
        setIsInnovacionOpen,
        isSolicitudesOpen,
        setIsSolicitudesOpen,
        sidebarProjects,
        sidebarProjectsLoading,
        showAllProjects,
        setShowAllProjects,
        notifications,
        unreadCount,
        markAllAsRead,
        handleNotificationClick,
        activeItem,
        group1,
        group2,
        group3,
        startResizing,
        startExpandDrag,
        triggerCommandPalette,
        userInitials,
        username,
        updateNotifPanelPos,
        expandedWidth,
        collapseAllMenus
    };
};
