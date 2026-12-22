import { useState, useEffect, lazy, Suspense } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, Outlet, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './api/AuthContext';
import { NotificationsProvider } from './api/NotificationsContext';
import { ConfirmProvider } from './api/ConfirmContext';
import { buildWorkspacePath } from './core/documents/templateUrl';
import { FullscreenLoader } from './components/Common/FullscreenLoader';
import { GeistFormValidationProvider } from './components/Common/GeistFormValidationProvider';

// ─── Lazy imports: cada página se carga solo cuando se necesita ───────────────
const DashboardLayout        = lazy(() => import('./components/Layout/DashboardLayout'));
const UsersPage              = lazy(() => import('./pages/Admin/UsersPage'));
const Dashboard              = lazy(() => import('./pages/Dashboard/Dashboard'));
const Landing                = lazy(() => import('./pages/Landing/Landing'));
const Login                  = lazy(() => import('./pages/Login/Login'));
const MagicLogin             = lazy(() => import('./pages/Login/MagicLogin'));
const PinHandoff             = lazy(() => import('./pages/Login/PinHandoff'));
const MagicResend            = lazy(() => import('./pages/Login/MagicResend'));
const MicrosoftCallback      = lazy(() => import('./pages/Login/MicrosoftCallback'));
const RecuperarContrasenia   = lazy(() => import('./pages/Login/RecuperarContrasenia'));
const VerContrasenia         = lazy(() => import('./pages/Login/VerContrasenia'));
const ConvocatoriasPage      = lazy(() => import('./pages/Investigacion/Convocatorias/ConvocatoriasPage'));
const ResearchProjectsPage   = lazy(() => import('./pages/Investigacion/Proyectos/ResearchProjectsPage'));
const MyProjectsPage         = lazy(() => import('./pages/Investigacion/Proyectos/MyProjectsPage'));
const PeerReviewPage         = lazy(() => import('./pages/Investigacion/PeerReview/PeerReviewPage'));
const EvaluacionPage         = lazy(() => import('./pages/Investigacion/PeerReview/EvaluacionPage'));
const ArbitrajePage          = lazy(() => import('./pages/Investigacion/Arbitraje/ArbitrajePage'));
const ArbitrajeProyecto      = lazy(() => import('./pages/Investigacion/Arbitraje/ArbitrajeProyecto'));
const ProjectWorkspace       = lazy(() => import('./pages/Investigacion/Proyectos/Workspace/ProjectWorkspace').then(m => ({ default: m.ProjectWorkspace })));
const RevisionTecnicaPage    = lazy(() => import('./pages/Investigacion/Proyectos/RevisionTecnicaPage').then(m => ({ default: m.RevisionTecnicaPage })));
const RevisionInformeFinalPage = lazy(() => import('./pages/Investigacion/Proyectos/RevisionInformeFinalPage').then(m => ({ default: m.RevisionInformeFinalPage })));
const ProjectBudgetPage      = lazy(() => import('./pages/Investigacion/Proyectos/Budget/ProjectBudgetPage').then(m => ({ default: m.ProjectBudgetPage })));
const ProjectSchedulePage    = lazy(() => import('./pages/Investigacion/Proyectos/Schedule/ProjectSchedulePage').then(m => ({ default: m.ProjectSchedulePage })));
const ProjectTeamPage        = lazy(() => import('./pages/Investigacion/Proyectos/Team/ProjectTeamPage').then(m => ({ default: m.ProjectTeamPage })));
const GroupsPage             = lazy(() => import('./pages/Admin/GroupsPage'));
const AuditPage              = lazy(() => import('./pages/Admin/AuditPage'));
const PublicConvocatoriasPage = lazy(() => import('./pages/Investigacion/Convocatorias/PublicConvocatoriasPage'));
const VerifyDocument         = lazy(() => import('./pages/Public/VerifyDocument'));
const PublicGroupsPage       = lazy(() => import('./pages/Public/PublicGroupsPage'));
const AnalyticsPage          = lazy(() => import('./pages/Analytics/AnalyticsPage'));
const NotificationsPage      = lazy(() => import('./pages/Notificaciones/NotificationsPage'));
const EmailEnginePage        = lazy(() => import('./pages/Admin/Emails/EmailEnginePage'));
const ProjectAdoptionPage    = lazy(() => import('./pages/Investigacion/Proyectos/ProjectAdoptionPage'));
const InformesAvancePage     = lazy(() => import('./pages/Investigacion/Proyectos/InformesAvancePage'));
const SettingsPage           = lazy(() => import('./pages/Settings/SettingsPage'));
const LopdpConsentPage       = lazy(() => import('./pages/Lopdp/LopdpConsentPage'));
const LopdpAdminPage         = lazy(() => import('./pages/Lopdp/LopdpAdminPage'));
const CalendarioPage         = lazy(() => import('./pages/Calendario/CalendarioPage').then(m => ({ default: m.CalendarioPage })));
const RecycleBinPage         = lazy(() => import('./pages/RecycleBin/RecycleBinPage'));
const ResetAlertPage         = lazy(() => import('./pages/Auth/ResetAlertPage'));
const DocumentMaintenancePage = lazy(() => import('./pages/Admin/DocumentMaintenancePage'));
const DocumentTemplatesPage   = lazy(() => import('./pages/Admin/Templates/DocumentTemplatesPage'));
const MyCertificatesPage      = lazy(() => import('./pages/User/Certificates/MyCertificatesPage'));
const InnovationPage          = lazy(() => import('./pages/Innovacion/InnovationPage'));
const AdminFeedbackPage       = lazy(() => import('./pages/Admin/Feedback/AdminFeedbackPage').then(m => ({ default: m.AdminFeedbackPage })));
const UserFeedbackPage        = lazy(() => import('./pages/Feedback/UserFeedbackPage').then(m => ({ default: m.UserFeedbackPage })));
const SolicitudesPage         = lazy(() => import('./pages/Solicitudes/SolicitudesPage'));

