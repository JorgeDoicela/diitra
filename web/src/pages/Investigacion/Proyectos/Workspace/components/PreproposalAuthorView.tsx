import React, { useState, useRef, useMemo } from 'react';
import { GeistSelect } from '../../../../../components/Common/GeistSelect';
import { useConfirm } from '../../../../../api/ConfirmContext';

import WorkspaceHeader from './WorkspaceHeader';
import { PageContainer } from '../../../../../components/Common/PageContainer';
import { ProjectTraceabilitySection } from './ProjectTraceabilitySection';
import { ObservationConnectors } from './ObservationConnectors';
import { parseObservation, formatCurrency } from '../hooks/usePreproposalState';
import { DraftBanner, type UseFormDraftResult } from '../../../../../core/drafts';

interface PreproposalAuthorViewProps {
    currentProject: any;
    isSidebarCollapsed: boolean;
    urlPrefix: string;
    templateCode?: string;
    editTitulo: string;
    setEditTitulo: (val: string) => void;
    editDescripcion: string;
    setEditDescripcion: (val: string) => void;
    editPresupuesto: string;
    setEditPresupuesto: (val: string) => void;
    docenteCarreras?: any[];
    editIdCarrera?: number;
    setEditIdCarrera?: (val: number) => void;
    isSavingPreproposal: boolean;
    handleGuardarYReenviar: (titulo: string, descripcion: string, presupuesto: string, idCarrera?: number) => Promise<void>;
    trazabilidad: any[];
    isLoadingTrazabilidad: boolean;
    authorEditDraft?: UseFormDraftResult;
}

