import { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/Common/PageHeader';
import { PageContainer } from '../../../components/Common/PageContainer';
import {
    ClipboardList, Plus, ArrowRight, Calendar, AlertCircle,
    Loader2, Search, Zap, Target, Trash2, User, Pin, FileText
} from 'lucide-react';
import api from '../../../api/axios_config';
import { CreateProjectModal } from '../../../components/DIITRA/CreateProjectModal';
import { useExternalDraft, DraftBanner } from '../../../core/drafts';
import DocumentTray from '../../../components/DIITRA/DocumentTray';
import { buildWorkspacePath } from '../../../core/documents/templateUrl';
import { useWorkflowStates } from '../../../hooks/useWorkflowStates';
import { useNotifications } from '../../../api/NotificationsContext';
import { useConfirm } from '../../../api/ConfirmContext';
import { useProjectPreferences } from './hooks/useProjectPreferences';
import { GeistSelect } from '../../../components/Common/GeistSelect';
import { formatNombre } from '../../../utils/textFormat';

export interface ProyectoResumen {
    uuid: string;
    codigo_institucional?: string;
    titulo: string;
    estado: string;
    linea_investigacion?: string;
    tipo_investigacion?: string;
    template_code?: string;
    templateCode?: string;
    presupuesto_total?: number;
    presupuesto_ejecutado?: number;
    puntaje_evaluacion?: number;
    fecha_registro?: string;
    fecha_modificacion?: string;
    fecha_inicio?: string;
    fecha_fin?: string;
    tiempo_ejecucion?: string;
    convocatoria_titulo?: string;
    rol_en_proyecto?: string;
    total_investigadores: number;
    total_productos: number;
    total_informes: number;
    informes_aprobados: number;
    trl_actual?: number;
    trl_meta?: number;
    director_nombre?: string;
    carrera?: string;
}

const ResearchProjectsPage = () => {
    const { states, getEstadoConfig } = useWorkflowStates();
    const { addToast } = useNotifications();
    const confirm = useConfirm();
    const [showWizard, setShowWizard] = useState(false);
    const [restoreDraftOnOpen, setRestoreDraftOnOpen] = useState(false);
    const { latestDraft: pendingDraft, discardDraft } = useExternalDraft('preproposal:new');
    
    const [proyectos, setProyectos] = useState<ProyectoResumen[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    
    const { recentVisitsMap, togglePin, isPinned } = useProjectPreferences();

    const [filterEstado, setFilterEstado] = useState<string>('todos');
    const [filterLinea, setFilterLinea] = useState<string>('todas');
    const [filterConvocatoria, setFilterConvocatoria] = useState<string>('todas');
    const [sortBy, setSortBy] = useState<string>('mi_actividad');

    const lastFetchRef = useRef<number>(0);

    const loadProjects = async (isManual = false, isBackground = false) => {
        if (isBackground) {
            // Recarga silenciosa en segundo plano
        } else if (isManual) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setError(null);
        try {
            const res = await api.get('/projects?modalidad=INVESTIGACION');
            setProyectos(res.data || []);
            lastFetchRef.current = Date.now();
        } catch (err: any) {
            console.error('[DIITRA Admin] Error al cargar proyectos:', err);
            if (!isBackground) {
                setError('No se pudieron obtener los proyectos registrados de la base de datos.');
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        loadProjects();
    }, []);

    useEffect(() => {
        const handleFocus = () => {
            if (Date.now() - lastFetchRef.current > 30000) {
                loadProjects(false, true);
            }
        };
        const handleProjectsChanged = () => {
            loadProjects(false, true);
        };

        window.addEventListener('focus', handleFocus);
        window.addEventListener('diitra-projects-changed', handleProjectsChanged);

        return () => {
            window.removeEventListener('focus', handleFocus);
            window.removeEventListener('diitra-projects-changed', handleProjectsChanged);
        };
    }, []);

    // Sondeo periódico (polling) de respaldo de 60 segundos si la pestaña está visible
    useEffect(() => {
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible' && Date.now() - lastFetchRef.current > 30000) {
                loadProjects(false, true);
            }
        }, 60000);
        return () => clearInterval(interval);
    }, []);

    const lineasDisponibles = useMemo(() => {
        return Array.from(
            new Set(proyectos.map(p => p.linea_investigacion).filter(Boolean))
        ) as string[];
    }, [proyectos]);

    const convocatoriasDisponibles = useMemo(() => {
        return Array.from(
            new Set(proyectos.map(p => p.convocatoria_titulo).filter(Boolean))
        ) as string[];
    }, [proyectos]);

    const filteredProjects = useMemo(() => {
        return proyectos
            .filter(p => {
                // Desacoplamiento estricto: Solo proyectos de Investigación I+D+i
                const mod = ((p as any).modalidad || (p as any).modalidad_proyecto || '').toUpperCase();
                const code = (p.template_code || (p as any).templateCode || '').toUpperCase();
                const tipo = ((p as any).tipo_investigacion || '').toUpperCase();
                const isInnovacion = mod === 'INNOVACION' || code.includes('INNOVACION') || tipo === 'INNOVACION';
                if (isInnovacion) return false;

                const query = search.toLowerCase();
                const matchSearch = 
                    (p.titulo || '').toLowerCase().includes(query) ||
                    (p.codigo_institucional || '').toLowerCase().includes(query) ||
                    (p.director_nombre || '').toLowerCase().includes(query) ||
                    (p.linea_investigacion || '').toLowerCase().includes(query) ||
                    (p.convocatoria_titulo || '').toLowerCase().includes(query) ||
                    (p.carrera || '').toLowerCase().includes(query);

                const matchEstado = filterEstado === 'todos' || p.estado === filterEstado;
                const matchLinea = filterLinea === 'todas' || p.linea_investigacion === filterLinea;
                const matchConvocatoria = filterConvocatoria === 'todas' || p.convocatoria_titulo === filterConvocatoria;

                return matchSearch && matchEstado && matchLinea && matchConvocatoria;
            })
            .sort((a, b) => {
                if (sortBy === 'mi_actividad') {
                    const aPinned = isPinned(a.uuid);
                    const bPinned = isPinned(b.uuid);
                    if (aPinned && !bPinned) return -1;
                    if (!aPinned && bPinned) return 1;

                    // Las prepropuestas recién enviadas requieren revisión prioritaria del administrador
                    const aIsPending = a.estado === 'Prepropuesta';
                    const bIsPending = b.estado === 'Prepropuesta';
                    if (aIsPending && !bIsPending) return -1;
                    if (!aIsPending && bIsPending) return 1;

                    const aVisit = recentVisitsMap.get(a.uuid) || 0;
                    const bVisit = recentVisitsMap.get(b.uuid) || 0;
                    if (aVisit !== bVisit) {
                        return bVisit - aVisit;
                    }

                    const dateA = a.fecha_modificacion || a.fecha_registro || '';
                    const dateB = b.fecha_modificacion || b.fecha_registro || '';
                    return new Date(dateB).getTime() - new Date(dateA).getTime();
                }
                if (sortBy === 'accion_requerida') {
                    const actionPriority: Record<string, number> = {
                        'Prepropuesta': 1,
                        'Enviado': 2,
                        'Revisión Técnica': 3,
                        'En Corrección': 4,
                        'En Dictamen': 5,
                        'Pendiente Firma': 6,
                        'Borrador': 7,
                        'Aprobado': 8,
                        'En Ejecución': 9,
                        'Finalizado': 10,
                        'Rechazado': 11
                    };
                    const pA = actionPriority[a.estado] || 50;
                    const pB = actionPriority[b.estado] || 50;
                    if (pA !== pB) return pA - pB;

                    const dateA = a.fecha_modificacion || a.fecha_registro || '';
                    const dateB = b.fecha_modificacion || b.fecha_registro || '';
                    return new Date(dateB).getTime() - new Date(dateA).getTime();
                }
                if (sortBy === 'recientes') {
                    const dateA = a.fecha_modificacion || a.fecha_registro || '';
                    const dateB = b.fecha_modificacion || b.fecha_registro || '';
                    return new Date(dateB).getTime() - new Date(dateA).getTime();
                }
                if (sortBy === 'antiguos') {
                    const dateA = a.fecha_modificacion || a.fecha_registro || '';
                    const dateB = b.fecha_modificacion || b.fecha_registro || '';
                    return new Date(dateA).getTime() - new Date(dateB).getTime();
                }
                if (sortBy === 'titulo') {
                    return (a.titulo || '').localeCompare(b.titulo || '');
                }
                if (sortBy === 'presupuesto') {
                    return (b.presupuesto_total || 0) - (a.presupuesto_total || 0);
                }
                return 0;
            });
    }, [proyectos, search, filterEstado, filterLinea, filterConvocatoria, sortBy, isPinned, recentVisitsMap]);

    const confirmarEliminar = async (uuid: string, titulo: string) => {
        const projectTitle = titulo || 'PROYECTO SIN TÍTULO';
        const ok = await confirm({
            title: "¿Eliminar propuesta de investigación?",
            message: `Esta acción enviará la prepropuesta o borrador "${projectTitle}" a la papelera de reciclaje, donde se conservará por 30 días antes de eliminarse permanentemente de forma automática.`,
            confirmText: "Confirmar y Eliminar",
            cancelText: "Cancelar",
            variant: "destructive"
        });

        if (!ok) return;

        try {
            await api.delete(`/projects/${uuid}`);
            setProyectos(prev => prev.filter(p => p.uuid !== uuid));
            window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
            addToast(
                "Propuesta Eliminada",
                `La propuesta "${projectTitle}" se envió a la papelera de reciclaje.`,
                "success",
                undefined,
                async () => {
                    try {
                        await api.post(`/recyclebin/restore/project/${uuid}`);
                        addToast("Acción Revertida", "La propuesta de investigación ha sido restaurada con éxito.", "success");
                        window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
                        loadProjects(true);
                    } catch (err: any) {
                        console.error("[Undo Delete] Failed:", err);
                        addToast("Error al Restaurar", err.response?.data?.message || "No se pudo restaurar la propuesta.", "error");
                    }
                }
            );
        } catch (err: any) {
            console.error('[DIITRA Admin] Error al eliminar borrador:', err);
            addToast("Error al Eliminar", err.response?.data?.message || 'No se pudo eliminar el borrador del proyecto.', "error");
        }
    };

    const hasActiveFilters = search !== '' || filterEstado !== 'todos' || filterLinea !== 'todas' || filterConvocatoria !== 'todas';

    return (
        <PageContainer innerClassName="space-y-10">
            <PageHeader
                kicker="Revisión Institucional de Proyectos"
                icon={ClipboardList}
                title="Supervisión de Investigaciones"
                description={
                    <span className="flex flex-col md:flex-row md:items-center gap-x-2 gap-y-1">
                        <span>
                            Administre y califique los proyectos de investigación registrados en el sistema, supervise su presupuesto y valide sus productos.
                        </span>
                        {refreshing && (
                            <span className="flex items-center gap-1 text-brand text-[10px] uppercase tracking-wider font-mono animate-pulse shrink-0">
                                <Loader2 className="animate-spin" size={10} />
                                Sincronizando...
                            </span>
                        )}
                    </span>
                }
            >
                <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
                    <button
                        onClick={() => setShowWizard(true)}
                        className="btn-vercel-primary h-10 px-4 flex items-center justify-center gap-2 rounded-xl text-xs font-semibold"
                    >
                        <Plus size={14} strokeWidth={3} />
                        Nueva Postulación
                    </button>
                </div>
            </PageHeader>

            {pendingDraft && (
                <DraftBanner
                    status="detected"
                    variant="page"
                    contextText="de una postulación"
                    label={pendingDraft.label}
                    timestamp={pendingDraft.timestamp}
                    onRestore={() => {
                        setRestoreDraftOnOpen(true);
                        setShowWizard(true);
                    }}
                    onDiscard={() => {
                        discardDraft();
                        setRestoreDraftOnOpen(false);
                    }}
                    className="mb-6"
                />
            )}

            {error && (
                <div className="badge-vercel-error !rounded-xl !p-4 mb-6 w-full text-sm flex items-center gap-3">
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            {/* ── SECCIÓN DE FILTROS ── */}
            {!error && !loading && (
                <div className="flex flex-col gap-3 mb-8 animate-fade-up [animation-delay:50ms] bg-surface p-4 rounded-xl border border-border-thin shadow-2xs">
                    <div className="flex flex-col lg:flex-row gap-2.5">
                        <div className="relative flex-1">
                            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim" />
                            <input
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Buscar por título, código, director, carrera o convocatoria..."
                                className="input-vercel !pl-10 !rounded-lg !py-2 !text-xs !placeholder:text-text-dim w-full"
                            />
                        </div>
                        <div className="flex gap-2">
                            <div className="min-w-[170px]">
                                <GeistSelect<string>
                                    value={sortBy}
                                    onChange={val => setSortBy(val)}
                                    className="!rounded-lg !py-2 !text-xs"
                                >
                                    <option value="mi_actividad">Mi actividad reciente</option>
                                    <option value="accion_requerida">Requieren atención</option>
                                    <option value="recientes">Modificados recientemente</option>
                                    <option value="antiguos">Más antiguos</option>
                                    <option value="titulo">Título (A-Z)</option>
                                    <option value="presupuesto">Presupuesto mayor</option>
                                </GeistSelect>
                            </div>
                            {hasActiveFilters && (
                                <button
                                    onClick={() => {
                                        setSearch('');
                                        setFilterEstado('todos');
                                        setFilterLinea('todas');
                                        setFilterConvocatoria('todas');
                                        setSortBy('mi_actividad');
                                    }}
                                    className="btn-vercel-secondary !py-2 !px-3 !rounded-lg !text-xs whitespace-nowrap"
                                >
                                    Limpiar
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-border-thin">
                        <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-text-dim uppercase tracking-wider pl-0.5">Estado</label>
                            <GeistSelect<string>
                                value={filterEstado}
                                onChange={val => setFilterEstado(val)}
                                placeholder="Todos los estados"
                                className="!rounded-lg !py-1.5 !text-xs w-full"
                            >
                                <option value="todos">Todos los estados</option>
                                {states.map(s => (
                                    <option key={s.estado} value={s.estado}>{s.etiqueta}</option>
                                ))}
                            </GeistSelect>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-text-dim uppercase tracking-wider pl-0.5">Línea de Investigación</label>
                            <GeistSelect<string>
                                value={filterLinea}
                                onChange={val => setFilterLinea(val)}
                                placeholder="Todas las líneas"
                                className="!rounded-lg !py-1.5 !text-xs w-full"
                            >
                                <option value="todas">Todas las líneas</option>
                                {lineasDisponibles.map(linea => (
                                    <option key={linea} value={linea}>{linea}</option>
                                ))}
                            </GeistSelect>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-text-dim uppercase tracking-wider pl-0.5">Convocatoria</label>
                            <GeistSelect<string>
                                value={filterConvocatoria}
                                onChange={val => setFilterConvocatoria(val)}
                                placeholder="Todas las convocatorias"
                                className="!rounded-lg !py-1.5 !text-xs w-full"
                            >
                                <option value="todas">Todas las convocatorias</option>
                                {convocatoriasDisponibles.map(conv => (
                                    <option key={conv} value={conv}>{conv}</option>
                                ))}
                            </GeistSelect>
                        </div>
                    </div>
                </div>
            )}

            {/* ── LISTADO O SKELETON ── */}
            {loading ? (
                <div className="flex items-center justify-center py-20">
                    <Loader2 className="animate-spin text-text-dim" size={32} />
                </div>
            ) : !error && filteredProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center animate-fade-up">
                    <div className="icon-circle !p-4 bg-surface mb-6">
                        <Target size={28} className="text-text-dim" />
                    </div>
                    <h3 className="text-lg font-semibold text-text-main tracking-tight mb-2">
                        {hasActiveFilters ? 'Sin resultados' : 'Aún no hay proyectos registrados'}
                    </h3>
                    <p className="text-sm text-text-dim max-w-xs mb-6">
                        {hasActiveFilters
                            ? 'Prueba modificando los filtros de búsqueda.'
                            : 'Utilice el botón de nueva postulación para ingresar una propuesta.'}
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5 animate-fade-up [animation-delay:100ms]">
                    {filteredProjects.map((p) => {
                        const cfg = getEstadoConfig(p.estado);

                        return (
                            <div
                                key={p.uuid}
                                className="bento-card group relative p-6 overflow-hidden flex flex-col justify-between"
                            >
                                <Link
                                    to={buildWorkspacePath('PROTOCOLO_INVESTIGACION', p.uuid, '', '/investigacion')}
                                    className="absolute inset-0 z-10"
                                />
                                <div className="absolute top-0 right-0 w-24 h-24 bg-brand-subtle rounded-full blur-2xl -mr-8 -mt-8 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />

                                <div className="space-y-3.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex-1 min-w-0">
                                            <h3 className="font-semibold text-text-main text-sm leading-snug line-clamp-2 group-hover:text-brand transition-colors">
                                                {p.titulo?.trim() || '(Sin título)'}
                                            </h3>
                                            {p.director_nombre && (
                                                <p className="text-[11px] text-text-dim font-medium truncate mt-1.5 flex items-center gap-1">
                                                    <User size={11} className="shrink-0 opacity-70" />
                                                    <span>{p.estado === 'Prepropuesta' || p.estado === 'Prepropuesta Rechazada' ? 'Postulante:' : 'Director:'} <strong className="text-text-main font-semibold">{formatNombre(p.director_nombre)}</strong></span>
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0 ml-1 mt-0.5 relative z-20">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    togglePin(p.uuid);
                                                }}
                                                className={`p-1.5 rounded-lg transition-colors ${
                                                    isPinned(p.uuid)
                                                        ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                                                        : 'hover:bg-surface-hover text-text-dim hover:text-amber-400'
                                                }`}
                                                title={isPinned(p.uuid) ? 'Desfijar de accesos prioritarios' : 'Fijar en accesos prioritarios'}
                                            >
                                                <Pin size={13} className={isPinned(p.uuid) ? 'fill-amber-400 text-amber-400' : ''} />
                                            </button>
                                            {(p.estado === 'Borrador' || p.estado === 'En Corrección' || p.estado === 'Prepropuesta' || p.estado === 'Prepropuesta Rechazada') && (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        confirmarEliminar(p.uuid, p.titulo);
                                                    }}
                                                    className="p-1.5 rounded-lg hover:bg-error-subtle text-text-dim hover:text-error transition-colors"
                                                    title="Eliminar propuesta"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                            <ArrowRight
                                                size={14}
                                                className="text-text-dim group-hover:text-brand group-hover:translate-x-1 transition-all"
                                            />
                                        </div>
                                    </div>

                                    {/* Estado */}
                                    <div className="flex items-center gap-1.5 pt-0.5">
                                        <span className={`dot ${cfg.dot}`} style={cfg.dotStyle} />
                                        <span className={`${cfg.badge} !bg-transparent !border-0 !p-0 text-xs font-semibold`} style={cfg.style ? { color: cfg.style.color } : undefined}>
                                            {cfg.label}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between mt-6 text-[10px] text-text-dim">
                                    <div className="flex items-center gap-1">
                                        <Calendar size={10} />
                                        <span>
                                            {p.fecha_modificacion
                                                ? new Date(p.fecha_modificacion).toLocaleDateString('es-EC')
                                                : p.fecha_registro
                                                ? new Date(p.fecha_registro).toLocaleDateString('es-EC')
                                                : '—'}
                                        </span>
                                    </div>
                                    {(p.total_informes ?? 0) > 0 && (
                                        <div className="flex items-center gap-1" title="Informes aprobados / total requeridos">
                                            <FileText size={10} />
                                            <span>{p.informes_aprobados}/{p.total_informes} inf.</span>
                                        </div>
                                    )}
                                    {p.trl_actual != null && (
                                        <div className="flex items-center gap-1">
                                            <Zap size={10} className="text-warning" />
                                            <span className="font-mono font-medium">TRL {p.trl_actual}/{p.trl_meta ?? '—'}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ── REGISTRO DOCUMENTAL COMPLETO ── */}
            <section className="space-y-6 animate-fade-up [animation-delay:200ms] border-t border-border-thin pt-8">
                <div>
                    <h3 className="text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-3">
                        Documentos Generados
                    </h3>
                    <p className="text-[10px] text-text-dim font-bold uppercase tracking-widest mt-1">
                        Historial inmutable de resoluciones, contratos y actas de acreditación firmadas con PAdES.
                    </p>
                </div>

                <div className="bg-surface rounded-2xl border border-border-thin overflow-hidden shadow-sm">
                    <DocumentTray
                        entityUuid="GLOBAL"
                        title="Bandeja de Firma y Registro Documental Institucional"
                    />
                </div>
            </section>

            {showWizard && (
                <CreateProjectModal
                    restoreDraftOnOpen={restoreDraftOnOpen}
                    onClose={() => {
                        setShowWizard(false);
                        setRestoreDraftOnOpen(false);
                    }}
                />
            )}

        </PageContainer>
    );
};

export default ResearchProjectsPage;