const FeedbackPageRouter = () => {
    const { isSuperAdmin, isAdminView } = useAuth();
    return (isSuperAdmin && isAdminView) ? <Navigate to="/admin/incidencias" replace /> : <UserFeedbackPage />;
};

// ─── Fallback de carga ────────────────────────────────────────────────────────
const PageLoader = () => (
    <FullscreenLoader />
);

// ─── Guards de ruta ───────────────────────────────────────────────────────────
const RedirectPreserveSearch = ({ to }: { to: string }) => {
    const location = useLocation();
    return <Navigate to={`${to}${location.search}`} replace />;
};

const RedirectVerifyCode = () => {
    const { code } = useParams<{ code: string }>();
    return <Navigate to={code ? `/verificacion/${code}` : '/verificacion'} replace />;
};

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
    const { isAuthenticated, isLoading, user } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return <PageLoader />;
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    // Intercept user if LOPDP terms have not been accepted yet
    if (user?.acepto_lopdp === false && location.pathname !== '/consentimiento-lopdp') {
        return <Navigate to="/consentimiento-lopdp" replace />;
    }

    // Redirect user to dashboard if trying to go back to consent screen after accepting
    if (user?.acepto_lopdp === true && location.pathname === '/consentimiento-lopdp') {
        return <Navigate to="/dashboard" replace />;
    }

    return <>{children}</>;
};

const AuthenticatedRedirect = ({ children }: { children: React.ReactNode }) => {
    const { isAuthenticated, isLoading } = useAuth();
    if (isLoading) return null;
    if (isAuthenticated) return <Navigate to="/dashboard" replace />;
    return <>{children}</>;
};

const SuperAdminRoute = ({ children }: { children: React.ReactNode }) => {
    const { isAuthenticated, isLoading, isSuperAdmin, isAdminView } = useAuth();
    if (isLoading) return null;

    if (!isAuthenticated || !isSuperAdmin || !isAdminView) {
        return <Navigate to="/dashboard" replace />;
    }
    return <>{children}</>;
};

