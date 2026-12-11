import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, BookOpen, Lightbulb, Loader } from 'lucide-react';
import api from '../../api/axios_config';
import { useAuth } from '../../api/AuthContext';
import { useNotifications } from '../../api/NotificationsContext';
import { useConfirm } from '../../api/ConfirmContext';
import { DocumentTemplateRegistry } from '../../core/documents/registry/DocumentTemplateRegistry';
import { GeistSelect } from '../Common/GeistSelect';
import { useFormDraft, DraftBanner } from '../../core/drafts';
import { fetchCatalog } from '../../core/catalogs';
import { parseCurrencyInput, formatCurrency as formatCurrencyBase } from '../../utils/currencyFormat';

interface CreateProjectModalProps {
    preselectedConvocatoriaId?: number | null;
    initialModalidad?: 'INVESTIGACION' | 'INNOVACION';
    onClose: () => void;
    onSuccess?: (targetUrl: string) => void;
    restoreDraftOnOpen?: boolean;
}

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

const formatCurrency = (val: string | number) =>
    formatCurrencyBase(val, { emptyOnNonPositive: true });

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
    preselectedConvocatoriaId,
    initialModalidad,
    onClose,
    onSuccess,
    restoreDraftOnOpen = false
}) => {
    const navigate = useNavigate();
    const { user, isDocente, isAdmin, isEstudiante } = useAuth();
    const { addToast } = useNotifications();
    const confirm = useConfirm();

    if (isEstudiante) {
        return null;
    }

    const [modalidad, setModalidad] = useState<'INVESTIGACION' | 'INNOVACION'>(initialModalidad || 'INVESTIGACION');
    const [titulo, setTitulo] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [presupuestoEstimado, setPresupuestoEstimado] = useState<string>('');
    const [idCarrera, setIdCarrera] = useState<number>(0);
    const [idConvocatoria, setIdConvocatoria] = useState<number>(preselectedConvocatoriaId || 0);
    const [careerLocked, setCareerLocked] = useState(false);

    const [carreras, setCarreras] = useState<any[]>([]);
    const [convocatorias, setConvocatorias] = useState<any[]>([]);

    const [isLoadingCatalogs, setIsLoadingCatalogs] = useState(true);
    const [isCreating, setIsCreating] = useState(false);
    const [creationStepMsg, setCreationStepMsg] = useState('');
    const [error, setError] = useState<string | null>(null);

    const getCarreraId = (c: any): number => c.idCarrera ?? c.id_carrera ?? 0;
    const getCarreraName = (c: any): string => c.carrera1 ?? c.nombre_carrera ?? c.carrera ?? 'Sin Nombre';

    const getConvocatoriaId = (c: any): number => c.id_convocatoria ?? c.idConvocatoria ?? 0;
    const getConvocatoriaName = (c: any): string => {
        const code = c.codigo_convocatoria ?? c.codigoConvocatoria ?? '';
        const title = c.titulo ?? '';
        return code ? `${code} - ${title}` : title;
    };

    const draftData = useMemo(
        () => ({
            modalidad,
            titulo,
            descripcion,
            presupuestoEstimado,
            idCarrera,
            idConvocatoria,
        }),
        [modalidad, titulo, descripcion, presupuestoEstimado, idCarrera, idConvocatoria]
    );

    const draftBaseline = useMemo(
        () => ({
            modalidad: initialModalidad || ('INVESTIGACION' as const),
            titulo: '',
            descripcion: '',
            presupuestoEstimado: '',
            idCarrera: 0,
            idConvocatoria: preselectedConvocatoriaId || 0,
        }),
        [initialModalidad, preselectedConvocatoriaId]
    );

    const handleRestoreFromDraft = useCallback(
        (parsed: typeof draftData) => {
            if (parsed.modalidad) setModalidad(parsed.modalidad);
            setTitulo(parsed.titulo || '');
            setDescripcion(parsed.descripcion || '');
            setPresupuestoEstimado(parsed.presupuestoEstimado || '');
            if (!careerLocked && parsed.idCarrera) {
                setIdCarrera(parsed.idCarrera);
            }
            if (!preselectedConvocatoriaId && parsed.idConvocatoria) {
                setIdConvocatoria(parsed.idConvocatoria);
            }
        },
        [careerLocked, preselectedConvocatoriaId]
    );

    const handleResetForm = useCallback(() => {
        setTitulo('');
        setDescripcion('');
        setPresupuestoEstimado('');
        if (!preselectedConvocatoriaId) {
            setIdConvocatoria(0);
        }
        setModalidad(initialModalidad || 'INVESTIGACION');
    }, [preselectedConvocatoriaId, initialModalidad]);

    const {
        hasPendingDraft,
        draftMeta,
        isRestored: isDraftRestored,
        restore: handleRestoreDraft,
        discard: handleDiscardDraft,
        clear: clearDraft,
    } = useFormDraft({
        draftId: 'preproposal:new',
        data: draftData,
        baseline: draftBaseline,
        onRestore: handleRestoreFromDraft,
        onReset: handleResetForm,
        getLabel: d => d.titulo.trim() || 'Postulación sin título',
        isDirty: d =>
            d.titulo.trim() !== '' ||
            d.descripcion.trim() !== '' ||
            d.presupuestoEstimado.trim() !== '',
        mode: 'prompt',
        restoreOnOpen,
        actionType: 'new',
    });

    // Tracking inputs for unsaved changes checks on close
    const stateRef = useRef({ titulo, descripcion, presupuestoEstimado, idCarrera, idConvocatoria });
    useEffect(() => {
        stateRef.current = { titulo, descripcion, presupuestoEstimado, idCarrera, idConvocatoria };
    }, [titulo, descripcion, presupuestoEstimado, idCarrera, idConvocatoria]);

    const hasUnsavedChanges = () => {
        const current = stateRef.current;
        return (
            current.titulo.trim() !== '' ||
            current.descripcion.trim() !== '' ||
            current.presupuestoEstimado.trim() !== '' ||
            (!careerLocked && current.idCarrera !== 0) ||
            (!preselectedConvocatoriaId && current.idConvocatoria !== 0)
        );
    };

    const handleRequestClose = async () => {
        if (hasUnsavedChanges()) {
            const confirmed = await confirm({
                title: "Salir del Formulario",
                message: "¿Está seguro de salir? Perderá todos los cambios no guardados en este formulario.",
                confirmText: "Salir",
                cancelText: "Cancelar",
                variant: "warning"
            });
            if (confirmed) {
                onClose();
            }
        } else {
            onClose();
        }
    };

    useEffect(() => {
        const loadCatalogs = async () => {
            try {
                const [allConvs, linkedCareersRaw, carrerasRaw] = await Promise.all([
                    fetchCatalog<any[]>('convocatorias'),
                    isDocente ? fetchCatalog<any[]>('mi-carrera') : Promise.resolve([]),
                    fetchCatalog<any[]>('carreras')
                ]);

                const activeConvs = (allConvs || []).filter((c: any) => {
                    const isBorradorOrAbierta = c.estado === 'Abierta' || (isAdmin && c.estado === 'Borrador');
                    return isBorradorOrAbierta && !isPastDeadline(c.fecha_cierre || c.fechaCierre);
                });

                if (preselectedConvocatoriaId && !activeConvs.some((c: any) => getConvocatoriaId(c) === preselectedConvocatoriaId)) {
                    const preselected = (allConvs || []).find((c: any) => getConvocatoriaId(c) === preselectedConvocatoriaId);
                    if (preselected) {
                        activeConvs.push(preselected);
                    }
                }

                setConvocatorias(activeConvs);

                const linkedCareers = Array.isArray(linkedCareersRaw) ? linkedCareersRaw : [];
                if (isDocente && linkedCareers.length > 0) {
                    setCarreras(linkedCareers);
                    if (linkedCareers.length === 1) {
                        // Solo auto-asignar carrera fija si tiene una sola
                        if (!restoreDraftOnOpen) {
                            setIdCarrera(getCarreraId(linkedCareers[0]));
                        }
                        setCareerLocked(true);
                    } else {
                        // Docente con múltiples carreras: selector desbloqueado
                        setCareerLocked(false);
                        if (!restoreDraftOnOpen && idCarrera === 0) {
                            setIdCarrera(getCarreraId(linkedCareers[0]));
                        }
                    }
                } else {
                    setCarreras(Array.isArray(carrerasRaw) ? carrerasRaw : []);
                }

                if (preselectedConvocatoriaId) {
                    setIdConvocatoria(preselectedConvocatoriaId);
                }
            } catch (err) {
                console.error("[DIITRA] Error loading catalogs for wizard:", err);
                setError("No se pudieron cargar los catálogos institucionales.");
            } finally {
                setIsLoadingCatalogs(false);
            }
        };
        loadCatalogs();
    }, [preselectedConvocatoriaId, isDocente]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isCreating) {
                handleRequestClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isCreating]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!titulo.trim()) return setError("El título / tema del proyecto es obligatorio.");
        if (!descripcion.trim()) return setError("La descripción de la prepropuesta es obligatoria.");

        const parsedBudget = parseCurrencyInput(presupuestoEstimado);
        if (parsedBudget <= 0) {
            return setError("Debe ingresar un presupuesto estimado válido y mayor a cero.");
        }
        if (idCarrera === 0) {
            return setError(carreras.length > 0
                ? "Debe seleccionar una carrera para su postulación."
                : (isDocente
                    ? "No se encontró una carrera vinculada a su perfil docente. Contacte al administrador institucional."
                    : "Debe seleccionar una carrera asociada."));
        }
        if (idConvocatoria === 0) return setError("Debe vincular su propuesta a una convocatoria.");

        const selected = convocatorias.find(c => getConvocatoriaId(c) === idConvocatoria);
        if (selected && isPastDeadline(selected.fecha_cierre || selected.fechaCierre)) {
            return setError("La convocatoria seleccionada ha cerrado debido a que el plazo límite ha vencido.");
        }

        setIsCreating(true);
        setError(null);

        try {
            const isInnovacion = modalidad === 'INNOVACION';
            const templateCode = isInnovacion ? 'PROTOCOLO_INNOVACION' : 'PROTOCOLO_INVESTIGACION';

            setCreationStepMsg(isInnovacion 
                ? "Creando el expediente de innovación y transferencia..."
                : "Creando el expediente digital de investigación...");

            const response = await api.post('/documents/instances', {
                templateCode,
                entityUuid: 'GLOBAL',
                title: titulo.trim().toUpperCase()
            });

            const newUuid = response.data?.uuid;
            if (!newUuid) {
                throw new Error("No se recibió el identificador único del proyecto.");
            }

            setCreationStepMsg(isInnovacion
                ? "Vinculando convocatoria y estructurando secciones de innovación..."
                : "Vinculando convocatoria y estructurando secciones CACES...");

            const selectedConv = convocatorias.find(c => getConvocatoriaId(c) === idConvocatoria);
            const convPeriodoName = selectedConv?.periodo_nombre ?? selectedConv?.periodoNombre ?? selectedConv?.periodo ?? selectedConv?.id_periodo_navigation?.detalle ?? selectedConv?.idPeriodoNavigation?.detalle ?? '';
            const selectedCarreraObj = carreras.find(c => getCarreraId(c) === idCarrera);
            const carreraName = selectedCarreraObj ? getCarreraName(selectedCarreraObj) : '';

            const initialMetadata = isInnovacion ? {
                ...DocumentTemplateRegistry.PROTOCOLO_INNOVACION.schema,
                Uuid: newUuid,
                Modalidad: 'INNOVACION',
                modalidad: 'INNOVACION',
                Titulo: titulo.trim().toUpperCase(),
                IdCarrera: idCarrera,
                Carrera: carreraName,
                IdConvocatoria: idConvocatoria,
                Periodo: convPeriodoName,
                DirectorProyecto: user?.nombre_completo || '',
                DescripcionProyecto: descripcion.trim(),
                DescripcionInnovacion: descripcion.trim(),
                ResumenProyecto: descripcion.trim(),
                CostoTotal: parsedBudget,
                costoTotal: parsedBudget,
                costo_total: parsedBudget,
                PresupuestoEstimado: parsedBudget,
                presupuestoEstimado: parsedBudget,
                presupuesto_estimado: parsedBudget,
                Estado: 'Prepropuesta'
            } : {
                ...DocumentTemplateRegistry.PROTOCOLO_INVESTIGACION.schema,
                Uuid: newUuid,
                Modalidad: 'INVESTIGACION',
                modalidad: 'INVESTIGACION',
                Titulo: titulo.trim().toUpperCase(),
                IdCarrera: idCarrera,
                Carrera: carreraName,
                IdConvocatoria: idConvocatoria,
                Periodo: convPeriodoName,
                DirectorProyecto: user?.nombre_completo || '',
                DescripcionProyecto: descripcion.trim(),
                CostoTotal: parsedBudget,
                costoTotal: parsedBudget,
                costo_total: parsedBudget,
                PresupuestoEstimado: parsedBudget,
                presupuestoEstimado: parsedBudget,
                presupuesto_estimado: parsedBudget,
                Estado: 'Prepropuesta'
            };

            await api.patch(`/documents/instances/${newUuid}/metadata`, initialMetadata);

            setCreationStepMsg("Enviando prepropuesta a revisión institucional...");

            clearDraft();

            const targetPath = isInnovacion 
                ? '/innovacion' 
                : (isAdmin ? '/investigacion' : '/investigacion/mis-proyectos');

            const actionLabel = "Ver";

            addToast(
                isInnovacion ? "Propuesta de Innovación Enviada" : "Prepropuesta de Investigación Enviada",
                isInnovacion 
                    ? "Su propuesta fue enviada exitosamente para revisión."
                    : "Su prepropuesta fue registrada y enviada para revisión institucional.",
                "success",
                targetPath,
                undefined,
                actionLabel
            );

            setTimeout(() => {
                window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
                if (onSuccess) {
                    onSuccess(targetPath);
                } else {
                    navigate(targetPath, { replace: true });
                    onClose();
                }
            }, 600);

        } catch (err: any) {
            console.error("[DIITRA] Error creating proposal:", err);
            setError(err.response?.data?.message || "Ocurrió un error inesperado al iniciar la postulación.");
            setIsCreating(false);
        }
    };

    const selectedCarrera = carreras.find(c => getCarreraId(c) === idCarrera);
    const selectedCarreraName = selectedCarrera ? getCarreraName(selectedCarrera) : "Seleccione una carrera asociada...";

    const selectedConvocatoria = convocatorias.find(c => getConvocatoriaId(c) === idConvocatoria);
    const selectedConvocatoriaLabel = selectedConvocatoria ? getConvocatoriaName(selectedConvocatoria) : "Seleccione una convocatoria...";
    const isSelectedExpired = selectedConvocatoria && isPastDeadline(selectedConvocatoria.fecha_cierre || selectedConvocatoria.fechaCierre);

    return createPortal(
        <div className="fixed inset-0 z-[110] flex justify-end">
            <div
                className="absolute inset-0 bg-bg-deep/90 backdrop-blur-sm cursor-pointer"
                onClick={() => !isCreating && handleRequestClose()}
            />

            <div className="relative w-full max-w-2xl h-full bg-surface border-l border-border-thin flex flex-col z-10 animate-slide-in-right overflow-hidden">

                <div className="flex items-center justify-between px-8 py-6 border-b border-border-thin bg-surface">
                    <div>
                        <h3 className="text-base font-semibold text-text-main tracking-tight">Iniciar Nueva Postulación</h3>
                    </div>
                    {!isCreating && (
                        <button
                            onClick={handleRequestClose}
                            className="p-2 rounded-lg text-text-dim hover:text-text-main hover:bg-surface-hover transition-colors cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-8 bg-surface">
                    {isCreating ? (
                        <div className="py-16 flex flex-col items-center justify-center gap-6 animate-fade-in text-center">
                            <div className="w-10 h-10 border-2 border-text-main border-t-transparent rounded-full animate-spin" />
                            <div className="space-y-1">
                                <h4 className="text-xs font-black text-text-main uppercase tracking-widest">Creando Proyecto</h4>
                                <p className="text-[10px] text-text-dim font-bold uppercase tracking-wider px-4">{creationStepMsg}</p>
                            </div>
                        </div>
                    ) : isLoadingCatalogs ? (
                        <div className="py-20 flex flex-col items-center justify-center gap-4 text-text-dim font-mono text-[10px] uppercase tracking-widest">
                            <Loader className="animate-spin text-text-main" size={20} />
                            <span>Cargando catálogos de investigación...</span>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-5">

                            {/* Banner de Recuperación o Restauración de Borrador */}
                            {hasPendingDraft && (
                                <DraftBanner
                                    status="detected"
                                    variant="inline"
                                    contextText="de esta postulación"
                                    label={draftMeta?.label}
                                    timestamp={draftMeta?.timestamp}
                                    onRestore={handleRestoreDraft}
                                    onDiscard={handleDiscardDraft}
                                    className="mb-6"
                                />
                            )}

                            {isDraftRestored && (
                                <DraftBanner
                                    status="restored"
                                    variant="inline"
                                    onDiscard={handleDiscardDraft}
                                    className="mb-6"
                                />
                            )}

                            {error && (
                                <div className="badge-vercel-error !rounded-md !p-3 text-[10px] font-black uppercase tracking-wider w-full">
                                    {error}
                                </div>
                            )}

                            {/* Selector de Modalidad: Investigación vs Innovación */}
                            <div className="space-y-2">
                                <label className="block text-[10px] font-bold text-text-main uppercase tracking-wider">
                                    Modalidad de Postulación Institucional
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setModalidad('INVESTIGACION')}
                                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative flex flex-col justify-between gap-2.5 ${
                                            modalidad === 'INVESTIGACION'
                                                ? 'bg-surface border-text-main shadow-xs'
                                                : 'bg-surface border-border-thin hover:border-border-hover hover:bg-surface-hover/60'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between w-full">
                                            <div className="flex items-center gap-2">
                                                <BookOpen
                                                    size={16}
                                                    className={`transition-colors ${
                                                        modalidad === 'INVESTIGACION' ? 'text-text-main' : 'text-text-dim'
                                                    }`}
                                                />
                                                <span className="text-xs font-semibold text-text-main">Investigación Aplicada</span>
                                            </div>
                                            <span className={`text-[10px] font-mono transition-colors ${
                                                modalidad === 'INVESTIGACION' ? 'text-text-main font-semibold' : 'text-text-dim font-medium'
                                            }`}>
                                                I+D
                                            </span>
                                        </div>
                                        <p className="text-[11.5px] text-text-dim leading-relaxed">
                                            Proyectos con rigor empírico, enfoque en ODS y solución de problemáticas sociales o productivas.
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setModalidad('INNOVACION')}
                                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative flex flex-col justify-between gap-2.5 ${
                                            modalidad === 'INNOVACION'
                                                ? 'bg-surface border-text-main shadow-xs'
                                                : 'bg-surface border-border-thin hover:border-border-hover hover:bg-surface-hover/60'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between w-full">
                                            <div className="flex items-center gap-2">
                                                <Lightbulb
                                                    size={16}
                                                    className={`transition-colors ${
                                                        modalidad === 'INNOVACION' ? 'text-text-main' : 'text-text-dim'
                                                    }`}
                                                />
                                                <span className="text-xs font-semibold text-text-main">Innovación Tecnológica</span>
                                            </div>
                                            <span className={`text-[10px] font-mono transition-colors ${
                                                modalidad === 'INNOVACION' ? 'text-text-main font-semibold' : 'text-text-dim font-medium'
                                            }`}>
                                                I+D+i / TT
                                            </span>
                                        </div>
                                        <p className="text-[11.5px] text-text-dim leading-relaxed">
                                            Desarrollo de prototipos, software, procesos técnicos o modelos transferibles al sector empresarial.
                                        </p>
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[10px] font-bold text-text-main uppercase tracking-wider">
                                    Título Preliminar de la Propuesta
                                </label>
                                <textarea
                                    value={titulo}
                                    onChange={(e) => setTitulo(e.target.value)}
                                    placeholder={modalidad === 'INNOVACION'
                                        ? "Estructura sugerida: [Acción/Objetivo] + [Tecnología o tema] + [Sector o población beneficiaria]\n\nEj: Diseño e implementación de un sistema IoT para la optimización del consumo energético en talleres automotrices del DMQ"
                                        : "Estructura sugerida: [Acción/Objetivo] + [Tecnología o tema] + [Sector o población beneficiaria]\n\nEj: Estudio empírico y modelo de gestión logística para la reducción de mermas en microempresas del sector textil"
                                    }
                                    className="input-vercel !h-28 !text-xs resize-none placeholder:!text-[10.5px] !placeholder:text-text-dim/50 leading-relaxed font-sans"
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[10px] font-bold text-text-main uppercase tracking-wider">
                                    Descripción y Justificación de la Prepropuesta
                                </label>
                                <textarea
                                    value={descripcion}
                                    onChange={(e) => setDescripcion(e.target.value)}
                                    placeholder={`Síntesis inicial de la idea para revisión de pertinencia por la comisión de DIITRA (LOES · CACES).\n\n1. Problema identificado:\n(Describa la necesidad, deficiencia o problemática concreta que busca atender)\n\n2. Solución propuesta u objetivo preliminar:\n(Qué se propone investigar, desarrollar o implementar tecnológicamente)\n\n3. Impacto y beneficiarios:\n(Estudiantes, comunidad, sector productivo o institución)`}
                                    className="input-vercel !h-48 !text-xs resize-none placeholder:!text-[10.5px] !placeholder:text-text-dim/50 leading-relaxed font-sans"
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[10px] font-bold text-text-main uppercase tracking-wider">
                                    Presupuesto Referencial Estimado (USD)
                                </label>
                                <div className="relative flex items-center">
                                    <span className="absolute left-3 text-xs font-bold text-text-dim/60 select-none">$</span>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        value={presupuestoEstimado}
                                        onFocus={(e) => e.target.select()}
                                        onKeyDown={(e) => {
                                            if (
                                                ['Backspace', 'Tab', 'Enter', 'Escape', 'ArrowLeft', 'ArrowRight', 'Delete', 'Home', 'End'].includes(e.key) ||
                                                e.ctrlKey || e.metaKey
                                            ) {
                                                return;
                                            }
                                            if (!/^[0-9.,]$/.test(e.key)) {
                                                e.preventDefault();
                                            }
                                        }}
                                        onPaste={(e) => {
                                            const pasteData = e.clipboardData.getData('text');
                                            if (/[^0-9.,]/.test(pasteData)) {
                                                e.preventDefault();
                                                const cleaned = pasteData.replace(/[^0-9.,]/g, '');
                                                if (cleaned) {
                                                    const input = e.currentTarget;
                                                    const start = input.selectionStart || 0;
                                                    const end = input.selectionEnd || 0;
                                                    const nextVal = presupuestoEstimado.slice(0, start) + cleaned + presupuestoEstimado.slice(end);
                                                    setPresupuestoEstimado(nextVal.replace(/([.,]){2,}/g, '$1'));
                                                }
                                            }
                                        }}
                                        onChange={(e) => {
                                            const cleaned = e.target.value.replace(/[^0-9.,]/g, '').replace(/([.,]){2,}/g, '$1');
                                            setPresupuestoEstimado(cleaned);
                                        }}
                                        placeholder="500.00"
                                        className="input-vercel !pl-7 !text-xs !font-bold !placeholder:text-text-dim/40"
                                        required
                                    />
                                </div>

                                {presupuestoEstimado && parseCurrencyInput(presupuestoEstimado) > 0 && (
                                    <div className="text-[11px] font-medium text-text-dim/90 ml-1 mt-1 p-2 bg-surface-hover/80 border border-border-thin rounded-md animate-fade-in w-fit">
                                        <span>Valor referencial: {formatCurrency(presupuestoEstimado)} USD</span>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[10px] font-bold text-text-main uppercase tracking-wider">
                                    Carrera / Unidad Académica Solicitante
                                </label>
                                <GeistSelect
                                    value={idCarrera || ''}
                                    onChange={(val) => setIdCarrera(Number(val))}
                                    placeholder="Seleccione la carrera asociada..."
                                    disabled={careerLocked}
                                    options={carreras.map(c => ({
                                        value: getCarreraId(c),
                                        label: getCarreraName(c)
                                    }))}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[10px] font-bold text-text-main uppercase tracking-wider">
                                    Convocatoria Vinculada
                                </label>
                                <GeistSelect
                                    value={idConvocatoria || ''}
                                    onChange={(val) => setIdConvocatoria(Number(val))}
                                    placeholder="Seleccione una convocatoria..."
                                    disabled={!!preselectedConvocatoriaId}
                                    options={convocatorias.map(c => ({
                                        value: getConvocatoriaId(c),
                                        label: getConvocatoriaName(c)
                                    }))}
                                />
                            </div>

                            <div className="pt-4 flex gap-3">
                                <button
                                    type="button"
                                    onClick={handleRequestClose}
                                    className="btn-vercel-secondary flex-1 py-3"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={!!isSelectedExpired}
                                    className="btn-vercel-primary flex-1 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isSelectedExpired ? "Convocatoria Cerrada" : "Enviar Prepropuesta"}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};
