import { useState, useEffect } from 'react';
import { PenTool, Calendar, Search, ArrowRight, Archive } from 'lucide-react';
import api from '../../../api/axios_config';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CreateProjectModal } from '../../../components/DIITRA/CreateProjectModal';
import { useExternalDraft, DraftBanner } from '../../../core/drafts';
import { parseLocalDate } from '../../../utils/dateFormat';
import { useAuth } from '../../../api/AuthContext';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { type Catalogo, resolveConvocatoriaTipoNombres } from './types';
import { ConvocatoriaBasesPopover } from './components/ConvocatoriaBasesPopover';

interface Convocatoria {
    id_convocatoria: number;
    uuid: string;
    titulo: string;
    fecha_apertura: string;
    fecha_cierre: string;
    estado: string;
    codigo_convocatoria: string;
    id_tipo_convocatoria?: number;
    tipos_convocatoria_ids?: number[];
    tipos_convocatoria?: Catalogo[];
}

const formatLocalDate = (dateStr: string, formatStr = 'dd MMM, yyyy') => {
    const date = parseLocalDate(dateStr);
    if (!date) return 'Por definir';
    return format(date, formatStr, { locale: es });
};

const isPastDeadline = (fechaCierre: string) => {
    if (!fechaCierre) return false;
    const deadline = new Date(fechaCierre);
    const now = new Date();
    if (isNaN(deadline.getTime())) return false;
    if (fechaCierre.length <= 10) {
        const [year, month, day] = fechaCierre.split('-').map(Number);
        const localDeadline = new Date(year, month - 1, day, 23, 59, 59, 999);
        return now > localDeadline;
    }
    return now > deadline;
};