const AdminRoute = ({ children }: { children: React.ReactNode }) => {
    const { isAuthenticated, isLoading, isAdmin, isAdminView } = useAuth();
    const location = useLocation();
    if (isLoading) return null;

    if (!isAuthenticated || !isAdmin) {
        return <Navigate to="/dashboard" replace />;
    }

    if (!isAdminView) {
        if (location.pathname === '/investigacion') {
            return <Navigate to="/investigacion/mis-proyectos" replace />;
        }
        if (/^\/(investigacion|innovacion|revisiones)\/(presupuesto|cronograma|equipo|informes-avance)\//.test(location.pathname)) {
            return <Navigate to={location.pathname.replace(/^\/investigacion\//, '/investigacion/mis-proyectos/') + location.search} replace />;
        }
        return <Navigate to="/dashboard" replace />;
    }

    return <>{children}</>;
};

const PermissionRoute = ({ children, module, op }: { children: React.ReactNode; module: string; op: string }) => {
    const { isAuthenticated, isLoading, hasPermission, isAdmin } = useAuth();
    if (isLoading) return null;

    if (!isAuthenticated || (!isAdmin && !hasPermission(module, op))) {
        return <Navigate to="/dashboard" replace />;
    }
    return <>{children}</>;
};

const RoleRoute = ({ children, allowedRoles }: { children: React.ReactNode; allowedRoles: string[] }) => {
    const { isAuthenticated, isLoading, isAdmin, isDocente, isEstudiante, isRevisor, roles } = useAuth();

    if (isLoading) {
        return <PageLoader />;
    }

    if (!isAuthenticated) return <Navigate to="/login" replace />;

    if (allowedRoles.includes('ANY')) return <>{children}</>;

    const normalizedAllowed = allowedRoles.map(a => a.trim().toLowerCase());

    if (isAdmin && normalizedAllowed.includes('diitra_admin')) return <>{children}</>;

    if (roles.some(r => normalizedAllowed.includes(r.trim().toLowerCase()))) return <>{children}</>;

    if (isDocente && normalizedAllowed.includes('diitra_docente')) return <>{children}</>;

    if (isEstudiante && normalizedAllowed.includes('diitra_estudiante')) return <>{children}</>;

    if (isRevisor && normalizedAllowed.includes('diitra_revisor_externo')) return <>{children}</>;

    return <Navigate to="/dashboard" replace />;
};

const ResearcherRoute = ({ children }: { children: React.ReactNode }) => {
    const { isAuthenticated, isLoading, isAdminView } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return <PageLoader />;
    }

    if (!isAuthenticated) return <Navigate to="/login" replace />;

    // En Modo Gestión, el Administrador se redirige a la consola institucional preservando la sub-ruta del proyecto;
    // en Modo Investigador puede acceder libremente a sus proyectos propios.
    if (isAdminView) {
        const target = location.pathname === '/investigacion/mis-proyectos'
            ? '/investigacion'
            : location.pathname.replace(/^\/investigacion\/mis-proyectos/, '/investigacion');
        return <Navigate to={`${target}${location.search}`} replace />;
    }

    return <>{children}</>;
};

const ConvocatoriaRoute = () => {
    const { isAdminView, isEstudiante } = useAuth();
    if (isEstudiante) {
        return <Navigate to="/dashboard" replace />;
    }
    return isAdminView ? <ConvocatoriasPage /> : <PublicConvocatoriasPage />;
};

const NavigateToProjectDetail = () => {
    const { projectUuid } = useParams();
    const { isAdminView } = useAuth();
    const prefix = isAdminView ? '/investigacion' : '/investigacion/mis-proyectos';
    return <Navigate to={buildWorkspacePath('PROTOCOLO_INVESTIGACION', projectUuid!, '', prefix)} replace />;
};


const NavigateToWorkspaceDetail = () => {
    const { projectUuid } = useParams();
    const { isAdminView } = useAuth();
    const prefix = isAdminView ? '/investigacion' : '/investigacion/mis-proyectos';
    return <Navigate to={buildWorkspacePath('PROTOCOLO_INVESTIGACION', projectUuid!, '', prefix)} replace />;
};

const NavigateToResearchProjects = () => {
    const { isAdminView } = useAuth();
    const target = isAdminView ? '/investigacion' : '/investigacion/mis-proyectos';
    return <Navigate to={target} replace />;
};

const NavigateToArbitrajeProyecto = () => {
    const { projectUuid } = useParams();
    return <Navigate to={`/evaluacion-pares/proyecto/${projectUuid}`} replace />;
};

// ─── App ──────────────────────────────────────────────────────────────────────
function App() {
    const [theme, setTheme] = useState<'dark' | 'light'>(() => {
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
        
        if (typeof window !== 'undefined' && window.matchMedia) {
            return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        return 'light';
    });

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');

    return (
        <AuthProvider>
            <HashRouter>
                <ConfirmProvider>
                    <GeistFormValidationProvider>
                    <NotificationsProvider>
                    <Suspense fallback={<PageLoader />}>
                    <Routes>
                        {/* Public Landing Page */}
                        <Route path="/" element={
                            <AuthenticatedRedirect>
                                <Landing currentTheme={theme} toggleTheme={toggleTheme} />
                            </AuthenticatedRedirect>
                        } />
                        <Route path="/login" element={
                            <AuthenticatedRedirect>
                                <Login currentTheme={theme} toggleTheme={toggleTheme} />
                            </AuthenticatedRedirect>
                        } />
                        <Route path="/auth/magic-login" element={
                            <MagicLogin currentTheme={theme} toggleTheme={toggleTheme} />
                        } />
                        <Route path="/auth/pin" element={
                            <PinHandoff currentTheme={theme} toggleTheme={toggleTheme} />
                        } />
                        <Route path="/auth/magic-resend" element={
                            <MagicResend currentTheme={theme} toggleTheme={toggleTheme} />
                        } />
                        <Route path="/auth/microsoft-callback" element={
                            <MicrosoftCallback />
                        } />
                        <Route path="/auth/recuperar-contrasenia" element={
                            <RecuperarContrasenia currentTheme={theme} toggleTheme={toggleTheme} />
                        } />
                        <Route path="/auth/ver-contrasenia" element={
                            <VerContrasenia currentTheme={theme} toggleTheme={toggleTheme} />
                        } />
                        <Route path="/auth/reestablecer-alerta" element={
                            <ResetAlertPage />
                        } />
                        <Route path="/verificar-certificado/:code" element={<RedirectVerifyCode />} />
                        <Route path="/verificar-certificado" element={<RedirectVerifyCode />} />

                        {/* Internal Pages with Layout (Stable) */}
                        <Route element={
                            <ProtectedRoute>
                                <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
                                    <Outlet />
                                </DashboardLayout>
                            </ProtectedRoute>
                        }>
                            <Route path="/dashboard" element={<Dashboard />} />
                            <Route path="/innovacion" element={<InnovationPage />} />
                            <Route path="/mis-certificados" element={<MyCertificatesPage />} />
                            <Route path="/calendario" element={<CalendarioPage />} />
                            <Route path="/papelera" element={<RecycleBinPage />} />
                            <Route path="/configuracion" element={<SettingsPage />} />
                            <Route path="/settings" element={<RedirectPreserveSearch to="/configuracion" />} />
                            <Route path="/derechos-arco" element={<Navigate to="/dashboard" replace />} />
                            <Route path="/lopdp" element={<AdminRoute><LopdpAdminPage /></AdminRoute>} />
                            <Route path="/analiticas" element={<AdminRoute><AnalyticsPage /></AdminRoute>} />
                            <Route path="/planificador-caces" element={<AdminRoute><Navigate to="/analiticas?tab=planificador" replace /></AdminRoute>} />
                            <Route path="/investigacion/planificador" element={<AdminRoute><Navigate to="/analiticas?tab=planificador" replace /></AdminRoute>} />
                            <Route path="/notificaciones" element={<NotificationsPage />} />
                            <Route path="/usuarios" element={<PermissionRoute module="USUARIOS" op="VER"><UsersPage /></PermissionRoute>} />
                            <Route path="/auditoria" element={<SuperAdminRoute><AuditPage /></SuperAdminRoute>} />
                            <Route path="/solicitudes" element={<ProtectedRoute><SolicitudesPage /></ProtectedRoute>} />
                            <Route path="/grupos" element={<RoleRoute allowedRoles={['ANY']}><GroupsPage /></RoleRoute>} />
                            <Route path="/parametros-normativos" element={<Navigate to="/configuracion?tab=parametros" replace />} />
                             <Route path="/emails" element={<AdminRoute><EmailEnginePage /></AdminRoute>} />
                              <Route path="/admin/incidencias" element={<SuperAdminRoute><AdminFeedbackPage /></SuperAdminRoute>} />
                              <Route path="/admin/feedback" element={<Navigate to="/admin/incidencias" replace />} />
                              <Route path="/admin/sugerencias" element={<Navigate to="/admin/incidencias" replace />} />
                              <Route path="/incidencias" element={<ProtectedRoute><FeedbackPageRouter /></ProtectedRoute>} />
                              <Route path="/sugerencias" element={<Navigate to="/incidencias" replace />} />
                              <Route path="/feedback" element={<Navigate to="/incidencias" replace />} />
                             <Route path="/admin/documentos" element={<SuperAdminRoute><DocumentMaintenancePage /></SuperAdminRoute>} />
                             <Route path="/plantillas" element={<RoleRoute allowedRoles={['ANY']}><DocumentTemplatesPage /></RoleRoute>} />
                             <Route path="/formatos" element={<RedirectPreserveSearch to="/plantillas" />} />
                             <Route path="/formatos-oficiales" element={<RedirectPreserveSearch to="/plantillas" />} />
                             <Route path="/admin/plantillas" element={<RedirectPreserveSearch to="/plantillas" />} />
                             <Route path="/templates" element={<RedirectPreserveSearch to="/plantillas" />} />
                             <Route path="/admin" element={<Navigate to="/usuarios" replace />} />
                             <Route path="/admin/groups" element={<RedirectPreserveSearch to="/grupos" />} />
                             <Route path="/admin/audit" element={<SuperAdminRoute><Navigate to="/auditoria" replace /></SuperAdminRoute>} />
                             <Route path="/admin/configuracion" element={<RedirectPreserveSearch to="/parametros-normativos" />} />
                             <Route path="/admin/lopdp" element={<Navigate to="/lopdp" replace />} />
                             <Route path="/admin/emails" element={<Navigate to="/emails" replace />} />
                            <Route path="/proyectos/:projectUuid" element={<NavigateToProjectDetail />} />
                            <Route path="/investigacion/proyectos" element={<NavigateToResearchProjects />} />
                            <Route path="/investigacion/proyectos/workspace/:projectUuid" element={<NavigateToWorkspaceDetail />} />
                            <Route path="/lopdp/arco" element={<Navigate to="/dashboard" replace />} />
                            <Route path="/lopdp/admin" element={<Navigate to="/lopdp" replace />} />
                            
                            {/* Supervision Context (Admin Only) */}
                            <Route path="/investigacion" element={<AdminRoute><ResearchProjectsPage /></AdminRoute>} />
                            <Route path="/investigacion/workspace/:templateCode/:projectUuid" element={<ProtectedRoute><ProjectWorkspace /></ProtectedRoute>} />
                            <Route path="/investigacion/presupuesto/:projectUuid" element={<AdminRoute><ProjectBudgetPage /></AdminRoute>} />
                            <Route path="/investigacion/cronograma/:projectUuid" element={<AdminRoute><ProjectSchedulePage /></AdminRoute>} />
                            <Route path="/investigacion/equipo/:projectUuid" element={<AdminRoute><ProjectTeamPage /></AdminRoute>} />
                            <Route path="/investigacion/informes-avance/:projectId" element={<AdminRoute><InformesAvancePage /></AdminRoute>} />
                            <Route path="/investigacion/revision-tecnica/:projectUuid" element={<RevisionTecnicaPage />} />
                            <Route path="/investigacion/revision-informe-final/:projectUuid" element={<RevisionInformeFinalPage />} />
                            
                            {/* Innovation Context */}
                            <Route path="/innovacion/workspace/:templateCode/:projectUuid" element={<ProtectedRoute><ProjectWorkspace /></ProtectedRoute>} />
                            <Route path="/innovacion/presupuesto/:projectUuid" element={<AdminRoute><ProjectBudgetPage /></AdminRoute>} />
                            <Route path="/innovacion/mis-proyectos/presupuesto/:projectUuid" element={<ResearcherRoute><ProjectBudgetPage /></ResearcherRoute>} />
                            <Route path="/innovacion/cronograma/:projectUuid" element={<AdminRoute><ProjectSchedulePage /></AdminRoute>} />
                            <Route path="/innovacion/mis-proyectos/cronograma/:projectUuid" element={<ResearcherRoute><ProjectSchedulePage /></ResearcherRoute>} />
                            <Route path="/innovacion/equipo/:projectUuid" element={<AdminRoute><ProjectTeamPage /></AdminRoute>} />
                            <Route path="/innovacion/mis-proyectos/equipo/:projectUuid" element={<ResearcherRoute><ProjectTeamPage /></ResearcherRoute>} />

                            {/* Researcher Context (Docentes, Estudiantes, Externos) */}
                            <Route path="/investigacion/mis-proyectos" element={<ResearcherRoute><MyProjectsPage /></ResearcherRoute>} />
                            <Route path="/investigacion/mis-proyectos/workspace/:templateCode/:projectUuid" element={<ProtectedRoute><ProjectWorkspace /></ProtectedRoute>} />
                            <Route path="/investigacion/mis-proyectos/presupuesto/:projectUuid" element={<ResearcherRoute><ProjectBudgetPage /></ResearcherRoute>} />
                            <Route path="/investigacion/mis-proyectos/cronograma/:projectUuid" element={<ResearcherRoute><ProjectSchedulePage /></ResearcherRoute>} />
                            <Route path="/investigacion/mis-proyectos/equipo/:projectUuid" element={<ResearcherRoute><ProjectTeamPage /></ResearcherRoute>} />
                            <Route path="/investigacion/mis-proyectos/informes-avance/:projectId" element={<ResearcherRoute><InformesAvancePage /></ResearcherRoute>} />
                            <Route path="/investigacion/mis-proyectos/revision-informe-final/:projectUuid" element={<RevisionInformeFinalPage />} />
                            
                            <Route path="/investigacion/adopcion" element={<RoleRoute allowedRoles={['diitra_admin', 'diitra_docente']}><ProjectAdoptionPage /></RoleRoute>} />
                            <Route path="/convocatorias" element={<ConvocatoriaRoute />} />
                            <Route path="/revisiones" element={<PeerReviewPage />} />
                            <Route path="/revisiones/:revisionUuid" element={<EvaluacionPage />} />
                            <Route path="/revisiones/presupuesto/:projectUuid" element={<ProtectedRoute><ProjectBudgetPage /></ProtectedRoute>} />
                            <Route path="/revisiones/cronograma/:projectUuid" element={<ProtectedRoute><ProjectSchedulePage /></ProtectedRoute>} />
                            <Route path="/evaluacion-pares" element={<AdminRoute><ArbitrajePage /></AdminRoute>} />
                            <Route path="/evaluacion-pares/proyecto/:projectUuid" element={<AdminRoute><ArbitrajeProyecto /></AdminRoute>} />
                            <Route path="/arbitraje/proyecto/:projectUuid" element={<NavigateToArbitrajeProyecto />} />
                            <Route path="/arbitraje" element={<Navigate to="/evaluacion-pares" replace />} />
                            <Route path="/investigacion/arbitraje" element={<Navigate to="/evaluacion-pares" replace />} />
                            <Route path="/verificacion" element={<VerifyDocument />} />
                            <Route path="/verificar-firma" element={<RedirectPreserveSearch to="/verificacion" />} />
                            <Route path="/verify" element={<RedirectPreserveSearch to="/verificacion" />} />
                        </Route>

                        {/* Public Verification Page (Accessible without authentication) */}
                        <Route path="/verificacion/:code" element={<VerifyDocument />} />
                        <Route path="/verificar-firma/:code" element={<RedirectVerifyCode />} />
                        <Route path="/verify/:code" element={<RedirectVerifyCode />} />

                        {/* Public Groups Page */}
                        <Route path="/grupos-investigacion" element={<PublicGroupsPage currentTheme={theme} toggleTheme={toggleTheme} />} />
                        <Route path="/grupos-investigacion/:uuid" element={<PublicGroupsPage currentTheme={theme} toggleTheme={toggleTheme} />} />

                        <Route path="/consentimiento-lopdp" element={
                            <ProtectedRoute>
                                <LopdpConsentPage />
                            </ProtectedRoute>
                        } />

                        {/* Fallback */}
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                    </Routes>
                    </Suspense>
                </NotificationsProvider>
                    </GeistFormValidationProvider>
               </ConfirmProvider>
            </HashRouter>
        </AuthProvider>
    );
}

export default App;
