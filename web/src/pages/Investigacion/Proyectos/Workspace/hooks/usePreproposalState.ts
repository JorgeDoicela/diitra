import React, { useState, useEffect, useCallback, useMemo, createElement } from 'react';
import api from '../../../../../api/axios_config';
import { fetchCatalogCached } from '../../../../../core/catalogs';
import { formatCurrency as formatCurrencyBase } from '../../../../../utils/currencyFormat';
import { useNotifications } from '../../../../../api/NotificationsContext';
import { useConfirm } from '../../../../../api/ConfirmContext';
import { useFormDraft } from '../../../../../core/drafts';

export interface ParsedObservations {
    general?: string;
    carrera?: string;
    titulo?: string;
    descripcion?: string;
    presupuesto?: string;
}

export const parseObservation = (obsText: string): ParsedObservations => {
    if (!obsText) return {};

    const hasAnyTag = obsText.includes('[GENERAL]') ||
        obsText.includes('[CARRERA/UNIDAD]') ||
        obsText.includes('[TEMA/TÍTULO]') ||
        obsText.includes('[DESCRIPCIÓN]') ||
        obsText.includes('[PRESUPUESTO]');

    if (!hasAnyTag) {
        return { general: obsText };
    }

    const parsed: ParsedObservations = {};

    const regexGeneral = /\[GENERAL\]\s*([\s\S]*?)(?=\[CARRERA\/UNIDAD\]|\[TEMA\/TÍTULO\]|\[DESCRIPCIÓN\]|\[PRESUPUESTO\]|$)/i;
    const regexCarrera = /\[CARRERA\/UNIDAD\]\s*([\s\S]*?)(?=\[GENERAL\]|\[TEMA\/TÍTULO\]|\[DESCRIPCIÓN\]|\[PRESUPUESTO\]|$)/i;
    const regexTitulo = /\[TEMA\/TÍTULO\]\s*([\s\S]*?)(?=\[GENERAL\]|\[CARRERA\/UNIDAD\]|\[DESCRIPCIÓN\]|\[PRESUPUESTO\]|$)/i;
    const regexDescripcion = /\[DESCRIPCIÓN\]\s*([\s\S]*?)(?=\[GENERAL\]|\[CARRERA\/UNIDAD\]|\[TEMA\/TÍTULO\]|\[PRESUPUESTO\]|$)/i;
    const regexPresupuesto = /\[PRESUPUESTO\]\s*([\s\S]*?)(?=\[GENERAL\]|\[CARRERA\/UNIDAD\]|\[TEMA\/TÍTULO\]|\[DESCRIPCIÓN\]|$)/i;

    const matchGeneral = obsText.match(regexGeneral);
    const matchCarrera = obsText.match(regexCarrera);
    const matchTitulo = obsText.match(regexTitulo);
    const matchDescripcion = obsText.match(regexDescripcion);
    const matchPresupuesto = obsText.match(regexPresupuesto);

    if (matchGeneral && matchGeneral[1].trim()) parsed.general = matchGeneral[1].trim();
    if (matchCarrera && matchCarrera[1].trim()) parsed.carrera = matchCarrera[1].trim();
    if (matchTitulo && matchTitulo[1].trim()) parsed.titulo = matchTitulo[1].trim();
    if (matchDescripcion && matchDescripcion[1].trim()) parsed.descripcion = matchDescripcion[1].trim();
    if (matchPresupuesto && matchPresupuesto[1].trim()) parsed.presupuesto = matchPresupuesto[1].trim();

    return parsed;
};

export const formatCurrency = (val: string) =>
    formatCurrencyBase(val, { emptyOnNonPositive: true });