const PublicConvocatoriasPage = () => {
    const { isAdminView, isEstudiante } = useAuth();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const openUuid = searchParams.get('open');
    const [convocatorias, setConvocatorias] = useState<Convocatoria[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'ABIERTAS' | 'CERRADAS'>('ALL');
    const [showNewProject, setShowNewProject] = useState(false);
    const [preselectedConvocatoriaId, setPreselectedConvocatoriaId] = useState<number | null>(null);
    const [selectedConvocatoria, setSelectedConvocatoria] = useState<Convocatoria | null>(null);
    const [basesAnchorEl, setBasesAnchorEl] = useState<HTMLElement | null>(null);

    const postularId = searchParams.get('postular');

    const [restoreDraftOnOpen, setRestoreDraftOnOpen] = useState(false);

    const handleToggleBases = (conv: Convocatoria, anchorEl: HTMLElement | null) => {
        if (selectedConvocatoria?.uuid === conv.uuid) {
            setSelectedConvocatoria(null);
            setBasesAnchorEl(null);
            return;
        }
        setSelectedConvocatoria(conv);
        setBasesAnchorEl(anchorEl);
    };

    const handleCloseBases = () => {
        setSelectedConvocatoria(null);
        setBasesAnchorEl(null);
    };

    const handleStartPostulacion = (conv: Convocatoria) => {
        setSelectedConvocatoria(null);
        setBasesAnchorEl(null);
        setPreselectedConvocatoriaId(conv.id_convocatoria);
        setShowNewProject(true);
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            next.set('postular', String(conv.id_convocatoria));
            return next;
        });
    };

    const {
        latestDraft: pendingDraft,
        discardDraft: discardExternalDraft,
    } = useExternalDraft('preproposal:new', !isEstudiante);

    const handleRestoreDraftExternal = () => {
        setRestoreDraftOnOpen(true);
        setShowNewProject(true);
    };

    const handleDiscardDraftExternal = () => {
        discardExternalDraft();
        setRestoreDraftOnOpen(false);
    };

    useEffect(() => {
        if (openUuid && convocatorias.length > 0) {
            const target = convocatorias.find(c => c.uuid === openUuid);
            if (target) {
                setSelectedConvocatoria(target);
                setSearchParams(prev => {
                    const next = new URLSearchParams(prev);
                    next.delete('open');
                    return next;
                });
            }
        }
    }, [openUuid, convocatorias, setSearchParams]);

    useEffect(() => {
        if (postularId && convocatorias.length > 0) {
            const id = parseInt(postularId, 10);
            if (!isNaN(id)) {
                const target = convocatorias.find(c => c.id_convocatoria === id);
                if (target) {
                    setPreselectedConvocatoriaId(id);
                    setShowNewProject(true);
                }
            }
        }
    }, [postularId, convocatorias]);

    useEffect(() => {
        const fetchConvocatorias = async () => {
            try {
                const response = await api.get('/Convocatorias');
                setConvocatorias(response.data.filter((c: any) => c.estado === 'Abierta' || c.estado === 'Cerrada' || (isAdminView && c.estado === 'Borrador')));
            } catch (error) {
                console.error('Error fetching convocatorias:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchConvocatorias();
    }, [isAdminView]);

    const isConvocatoriaCerrada = (c: Convocatoria) => c.estado === 'Cerrada' || isPastDeadline(c.fecha_cierre);

    const filtered = convocatorias.filter(c =>
        c.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.codigo_convocatoria.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const abiertas = filtered.filter(c => !isConvocatoriaCerrada(c));
    const cerradas = filtered.filter(c => isConvocatoriaCerrada(c));

    const displayedConvocatorias = statusFilter === 'ABIERTAS'
        ? abiertas
        : statusFilter === 'CERRADAS'
            ? cerradas
            : filtered;

    return (
        <div className="p-8 lg:p-12 space-y-10 animate-fade-up">
            {/* Header Section */}
            <header className="max-w-4xl space-y-3">
                <div className="flex items-center gap-3">
                    <h1 className="text-2xl md:text-3xl font-semibold text-text-main tracking-tight">Oportunidades de Investigación e Innovación</h1>
                </div>
                <p className="text-text-dim text-sm md:text-base leading-relaxed max-w-2xl font-normal">
                    Explora las convocatorias vigentes y postula tus proyectos de investigación e innovación institucional.
                </p>
            </header>

            {/* Filter & Search Bar */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-surface p-3.5 sm:p-4 rounded-xl border border-border-thin shadow-xs">
                <div className="relative flex-1 min-w-0">
                    <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Buscar por título o código..."
                        className="input-vercel !pl-9 !rounded-lg !py-2 !text-xs md:!text-sm !placeholder:text-text-dim w-full"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                {/* Selector Segmentado de Estado Geist */}
                <div className="flex items-center p-1 bg-surface-hover/80 rounded-lg border border-border-thin self-start md:self-auto shrink-0">
                    <button
                        type="button"
                        onClick={() => setStatusFilter('ALL')}
                        className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-all cursor-pointer ${
                            statusFilter === 'ALL'
                                ? 'bg-surface text-text-main shadow-xs font-semibold'
                                : 'text-text-dim hover:text-text-main'
                        }`}
                    >
                        Todas ({filtered.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setStatusFilter('ABIERTAS')}
                        className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-all cursor-pointer ${
                            statusFilter === 'ABIERTAS'
                                ? 'bg-surface text-text-main shadow-xs font-semibold'
                                : 'text-text-dim hover:text-text-main'
                        }`}
                    >
                        Abiertas ({abiertas.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setStatusFilter('CERRADAS')}
                        className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-all cursor-pointer ${
                            statusFilter === 'CERRADAS'
                                ? 'bg-surface text-text-main shadow-xs font-semibold'
                                : 'text-text-dim hover:text-text-main'
                        }`}
                    >
                        Cerradas ({cerradas.length})
                    </button>
                </div>
            </div>

            {/* Banner de Recuperación de Borrador */}
            {pendingDraft && (
                <DraftBanner
                    status="detected"
                    variant="page"
                    contextText="de una postulación"
                    label={pendingDraft.label}
                    timestamp={pendingDraft.timestamp}
                    onRestore={handleRestoreDraftExternal}
                    onDiscard={handleDiscardDraftExternal}
                    className="max-w-4xl"
                />
            )}


            {/* Grid of Convocatorias */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="h-64 bento-card animate-pulse" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="empty-state py-20">
                    <div className="icon-circle-neutral mb-4">
                        <PenTool size={32} />
                    </div>
                    <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-text-main uppercase tracking-widest">No se encontraron convocatorias</h3>
                        <p className="text-xs text-text-dim">
                            {searchTerm ? `No hay coincidencias para "${searchTerm}"` : 'Vuelve pronto para ver nuevas oportunidades de investigación'}
                        </p>
                    </div>
                </div>
            ) : (
                <div className="space-y-12">
                    {/* SECCIÓN 1: CONVOCATORIAS ABIERTAS (VIGENTES) */}
                    {(statusFilter === 'ALL' || statusFilter === 'ABIERTAS') && (
                        <section className="space-y-4">
                            <div>
                                <h2 className="text-sm md:text-base font-bold text-text-main tracking-tight font-sans">
                                    Convocatorias Abiertas
                                </h2>
                            </div>

                            {abiertas.length === 0 ? (
                                <div className="bento-card p-8 text-center space-y-2 border-dashed">
                                    <p className="text-sm font-semibold text-text-main">No hay convocatorias abiertas en este momento</p>
                                    <p className="text-xs text-text-dim max-w-md mx-auto">
                                        Actualmente no existen convocatorias en periodo de postulación. Puedes revisar las convocatorias anteriores en la sección histórica inferior.
                                    </p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                                    {abiertas.map((c) => {
                                        const tipoNombres = resolveConvocatoriaTipoNombres(c, [], '').filter(Boolean);
                                        return (
                                        <div
                                            key={c.uuid}
                                            onClick={() => handleStartPostulacion(c)}
                                            className={`bento-card p-6 flex flex-col justify-between group relative overflow-hidden transition-all cursor-pointer border-border-thin hover:border-text-main/40 ${selectedConvocatoria?.uuid === c.uuid
                                                ? 'bg-brand/[0.04] border-brand/35 shadow-[0_0_12px_rgba(0,112,243,0.08)]'
                                                : ''
                                            }`}
                                        >
                                            <div className="space-y-4 relative z-0">
                                                <div className="flex justify-between items-center gap-2">
                                                    <span className="font-mono font-medium text-xs text-text-dim">
                                                        {c.codigo_convocatoria}
                                                    </span>
                                                    <div className="text-[10px] font-mono font-semibold uppercase text-success tracking-wider shrink-0">
                                                        <span>{c.estado === 'Borrador' ? 'Borrador' : 'Abierta'}</span>
                                                    </div>
                                                </div>

                                                <div className="space-y-1.5 min-h-[48px]">
                                                    <h3 className="text-base md:text-lg font-bold text-text-main leading-snug group-hover:text-brand transition-colors">
                                                        {c.titulo}
                                                    </h3>
                                                    {tipoNombres.length > 0 && (
                                                        <p className="text-xs font-medium text-text-dim leading-relaxed">
                                                            {tipoNombres.join(' · ')}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="pt-3 border-t border-border-thin/50 flex items-end justify-between gap-3">
                                                    <div className="space-y-0.5">
                                                        <span className="text-[10px] font-mono uppercase tracking-wider text-text-dim flex items-center gap-1">
                                                            <Calendar size={11} />
                                                            <span>Plazo de Cierre</span>
                                                        </span>
                                                        <p className="text-xs font-semibold text-text-main font-mono">
                                                            {formatLocalDate(c.fecha_cierre)}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleToggleBases(c, e.currentTarget);
                                                        }}
                                                        aria-expanded={selectedConvocatoria?.uuid === c.uuid}
                                                        className={`text-xs font-medium underline-offset-4 hover:underline transition-colors cursor-pointer shrink-0 ${
                                                            selectedConvocatoria?.uuid === c.uuid
                                                                ? 'text-text-main underline'
                                                                : 'text-text-dim hover:text-text-main'
                                                        }`}
                                                    >
                                                        Ver bases
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="pt-6 relative z-10">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleStartPostulacion(c);
                                                    }}
                                                    className="btn-vercel-primary w-full flex items-center justify-center gap-2 !h-10 !text-xs font-medium cursor-pointer"
                                                >
                                                    <span>Postular</span>
                                                    <ArrowRight size={13} />
                                                </button>
                                            </div>
                                        </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    )}

                    {/* SECCIÓN 2: CONVOCATORIAS CERRADAS (HISTÓRICO Y CONSULTA) */}
                    {(statusFilter === 'ALL' || statusFilter === 'CERRADAS') && (
                        <section className="space-y-4">
                            <div>
                                <h2 className="text-sm md:text-base font-bold text-text-dim tracking-tight font-sans">
                                    Convocatorias Cerradas
                                </h2>
                            </div>

                            {cerradas.length === 0 ? (
                                <div className="bento-card p-8 text-center space-y-2 border-dashed bg-surface/40">
                                    <p className="text-sm font-semibold text-text-dim">No hay convocatorias cerradas</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                                    {cerradas.map((c) => (
                                        <div
                                            key={c.uuid}
                                            className={`bento-card p-5 flex flex-col justify-between group relative overflow-hidden transition-all bg-surface/50 border-border-thin/70 hover:border-border-thin hover:bg-surface/80 ${selectedConvocatoria?.uuid === c.uuid
                                                ? 'border-text-dim shadow-xs'
                                                : ''
                                            }`}
                                        >
                                            <div className="space-y-3.5 relative z-0">
                                                <div className="flex justify-between items-center gap-2">
                                                    <span className="font-mono text-xs text-text-dim font-medium">
                                                        {c.codigo_convocatoria}
                                                    </span>
                                                    <div className="text-[10px] font-mono font-medium text-text-dim shrink-0">
                                                        <span>Plazo Concluido</span>
                                                    </div>
                                                </div>

                                                <div className="space-y-1 min-h-[44px]">
                                                    <h3 className="text-sm md:text-[15px] font-semibold text-text-main/80 group-hover:text-text-main leading-snug transition-colors">
                                                        {c.titulo}
                                                    </h3>
                                                </div>

                                                <div className="pt-2.5 border-t border-border-thin/40 flex items-center justify-between">
                                                    <div className="space-y-0.5">
                                                        <span className="text-[10px] font-mono uppercase tracking-wider text-text-dim/70 flex items-center gap-1">
                                                            <Calendar size={11} />
                                                            <span>Fecha de Cierre</span>
                                                        </span>
                                                        <p className="text-xs font-mono text-text-dim font-medium">
                                                            {formatLocalDate(c.fecha_cierre)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="pt-5 relative z-10">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleToggleBases(c, e.currentTarget);
                                                    }}
                                                    aria-expanded={selectedConvocatoria?.uuid === c.uuid}
                                                    className="btn-vercel-secondary w-full flex items-center justify-center gap-1.5 !h-9 !text-xs font-medium text-text-dim group-hover:text-text-main cursor-pointer"
                                                >
                                                    <Archive size={12} />
                                                    <span>Consultar Bases Históricas</span>
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    )}
                </div>
            )}

            {/* Lanzador de nuevo proyecto con Convocatoria preseleccionada */}
            {showNewProject && (
                <CreateProjectModal
                    preselectedConvocatoriaId={preselectedConvocatoriaId}
                    onClose={() => {
                        setShowNewProject(false);
                        setPreselectedConvocatoriaId(null);
                        setRestoreDraftOnOpen(false);
                        setSearchParams(prev => {
                            const next = new URLSearchParams(prev);
                            next.delete('postular');
                            return next;
                        });
                    }}
                    onSuccess={(targetPath) => {
                        setShowNewProject(false);
                        setPreselectedConvocatoriaId(null);
                        setRestoreDraftOnOpen(false);
                        navigate(targetPath, { replace: true });
                    }}
                    restoreDraftOnOpen={restoreDraftOnOpen}
                />
            )}

            {/* Tarjeta flotante de bases (popover estilo macOS sin duplicar datos de la tarjeta) */}
            <ConvocatoriaBasesPopover
                convocatoria={selectedConvocatoria}
                anchorEl={basesAnchorEl}
                isClosed={selectedConvocatoria ? isConvocatoriaCerrada(selectedConvocatoria) : false}
                formatDate={(dateStr) => formatLocalDate(dateStr)}
                onClose={handleCloseBases}
            />
        </div>
    );
};

export default PublicConvocatoriasPage;