export const PreproposalAuthorView: React.FC<PreproposalAuthorViewProps> = ({
    currentProject,
    isSidebarCollapsed,
    urlPrefix,
    templateCode,
    editTitulo,
    setEditTitulo,
    editDescripcion,
    setEditDescripcion,
    editPresupuesto,
    setEditPresupuesto,
    docenteCarreras = [],
    editIdCarrera,
    setEditIdCarrera,
    isSavingPreproposal,
    handleGuardarYReenviar,
    trazabilidad,
    isLoadingTrazabilidad,
    authorEditDraft,
}) => {
    const mainContainerRef = useRef<HTMLDivElement>(null);
    const confirm = useConfirm();
    const [hoveredField, setHoveredField] = useState<string | null>(null);
    const [focusedField, setFocusedField] = useState<string | null>(null);

    const activeField = focusedField || hoveredField;

    const isInnovacion = Boolean(
        String(currentProject.modalidad || currentProject.modalidad_proyecto || '').toUpperCase() === 'INNOVACION' ||
        String(currentProject.template_code || currentProject.templateCode || templateCode || '').toUpperCase().includes('INNOVACION')
    );
    const tipoLabel = isInnovacion ? 'Innovación' : 'Investigación';
    const direccionLabel = `Dirección de ${tipoLabel}`;
    const tituloFieldLabel = `Tema / Título de la ${tipoLabel}`;
    const resolvedTemplateCode = templateCode || (isInnovacion ? 'PROTOCOLO_INNOVACION' : 'PROTOCOLO_INVESTIGACION');

    const isRejected = currentProject.status === 'Prepropuesta Rechazada';

    const isSystemReversion = (obs?: string) => {
        if (!obs) return false;
        const lower = obs.toLowerCase().trim();
        return lower.startsWith('reversión') || lower.startsWith('reversion') || lower.startsWith('deshacer');
    };

    // La última observación técnica de revisión emitida por la Coordinación (omitiendo logs de reversión)
    const ultimaObservacion = useMemo(() => {
        if (!isRejected || isLoadingTrazabilidad) return '';
        const revisionTecnicaPrevia = trazabilidad.find(t =>
            (t.estadoNuevo === 'Prepropuesta Rechazada' || t.EstadoNuevo === 'Prepropuesta Rechazada') &&
            !isSystemReversion(t.observacion ?? t.Observacion)
        );
        return revisionTecnicaPrevia
            ? String(revisionTecnicaPrevia.observacion ?? revisionTecnicaPrevia.Observacion ?? '')
            : '';
    }, [isRejected, isLoadingTrazabilidad, trazabilidad]);

    const parsedObs = useMemo(
        () => (isRejected && ultimaObservacion ? parseObservation(ultimaObservacion) : {}),
        [isRejected, ultimaObservacion]
    );

    const carreraOptions = useMemo(
        () =>
            docenteCarreras.map((c: Record<string, unknown>) => ({
                value: Number(c.idCarrera ?? c.id_carrera ?? 0),
                label: String(c.carrera1 ?? c.nombre_carrera ?? c.carrera ?? 'Sin Nombre').toUpperCase(),
            })),
        [docenteCarreras]
    );

    const focusFieldFromComment = (fieldKey: string) => {
        const container = mainContainerRef.current;
        if (!container) return;
        const anchor = container.querySelector<HTMLElement>(`[data-field-anchor="${fieldKey}"]`);
        const fieldWrapper = anchor?.parentElement;
        const focusable = fieldWrapper?.querySelector<HTMLElement>('textarea, input, button, [tabindex="0"]');
        if (focusable) {
            focusable.scrollIntoView({ behavior: 'smooth', block: 'center' });
            focusable.focus();
        }
    };

    const handleConfirmReenviar = async () => {
        const selectedCarrera = docenteCarreras.find(
            (c: Record<string, unknown>) => Number(c.idCarrera ?? c.id_carrera ?? 0) === Number(editIdCarrera)
        ) as Record<string, unknown> | undefined;
        const carreraResumen = selectedCarrera
            ? String(selectedCarrera.carrera1 ?? selectedCarrera.nombre_carrera ?? selectedCarrera.carrera ?? currentProject.carrera ?? 'No definida')
            : (currentProject.carrera || 'No definida');

        const confirmed = await confirm({
            title: 'Confirmar Reenvío de Prepropuesta',
            position: 'right',
            variant: 'primary',
            confirmText: 'Sí, Enviar a Revisión',
            cancelText: 'Seguir Editando',
            message: (
                <div className="space-y-5">
                    <p className="text-xs text-text-dim leading-relaxed">
                        Estás a punto de enviar las correcciones de tu prepropuesta a la {direccionLabel}. Una vez enviada, pasará a estado <span className="font-semibold text-text-main">En Revisión</span> y no podrás modificarla hasta recibir un nuevo dictamen.
                    </p>

                    <div className="rounded-xl border border-border-thin divide-y divide-border-thin">
                        <div className="p-3.5 space-y-1">
                            <span className="block text-[10px] font-bold text-text-dim uppercase tracking-widest">
                                Carrera / Unidad Postulante
                            </span>
                            <p className="text-xs font-semibold text-text-main uppercase">
                                {carreraResumen}
                            </p>
                        </div>
                        <div className="p-3.5 space-y-1">
                            <span className="block text-[10px] font-bold text-text-dim uppercase tracking-widest">
                                {tituloFieldLabel}
                            </span>
                            <p className="text-xs font-semibold text-text-main uppercase whitespace-pre-wrap break-words">
                                {editTitulo.trim()}
                            </p>
                        </div>
                        <div className="p-3.5 space-y-1">
                            <span className="block text-[10px] font-bold text-text-dim uppercase tracking-widest">
                                Descripción / Justificación Detallada
                            </span>
                            <p className="text-xs text-text-main leading-relaxed whitespace-pre-wrap break-words">
                                {editDescripcion.trim()}
                            </p>
                        </div>
                        <div className="p-3.5 space-y-1">
                            <span className="block text-[10px] font-bold text-text-dim uppercase tracking-widest">
                                Presupuesto Estimado (USD)
                            </span>
                            <p className="text-xs font-bold font-mono text-text-main">
                                {formatCurrency(editPresupuesto)} USD
                            </p>
                        </div>
                    </div>
                </div>
            ),
        });

        if (!confirmed) return;
        await handleGuardarYReenviar(editTitulo, editDescripcion, editPresupuesto, editIdCarrera);
    };



    return (
        <PageContainer
            spacing="md"
            className="w-full pb-20"
        >
            <WorkspaceHeader
                currentProject={currentProject}
                isSidebarCollapsed={isSidebarCollapsed}
                isPublishingDSpace={false}
                urlPrefix={urlPrefix}
                templateCode={resolvedTemplateCode}
                onExportCaces={() => { }}
                onPublishDSpace={() => { }}
            />

            <div ref={mainContainerRef} className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 relative">
                <ObservationConnectors
                    containerRef={mainContainerRef}
                    observations={parsedObs}
                    hoveredField={activeField}
                />
                {/* Panel Izquierdo: Formulario */}
                <div className="lg:col-span-7 xl:col-span-7 space-y-6">
                    <div className="bento-card static p-8 space-y-6 rounded-2xl border border-border-thin shadow-sm">
                        <div className="flex justify-between items-center">
                            <div>
                                <h3 className="text-sm font-black text-text-main uppercase tracking-widest">Datos de la Prepropuesta</h3>
                                <p className="text-[10px] text-text-dim font-bold uppercase tracking-widest mt-1">Docente Proponente: {currentProject.directorProyecto || 'No asignado'}</p>
                                <p className="text-[10px] text-text-dim font-bold uppercase tracking-widest mt-1">Convocatoria: {currentProject.convocatoria || 'No especificada'}</p>
                            </div>
                            {!currentProject.puedeEditar && (
                                <span className="text-[9px] font-bold bg-surface border border-border-thin text-text-dim px-2.5 py-1 rounded-full uppercase tracking-wider">
                                    Modo Lectura
                                </span>
                            )}
                        </div>


                        {authorEditDraft && (
                            <DraftBanner
                                draft={authorEditDraft}
                                variant="inline"
                                contextText="de tus correcciones"
                            />
                        )}

                        {/* Observación General (solo visible inline en pantallas < lg; en escritorio se muestra en el panel derecho) */}
                        {parsedObs.general && (
                            <div
                                className="lg:hidden space-y-1"
                                data-field-anchor="general"
                                onMouseEnter={() => setHoveredField('general')}
                                onMouseLeave={() => setHoveredField(null)}
                            >
                                <div className="flex justify-between items-center cursor-default">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-error flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-error shrink-0" />
                                        Observación General
                                    </span>
                                    <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${activeField === 'general'
                                        ? 'bg-error/10 border border-error/25 text-error'
                                        : 'text-error border border-transparent'
                                        }`}>
                                        Observado
                                    </span>
                                </div>
                                <p className="text-xs text-text-main leading-relaxed pl-3 whitespace-pre-wrap">
                                    {parsedObs.general}
                                </p>
                            </div>
                        )}

                        <div className="space-y-6">
                            <div
                                className="space-y-2"
                                onMouseEnter={() => setHoveredField('carrera')}
                                onMouseLeave={() => setHoveredField(null)}
                            >
                                <div
                                    className="flex justify-between items-center cursor-default"
                                    data-field-anchor="carrera"
                                >
                                    <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Carrera / Unidad Postulante</label>
                                    {parsedObs.carrera && (
                                        <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${activeField === 'carrera'
                                            ? 'bg-error/10 border border-error/25 text-error'
                                            : 'text-error border border-transparent'
                                            }`}>
                                            Observado
                                        </span>
                                    )}
                                </div>
                                {currentProject.status === 'Prepropuesta Rechazada' && currentProject.puedeEditar && docenteCarreras && docenteCarreras.length > 1 ? (
                                    <GeistSelect<number>
                                        value={editIdCarrera || 0}
                                        onChange={(val) => setEditIdCarrera?.(Number(val))}
                                        onFocus={() => setFocusedField('carrera')}
                                        onBlur={() => setFocusedField(null)}
                                        placeholder="Seleccione una carrera..."
                                        className={`!text-xs !font-bold uppercase ${parsedObs.carrera ? '!border-error/40 !ring-1 !ring-error/20 shadow-sm' : ''}`}
                                        options={carreraOptions}
                                    />
                                ) : (
                                    <div className={`input-vercel opacity-70 bg-bg-deep select-none ${parsedObs.carrera ? 'border-error/40 ring-1 ring-error/20' : ''}`}>{currentProject.carrera || 'No definida'}</div>
                                )}
                                {parsedObs.carrera && (
                                    <div className="lg:hidden mt-1.5 text-xs text-error font-medium ml-1">
                                        <span className="font-bold">Observación:</span> {parsedObs.carrera}
                                    </div>
                                )}
                            </div>

                            <div
                                className="space-y-2"
                                onMouseEnter={() => setHoveredField('titulo')}
                                onMouseLeave={() => setHoveredField(null)}
                            >
                                <div
                                    className="flex justify-between items-center cursor-default"
                                    data-field-anchor="titulo"
                                >
                                    <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">{tituloFieldLabel}</label>
                                    {parsedObs.titulo && (
                                        <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${activeField === 'titulo'
                                            ? 'bg-error/10 border border-error/25 text-error'
                                            : 'text-error border border-transparent'
                                            }`}>
                                            Observado
                                        </span>
                                    )}
                                </div>
                                {currentProject.status === 'Prepropuesta Rechazada' && currentProject.puedeEditar ? (
                                    <textarea
                                        value={editTitulo}
                                        onChange={(e) => setEditTitulo(e.target.value.toUpperCase())}
                                        onFocus={() => setFocusedField('titulo')}
                                        onBlur={() => setFocusedField(null)}
                                        className={`input-vercel !h-20 !font-bold !text-xs uppercase resize-none ${parsedObs.titulo ? 'border-error/40 ring-1 ring-error/20 shadow-sm' : ''}`}
                                    />
                                ) : (
                                    <div className={`input-vercel opacity-80 bg-bg-deep whitespace-pre-wrap break-words leading-relaxed select-none min-h-[50px] !h-auto font-bold uppercase ${parsedObs.titulo ? 'border-error/40 ring-1 ring-error/20' : ''}`}>{currentProject.title}</div>
                                )}
                                {parsedObs.titulo && (
                                    <div className="lg:hidden mt-1.5 text-xs text-error font-medium ml-1">
                                        <span className="font-bold">Observación:</span> {parsedObs.titulo}
                                    </div>
                                )}
                            </div>

                            <div
                                className="space-y-2"
                                onMouseEnter={() => setHoveredField('descripcion')}
                                onMouseLeave={() => setHoveredField(null)}
                            >
                                <div
                                    className="flex justify-between items-center cursor-default"
                                    data-field-anchor="descripcion"
                                >
                                    <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Descripción / Justificación detallada</label>
                                    {parsedObs.descripcion && (
                                        <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${activeField === 'descripcion'
                                            ? 'bg-error/10 border border-error/25 text-error'
                                            : 'text-error border border-transparent'
                                            }`}>
                                            Observado
                                        </span>
                                    )}
                                </div>
                                {currentProject.status === 'Prepropuesta Rechazada' && currentProject.puedeEditar ? (
                                    <div className="space-y-1.5">
                                        <textarea
                                            value={editDescripcion}
                                            onChange={(e) => setEditDescripcion(e.target.value)}
                                            onFocus={() => setFocusedField('descripcion')}
                                            onBlur={() => setFocusedField(null)}
                                            className={`input-vercel !h-40 !text-xs resize-none ${parsedObs.descripcion ? 'border-error/40 ring-1 ring-error/20 shadow-sm' : ''}`}
                                        />
                                    </div>
                                ) : (
                                    <div className={`input-vercel opacity-80 bg-bg-deep whitespace-pre-wrap break-words leading-relaxed select-none min-h-[100px] !h-auto text-xs ${parsedObs.descripcion ? 'border-error/40 ring-1 ring-error/20' : ''}`}>{currentProject.descripcion || 'Sin descripción ingresada.'}</div>
                                )}
                                {parsedObs.descripcion && (
                                    <div className="lg:hidden mt-1.5 text-xs text-error font-medium ml-1">
                                        <span className="font-bold">Observación:</span> {parsedObs.descripcion}
                                    </div>
                                )}
                            </div>

                            <div
                                className="space-y-2"
                                onMouseEnter={() => setHoveredField('presupuesto')}
                                onMouseLeave={() => setHoveredField(null)}
                            >
                                <div
                                    className="flex justify-between items-center cursor-default"
                                    data-field-anchor="presupuesto"
                                >
                                    <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Presupuesto Estimado (USD)</label>
                                    {parsedObs.presupuesto && (
                                        <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${activeField === 'presupuesto'
                                            ? 'bg-error/10 border border-error/25 text-error'
                                            : 'text-error border border-transparent'
                                            }`}>
                                            Observado
                                        </span>
                                    )}
                                </div>
                                {currentProject.status === 'Prepropuesta' || !currentProject.puedeEditar ? (
                                    <div className={`input-vercel bg-bg-deep font-mono font-bold select-none ${parsedObs.presupuesto ? 'border-error/40 ring-1 ring-error/20' : ''}`}>
                                        ${Number(currentProject.presupuesto || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                                    </div>
                                ) : (
                                    <div className="space-y-2 w-full">
                                        <div className="relative flex items-center">
                                            <span className="absolute left-3 text-xs font-bold text-text-dim/60 select-none">$</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0.01"
                                                value={editPresupuesto}
                                                onChange={(e) => setEditPresupuesto(e.target.value)}
                                                onFocus={(e) => {
                                                    setFocusedField('presupuesto');
                                                    e.target.select();
                                                }}
                                                onBlur={() => setFocusedField(null)}
                                                placeholder="15000.00"
                                                className={`input-vercel !pl-7 !font-bold !text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${parsedObs.presupuesto ? 'border-error/40 ring-1 ring-error/20 shadow-sm' : ''}`}
                                                required
                                            />
                                        </div>
                                        {editPresupuesto && !isNaN(parseFloat(editPresupuesto)) && parseFloat(editPresupuesto) > 0 && (
                                            <div className="text-[11px] font-medium text-text-dim/90 ml-1 mt-1.5 p-2 bg-bg-deep/80 border border-border-thin rounded animate-fade-in w-fit">
                                                <span>Valor: {formatCurrency(editPresupuesto)} USD</span>
                                            </div>
                                        )}
                                    </div>
                                )}
                                {parsedObs.presupuesto && (
                                    <div className="lg:hidden mt-1.5 text-xs text-error font-medium ml-1">
                                        <span className="font-bold">Observación:</span> {parsedObs.presupuesto}
                                    </div>
                                )}
                            </div>
                        </div>

                        {currentProject.status === 'Prepropuesta Rechazada' && currentProject.puedeEditar && (
                            <div className="pt-4 border-t border-border flex justify-end">
                                <button
                                    type="button"
                                    onClick={handleConfirmReenviar}
                                    disabled={isSavingPreproposal || !editDescripcion.trim() || !editTitulo.trim() || !editPresupuesto.trim()}
                                    className="btn-vercel-primary py-2.5 px-6 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isSavingPreproposal ? "Enviando a Revisión..." : "Enviar Correcciones a Revisión"}
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Panel Derecho: Estado, Observaciones y Trazabilidad */}
                <div className="lg:col-span-5 xl:col-span-5 space-y-6">
                    {currentProject.status === 'Prepropuesta' && (
                        <div className="bento-card static p-8 rounded-2xl border border-brand/20 bg-brand/[0.01] shadow-md space-y-4">
                            <div className="border-b border-border pb-4 flex items-center gap-2">
                                <h3 className="text-sm font-black text-text-main uppercase tracking-widest">En Revisión</h3>
                            </div>
                            <p className="text-xs text-text-dim leading-relaxed">
                                Su propuesta de idea de {tipoLabel.toLowerCase()} está bajo análisis de la {direccionLabel}. Se le notificará en cuanto sea aprobada para proceder con el protocolo completo.
                            </p>
                        </div>
                    )}

                    {isRejected && (
                        <div className="bento-card static p-8 rounded-2xl border border-error/20 bg-error/[0.01] shadow-md space-y-6">
                            <div className="border-b border-border pb-4">
                                <h3 className="text-sm font-black text-error uppercase tracking-widest flex items-center gap-2">
                                    Prepropuesta Devuelta
                                </h3>
                                <p className="text-[9px] text-text-dim font-bold uppercase tracking-widest mt-1">Esperando Correcciones</p>
                            </div>

                            {/* ── Desglose de Observaciones ── */}
                            <div className="space-y-5">
                                {/* 1. Observación General */}
                                {parsedObs.general && (
                                    <div
                                        data-comment-anchor="general"
                                        onMouseEnter={() => setHoveredField('general')}
                                        onMouseLeave={() => setHoveredField(null)}
                                        className={`space-y-1 rounded-md p-1.5 -ml-1.5 cursor-default ${activeField === 'general' ? 'bg-error/[0.05] ring-1 ring-error/20' : ''}`}
                                    >
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-error flex items-center gap-1.5">
                                            <span className={`w-1.5 h-1.5 rounded-full bg-error shrink-0 ${activeField === 'general' ? 'scale-125' : ''}`} />
                                            Observación General
                                        </span>
                                        <p className="text-xs text-text-main leading-relaxed pl-3 whitespace-pre-wrap">
                                            {parsedObs.general}
                                        </p>
                                    </div>
                                )}

                                {/* 2. Observaciones por Campo */}
                                {(() => {
                                    const specificList = [
                                        { key: 'carrera', label: 'Carrera / Unidad', text: parsedObs.carrera },
                                        { key: 'titulo', label: 'Tema / Título', text: parsedObs.titulo },
                                        { key: 'descripcion', label: 'Descripción / Justificación', text: parsedObs.descripcion },
                                        { key: 'presupuesto', label: 'Presupuesto Estimado', text: parsedObs.presupuesto },
                                    ].filter(item => Boolean(item.text));

                                    if (specificList.length === 0) return null;

                                    return (
                                        <div className="space-y-3 pt-1">
                                            <h4 className="text-[10px] font-bold text-text-dim uppercase tracking-wider">
                                                Correcciones Solicitadas por Campo
                                            </h4>

                                            <div className="space-y-3.5 pl-1">
                                                {specificList.map((obs) => (
                                                    <button
                                                        key={obs.key}
                                                        type="button"
                                                        data-comment-anchor={obs.key}
                                                        onClick={() => focusFieldFromComment(obs.key)}
                                                        onMouseEnter={() => setHoveredField(obs.key)}
                                                        onMouseLeave={() => setHoveredField(null)}
                                                        className={`w-full text-left space-y-1 rounded-md p-1.5 -ml-1.5 cursor-pointer ${activeField === obs.key ? 'bg-error/[0.05] ring-1 ring-error/20' : 'hover:bg-surface-hover/60'}`}
                                                    >
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-main flex items-center gap-1.5">
                                                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeField === obs.key ? 'bg-error scale-125' : 'bg-error'}`} />
                                                            {obs.label}
                                                        </span>
                                                        <span className="block text-xs text-text-dim leading-relaxed pl-3 whitespace-pre-wrap">
                                                            {obs.text}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    )}

                    <ProjectTraceabilitySection
                        trazabilidad={trazabilidad}
                        isLoadingTrazabilidad={isLoadingTrazabilidad}
                    />
                </div>
            </div>
        </PageContainer>
    );
};