export function usePreproposalState(
    currentProject: any,
    resolvedProjectUuid: string | null,
    fetchProject: () => Promise<void>
) {
    const { addToast } = useNotifications();
    const confirm = useConfirm();

    const [adminObservation, setAdminObservation] = useState('');
    const [feedbackMode, setFeedbackMode] = useState<'general' | 'secciones'>('general');
    const [sectionObservations, setSectionObservations] = useState({
        carrera: '',
        titulo: '',
        descripcion: '',
        presupuesto: ''
    });
    const [activeSectionTab, setActiveSectionTab] = useState<'carrera' | 'titulo' | 'descripcion' | 'presupuesto'>('carrera');
    const [isSubmittingAdminReview, setIsSubmittingAdminReview] = useState(false);

    const [editTitulo, setEditTitulo] = useState('');
    const [editDescripcion, setEditDescripcion] = useState('');
    const [editPresupuesto, setEditPresupuesto] = useState('');
    const [isSavingPreproposal, setIsSavingPreproposal] = useState(false);

    const [trazabilidad, setTrazabilidad] = useState<any[]>([]);
    const [isLoadingTrazabilidad, setIsLoadingTrazabilidad] = useState(false);

    const inFlightTraceabilityRef = React.useRef<string | null>(null);

    const fetchTrazabilidad = useCallback(async (silent = false) => {
        if (!resolvedProjectUuid) return;
        if (inFlightTraceabilityRef.current === resolvedProjectUuid) return;
        inFlightTraceabilityRef.current = resolvedProjectUuid;

        if (!silent) setIsLoadingTrazabilidad(true);
        try {
            const res = await api.get(`/projects/${resolvedProjectUuid}/traceability`);
            setTrazabilidad(res.data || []);
        } catch (e) {
            console.error("Error al cargar la trazabilidad", e);
        } finally {
            inFlightTraceabilityRef.current = null;
            if (!silent) setIsLoadingTrazabilidad(false);
        }
    }, [resolvedProjectUuid]);

    const [docenteCarreras, setDocenteCarreras] = useState<any[]>([]);
    const [editIdCarrera, setEditIdCarrera] = useState<number>(0);

    useEffect(() => {
        let isMounted = true;
        fetchCatalogCached('/catalogs/mi-carrera', () => api.get('/catalogs/mi-carrera'))
            .then((data) => {
                if (isMounted && Array.isArray(data)) {
                    setDocenteCarreras(data);
                }
            })
            .catch((err) => console.error("[usePreproposalState] Error cargando carreras del docente:", err));
        return () => { isMounted = false; };
    }, []);

    useEffect(() => {
        if (currentProject) {
            setEditTitulo(currentProject.title || '');
            setEditDescripcion(currentProject.descripcion || '');
            setEditPresupuesto(currentProject.presupuesto?.toString() || '');
            const projCarreraId = currentProject.idCarrera || currentProject.id_carrera || 0;
            if (projCarreraId) {
                setEditIdCarrera(Number(projCarreraId));
            } else if (currentProject.carrera && docenteCarreras.length > 0) {
                const match = docenteCarreras.find((c: any) =>
                    (c.carrera1 || c.nombre_carrera || c.carrera || '').trim().toLowerCase() === currentProject.carrera.trim().toLowerCase()
                );
                if (match) {
                    setEditIdCarrera(match.idCarrera ?? match.id_carrera ?? 0);
                }
            }
        }
    }, [currentProject, docenteCarreras]);

    const adminReviewDraftData = useMemo(
        () => ({ feedbackMode, adminObservation, sectionObservations }),
        [feedbackMode, adminObservation, sectionObservations]
    );
    const adminReviewDraftBaseline = useMemo(
        () => ({
            feedbackMode: 'general' as 'general' | 'secciones',
            adminObservation: '',
            sectionObservations: { carrera: '', titulo: '', descripcion: '', presupuesto: '' },
        }),
        []
    );
    const adminReviewDraft = useFormDraft({
        draftId: resolvedProjectUuid ? `preproposal:admin-review:${resolvedProjectUuid}` : null,
        data: adminReviewDraftData,
        baseline: adminReviewDraftBaseline,
        enabled: Boolean(resolvedProjectUuid && currentProject?.status === 'Prepropuesta'),
        mode: 'prompt',
        actionType: 'edit',
        entityId: resolvedProjectUuid || undefined,
        isDirty: d =>
            d.adminObservation.trim() !== '' ||
            Object.values(d.sectionObservations).some(v => v.trim() !== ''),
        getLabel: () => currentProject?.title || 'Observaciones de prepropuesta',
        onRestore: useCallback((r: typeof adminReviewDraftData) => {
            if (r.feedbackMode === 'general' || r.feedbackMode === 'secciones') {
                setFeedbackMode(r.feedbackMode);
            }
            setAdminObservation(r.adminObservation || '');
            if (r.sectionObservations) {
                setSectionObservations({
                    carrera: r.sectionObservations.carrera || '',
                    titulo: r.sectionObservations.titulo || '',
                    descripcion: r.sectionObservations.descripcion || '',
                    presupuesto: r.sectionObservations.presupuesto || '',
                });
            }
        }, []),
        onReset: useCallback(() => {
            setFeedbackMode('general');
            setAdminObservation('');
            setSectionObservations({ carrera: '', titulo: '', descripcion: '', presupuesto: '' });
        }, []),
    });

    const authorEditDraftData = useMemo(
        () => ({ editTitulo, editDescripcion, editPresupuesto, editIdCarrera }),
        [editTitulo, editDescripcion, editPresupuesto, editIdCarrera]
    );
    const authorEditDraftBaseline = useMemo(
        () => ({
            editTitulo: currentProject?.title || '',
            editDescripcion: currentProject?.descripcion || '',
            editPresupuesto: currentProject?.presupuesto?.toString() || '',
            editIdCarrera: Number(currentProject?.idCarrera || currentProject?.id_carrera || 0),
        }),
        [currentProject]
    );
    const authorEditDraft = useFormDraft({
        draftId: resolvedProjectUuid ? `preproposal:author-edit:${resolvedProjectUuid}` : null,
        data: authorEditDraftData,
        baseline: authorEditDraftBaseline,
        enabled: Boolean(resolvedProjectUuid && currentProject?.status === 'Prepropuesta Rechazada'),
        mode: 'prompt',
        actionType: 'edit',
        entityId: resolvedProjectUuid || undefined,
        getLabel: d => d.editTitulo.trim() || currentProject?.title || 'Corrección de prepropuesta',
        onRestore: useCallback((r: typeof authorEditDraftData) => {
            if (typeof r.editTitulo === 'string') setEditTitulo(r.editTitulo);
            if (typeof r.editDescripcion === 'string') setEditDescripcion(r.editDescripcion);
            if (typeof r.editPresupuesto === 'string') setEditPresupuesto(r.editPresupuesto);
            if (typeof r.editIdCarrera === 'number' && r.editIdCarrera > 0) setEditIdCarrera(r.editIdCarrera);
        }, []),
        onReset: useCallback(() => {
            setEditTitulo(authorEditDraftBaseline.editTitulo);
            setEditDescripcion(authorEditDraftBaseline.editDescripcion);
            setEditPresupuesto(authorEditDraftBaseline.editPresupuesto);
            setEditIdCarrera(authorEditDraftBaseline.editIdCarrera);
        }, [authorEditDraftBaseline]),
    });

    const handleGuardarYReenviar = async (nuevoTitulo: string, nuevaDescripcion: string, nuevoPresupuesto: string, nuevoIdCarrera?: number) => {
        if (!nuevoTitulo.trim()) {
            addToast("Validación", "El título de la prepropuesta es obligatorio.", "warning");
            return;
        }
        if (!nuevaDescripcion.trim()) {
            addToast("Validación", "La descripción de la prepropuesta es obligatoria.", "warning");
            return;
        }
        const parsedBudget = parseFloat(nuevoPresupuesto);
        if (isNaN(parsedBudget) || parsedBudget <= 0) {
            addToast("Validación", "Debe ingresar un presupuesto estimado válido y mayor a cero.", "warning");
            return;
        }

        setIsSavingPreproposal(true);
        try {
            const isInnovacion = Boolean(
                String(currentProject?.modalidad || currentProject?.modalidad_proyecto || '').toUpperCase() === 'INNOVACION' ||
                String(currentProject?.template_code || currentProject?.templateCode || '').toUpperCase().includes('INNOVACION')
            );
            const docInstanceRes = await api.get(`/documents/instances/resolve`, {
                params: {
                    templateCode: isInnovacion ? 'PROTOCOLO_INNOVACION' : 'PROTOCOLO_INVESTIGACION',
                    entityUuid: resolvedProjectUuid
                }
            });
            const pInstanceUuid = docInstanceRes.data?.uuid || docInstanceRes.data?.Uuid;
            if (!pInstanceUuid) throw new Error("No se pudo resolver el expediente del protocolo.");

            const instanceRes = await api.get(`/documents/instances/${pInstanceUuid}`);
            const currentMetadata = instanceRes.data?.data_snapshot_json
                ? JSON.parse(instanceRes.data.data_snapshot_json)
                : {};

            const finalCarreraId = nuevoIdCarrera ?? editIdCarrera;

            const updatedMetadata = {
                ...currentMetadata,
                Titulo: nuevoTitulo.trim().toUpperCase(),
                DescripcionProyecto: nuevaDescripcion.trim(),
                CostoTotal: parsedBudget,
                costoTotal: parsedBudget,
                costo_total: parsedBudget,
                PresupuestoEstimado: parsedBudget,
                presupuestoEstimado: parsedBudget,
                presupuesto_estimado: parsedBudget,
                ...(finalCarreraId > 0 ? {
                    IdCarrera: finalCarreraId,
                    idCarrera: finalCarreraId,
                    id_carrera: finalCarreraId
                } : {}),
                Estado: 'Prepropuesta'
            };

            await api.patch(`/documents/instances/${pInstanceUuid}/metadata`, updatedMetadata);

            await api.post(`/projects/${currentProject.uuid}/transition?newState=Prepropuesta&observation=${encodeURIComponent("Reenvío de prepropuesta corregida")}`);
            authorEditDraft.clear();

            addToast(
                "Reenvío Exitoso",
                "Su prepropuesta ha sido corregida y reenviada para revisión.",
                "success",
                undefined,
                async () => {
                    try {
                        await api.post(`/projects/${currentProject.uuid}/transition?newState=Prepropuesta%20Rechazada&observation=${encodeURIComponent("Reversión: Cancelación del reenvío de la prepropuesta para continuar atendiendo observaciones.")}`);
                        addToast("Acción Revertida", "El reenvío ha sido cancelado. El documento permanece en etapa de corrección.", "info");
                        window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
                        await fetchProject();
                    } catch (err: any) {
                        console.error("[Undo Resubmission] Failed:", err);
                        addToast("Error al Revertir", err.response?.data?.error || "No se pudo deshacer el reenvío de la prepropuesta.", "error");
                    }
                }
            );
            window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
            await fetchProject();
        } catch (e: any) {
            console.error("Error al reenviar prepropuesta", e);
            addToast("Error al Reenviar", e.response?.data?.message || "Ocurrió un error al intentar reenviar la prepropuesta.", "error");
        } finally {
            setIsSavingPreproposal(false);
        }
    };

    const handleAdminAprobarPrepropuesta = async () => {
        if (!currentProject?.uuid) return;

        if (!currentProject.title?.trim()) {
            addToast("Validación de Prepropuesta", "No se puede aprobar la prepropuesta porque el tema/título está vacío.", "warning");
            return;
        }

        if (!await confirm({
            title: "Aprobar Prepropuesta",
            message: `¿Está seguro de aprobar la idea del proyecto "${currentProject.title}"? Esto habilitará al docente para iniciar la formulación completa.`,
            confirmText: "Aprobar",
            cancelText: "Cancelar",
            variant: "warning"
        })) return;

        setIsSubmittingAdminReview(true);
        try {
            const lines = [];
            if (adminObservation.trim()) {
                lines.push(`[GENERAL] ${adminObservation.trim()}`);
            }
            if (sectionObservations.carrera.trim()) {
                lines.push(`[CARRERA/UNIDAD] ${sectionObservations.carrera.trim()}`);
            }
            if (sectionObservations.titulo.trim()) {
                lines.push(`[TEMA/TÍTULO] ${sectionObservations.titulo.trim()}`);
            }
            if (sectionObservations.descripcion.trim()) {
                lines.push(`[DESCRIPCIÓN] ${sectionObservations.descripcion.trim()}`);
            }
            if (sectionObservations.presupuesto.trim()) {
                lines.push(`[PRESUPUESTO] ${sectionObservations.presupuesto.trim()}`);
            }
            const finalObservation = lines.join('\n\n');

            const isInnovacion = Boolean(
                String(currentProject?.modalidad || currentProject?.modalidad_proyecto || '').toUpperCase() === 'INNOVACION' ||
                String(currentProject?.template_code || currentProject?.templateCode || '').toUpperCase().includes('INNOVACION')
            );
            const obs = finalObservation || `Idea de proyecto aprobada por Dirección de ${isInnovacion ? 'Innovación' : 'Investigación'}`;
            await api.post(`/projects/${currentProject.uuid}/transition?newState=Borrador&observation=${encodeURIComponent(obs)}`);
            addToast(
                "Idea Aprobada",
                "La prepropuesta ha sido aprobada con éxito. Se ha notificado al docente.",
                "success",
                undefined,
                async () => {
                    try {
                        await api.post(`/projects/${currentProject.uuid}/transition?newState=Prepropuesta&observation=${encodeURIComponent("Reversión: Cancelación de la aprobación de la prepropuesta.")}`);
                        addToast("Acción Revertida", "La aprobación ha sido cancelada. La prepropuesta ha retornado a estado pendiente de revisión.", "info");
                        window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
                        await fetchProject();
                    } catch (err: any) {
                        console.error("[Undo Approval] Failed:", err);
                        addToast("Error al Revertir", err.response?.data?.error || "No se pudo deshacer la aprobación de la prepropuesta.", "error");
                    }
                }
            );
            adminReviewDraft.clear();
            setAdminObservation('');
            setSectionObservations({ carrera: '', titulo: '', descripcion: '', presupuesto: '' });
            window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
            await fetchProject();
        } catch (e: any) {
            console.error("Error al aprobar prepropuesta", e);
            addToast("Error", e.response?.data?.message || "Ocurrió un error al intentar aprobar la prepropuesta.", "error");
        } finally {
            setIsSubmittingAdminReview(false);
        }
    };

    const handleAdminDevolverPrepropuesta = async () => {
        if (!currentProject?.uuid) return;

        const lines = [];
        if (adminObservation.trim()) {
            lines.push(`[GENERAL] ${adminObservation.trim()}`);
        }
        if (sectionObservations.carrera.trim()) {
            lines.push(`[CARRERA/UNIDAD] ${sectionObservations.carrera.trim()}`);
        }
        if (sectionObservations.titulo.trim()) {
            lines.push(`[TEMA/TÍTULO] ${sectionObservations.titulo.trim()}`);
        }
        if (sectionObservations.descripcion.trim()) {
            lines.push(`[DESCRIPCIÓN] ${sectionObservations.descripcion.trim()}`);
        }
        if (sectionObservations.presupuesto.trim()) {
            lines.push(`[PRESUPUESTO] ${sectionObservations.presupuesto.trim()}`);
        }
        const finalObservation = lines.join('\n\n');

        if (!finalObservation) {
            addToast("Validación", "Debe ingresar una observación detallando los motivos de la devolución.", "warning");
            return;
        }

        if (finalObservation.length < 10) {
            addToast("Validación", "Debe ingresar una observación detallada de al menos 10 caracteres para justificar la devolución.", "warning");
            return;
        }

        const hasGeneral = Boolean(adminObservation.trim());
        const sectionList: { label: string; text: string }[] = [];
        if (sectionObservations.carrera.trim()) {
            sectionList.push({ label: 'Carrera / Unidad Postulante', text: sectionObservations.carrera.trim() });
        }
        const isInnovacion = Boolean(
            String(currentProject?.modalidad || currentProject?.modalidad_proyecto || '').toUpperCase() === 'INNOVACION' ||
            String(currentProject?.template_code || currentProject?.templateCode || '').toUpperCase().includes('INNOVACION')
        );
        if (sectionObservations.titulo.trim()) {
            sectionList.push({ label: `Tema / Título de la ${isInnovacion ? 'Innovación' : 'Investigación'}`, text: sectionObservations.titulo.trim() });
        }
        if (sectionObservations.descripcion.trim()) {
            sectionList.push({ label: 'Descripción / Justificación', text: sectionObservations.descripcion.trim() });
        }
        if (sectionObservations.presupuesto.trim()) {
            sectionList.push({ label: 'Presupuesto Estimado', text: sectionObservations.presupuesto.trim() });
        }

        const confirmMessage = React.createElement('div', { className: 'space-y-5' },
            React.createElement('p', { className: 'text-xs text-text-dim leading-relaxed' },
                'Se notificará al docente con las siguientes observaciones para que realice las correcciones:'
            ),

            hasGeneral ? React.createElement('div', { className: 'space-y-1' },
                React.createElement('span', { className: 'text-[10px] font-bold text-text-main uppercase tracking-wider block' },
                    'Observación General'
                ),
                React.createElement('p', { className: 'text-xs text-text-dim leading-relaxed italic whitespace-pre-wrap' },
                    adminObservation.trim()
                )
            ) : null,

            sectionList.length > 0 ? React.createElement('div', { className: 'space-y-4 pt-1' },
                React.createElement('span', { className: 'text-[10px] font-bold text-text-dim uppercase tracking-wider block border-b border-border-thin pb-1' },
                    'Por Secciones'
                ),
                React.createElement('div', { className: 'space-y-3' },
                    sectionList.map((item, idx) =>
                        React.createElement('div', { key: idx, className: 'space-y-0.5 text-xs' },
                            React.createElement('span', { className: 'font-semibold text-text-main text-[10.5px] block' },
                                item.label
                            ),
                            React.createElement('p', { className: 'text-text-dim italic leading-relaxed whitespace-pre-wrap' },
                                item.text
                            )
                        )
                    )
                )
            ) : null
        );

        if (!await confirm({
            title: "Devolver Prepropuesta",
            message: confirmMessage,
            confirmText: "Devolver",
            cancelText: "Cancelar",
            variant: "destructive",
            position: "right"
        })) return;

        setIsSubmittingAdminReview(true);
        try {
            await api.post(`/projects/${currentProject.uuid}/transition?newState=Prepropuesta%20Rechazada&observation=${encodeURIComponent(finalObservation)}`);
            addToast(
                "Prepropuesta Devuelta",
                "La prepropuesta ha sido devuelta al docente con sus observaciones.",
                "success",
                undefined,
                async () => {
                    try {
                        await api.post(`/projects/${currentProject.uuid}/transition?newState=Prepropuesta&observation=${encodeURIComponent("Reversión: Cancelación de la devolución de la prepropuesta.")}`);
                        addToast("Acción Revertida", "La devolución ha sido cancelada. La prepropuesta ha retornado a estado pendiente de revisión.", "info");
                        window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
                        await fetchProject();
                    } catch (err: any) {
                        console.error("[Undo Return] Failed:", err);
                        addToast("Error al Revertir", err.response?.data?.error || "No se pudo deshacer la devolución de la prepropuesta.", "error");
                    }
                }
            );
            adminReviewDraft.clear();
            setAdminObservation('');
            setSectionObservations({ carrera: '', titulo: '', descripcion: '', presupuesto: '' });
            window.dispatchEvent(new CustomEvent('diitra-projects-changed'));
            await fetchProject();
        } catch (e: any) {
            console.error("Error al devolver prepropuesta", e);
            addToast("Error", e.response?.data?.message || "Ocurrió un error al intentar devolver la prepropuesta.", "error");
        } finally {
            setIsSubmittingAdminReview(false);
        }
    };

    return {
        adminObservation,
        setAdminObservation,
        feedbackMode,
        setFeedbackMode,
        sectionObservations,
        setSectionObservations,
        activeSectionTab,
        setActiveSectionTab,
        isSubmittingAdminReview,
        editTitulo,
        setEditTitulo,
        editDescripcion,
        setEditDescripcion,
        editPresupuesto,
        setEditPresupuesto,
        docenteCarreras,
        editIdCarrera,
        setEditIdCarrera,
        isSavingPreproposal,
        trazabilidad,
        isLoadingTrazabilidad,
        fetchTrazabilidad,
        handleGuardarYReenviar,
        handleAdminAprobarPrepropuesta,
        handleAdminDevolverPrepropuesta,
        adminReviewDraft,
        authorEditDraft,
    };
}
