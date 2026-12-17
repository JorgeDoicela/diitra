import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { parseObservation } from '../hooks/usePreproposalState';

export const isSystemReversion = (obs?: string) => {
    if (!obs) return false;
    const lower = obs.toLowerCase().trim();
    return lower.startsWith('reversión') || lower.startsWith('reversion') || lower.startsWith('deshacer');
};

interface TraceabilityItem {
    estadoNuevo?: string;
    EstadoNuevo?: string;
    fechaTransicion?: string;
    FechaTransicion?: string;
    observacion?: string;
    Observacion?: string;
}

interface ProjectTraceabilitySectionProps {
    trazabilidad: TraceabilityItem[];
    isLoadingTrazabilidad: boolean;
    collapseObservationsByDefault?: boolean;
}

const getObservationSummary = (observationText: string): {
    isStructured: boolean;
    summaryLabel: string;
} => {
    if (!observationText || isSystemReversion(observationText)) {
        return { isStructured: false, summaryLabel: '' };
    }

    const parsed = parseObservation(observationText);
    const specificCount = [
        parsed.carrera,
        parsed.titulo,
        parsed.descripcion,
        parsed.presupuesto,
    ].filter(Boolean).length;

    if (specificCount > 0) {
        const camposTexto = specificCount === 1 ? '1 campo observado' : `${specificCount} campos observados`;
        return {
            isStructured: true,
            summaryLabel: parsed.general ? `Dictamen general y ${camposTexto}` : camposTexto,
        };
    }

    return { isStructured: false, summaryLabel: '' };
};

export const renderTrazabilidadObservation = (observationText: string, isErrorState = true) => {
    if (!observationText) return null;

    if (isSystemReversion(observationText)) {
        const cleanText = observationText
            .replace(/^Reversión(\s*\(Undo\))?:\s*/i, '')
            .replace(/^Reversion(\s*\(Undo\))?:\s*/i, '')
            .replace(/^Deshacer(\s*\(Undo\))?:\s*/i, '')
            .trim();

        return (
            <p className="mt-1 text-[11px] text-text-dim leading-snug">
                Acción revertida: {cleanText || observationText}
            </p>
        );
    }

    const parsed = parseObservation(observationText);

    const specificList = [
        { key: 'carrera', label: 'Carrera / Unidad', text: parsed.carrera },
        { key: 'titulo', label: 'Tema / Título', text: parsed.titulo },
        { key: 'descripcion', label: 'Descripción / Justificación', text: parsed.descripcion },
        { key: 'presupuesto', label: 'Presupuesto Estimado', text: parsed.presupuesto },
    ].filter(item => Boolean(item.text));

    // Si solo hay nota simple sin campos específicos
    if (parsed.general && specificList.length === 0) {
        if (!isErrorState) {
            return (
                <p className="mt-0.5 text-[11px] text-text-dim leading-snug whitespace-pre-wrap">
                    {parsed.general}
                </p>
            );
        }

        return (
            <div className="bg-bg-deep/70 p-2.5 rounded-lg border border-border-thin mt-1 space-y-0.5 text-[11px]">
                <span className="text-[9px] font-bold text-error uppercase tracking-wider flex items-center gap-1">
                    <span className="w-1 h-1 rounded-full bg-error shrink-0" />
                    Dictamen General
                </span>
                <p className="text-text-main leading-snug whitespace-pre-wrap pl-2.5">
                    {parsed.general}
                </p>
            </div>
        );
    }

    // Si hay desglose completo (general + campos específicos)
    return (
        <div className="bg-bg-deep/70 p-2.5 rounded-lg border border-border-thin mt-1.5 space-y-2 text-[11px]">
            {parsed.general && (
                <div className="space-y-0.5">
                    <span className="text-[9px] font-bold text-error uppercase tracking-wider flex items-center gap-1">
                        <span className="w-1 h-1 rounded-full bg-error shrink-0" />
                        Dictamen General
                    </span>
                    <p className="text-text-main leading-snug whitespace-pre-wrap pl-2.5">
                        {parsed.general}
                    </p>
                </div>
            )}

            {specificList.length > 0 && (
                <div className={`space-y-1.5 ${parsed.general ? 'pt-1.5 border-t border-border-thin/60' : ''}`}>
                    <span className="text-[8px] font-bold text-text-dim uppercase tracking-wider block">
                        Correcciones por Campo
                    </span>
                    <div className="space-y-1 pl-1">
                        {specificList.map(item => (
                            <div key={item.key} className="space-y-0.5">
                                <span className="text-[9px] font-bold text-error uppercase tracking-wider flex items-center gap-1">
                                    <span className="w-1 h-1 rounded-full bg-error shrink-0" />
                                    {item.label}
                                </span>
                                <p className="text-text-dim text-[10px] leading-snug whitespace-pre-wrap pl-2.5">
                                    {item.text}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export const ProjectTraceabilitySection: React.FC<ProjectTraceabilitySectionProps> = React.memo(({
    trazabilidad,
    isLoadingTrazabilidad,
    collapseObservationsByDefault = true,
}) => {
    const [expandedItems, setExpandedItems] = useState<Record<number, boolean>>({});

    const toggleItem = (index: number) => {
        setExpandedItems(prev => ({
            ...prev,
            [index]: !(prev[index] ?? !collapseObservationsByDefault),
        }));
    };

    return (
        <div className="space-y-4">
            <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Línea de Tiempo del Estado</label>
            {isLoadingTrazabilidad && trazabilidad.length === 0 ? (
                <div className="text-[10px] text-text-dim animate-pulse pl-2 font-mono">Cargando historial...</div>
            ) : trazabilidad.length === 0 ? (
                <div className="text-[10px] text-text-dim italic pl-2">Sin transiciones registradas.</div>
            ) : (
                <div className="space-y-4 pl-2 border-l border-border-thin ml-2">
                    {trazabilidad.map((item, index) => {
                        const statusName = String(item.estadoNuevo ?? item.EstadoNuevo ?? 'Estado Desconocido');
                        const dateStr = item.fechaTransicion ?? item.FechaTransicion;
                        const formattedDate = dateStr ? new Date(dateStr).toLocaleString('es-EC') : '';
                        const observationText = String(item.observacion ?? item.Observacion ?? '');
                        const lowerStatus = statusName.toLowerCase();
                        const isErrorState = lowerStatus.includes('rechazad') || lowerStatus.includes('devuelt');
                        const { isStructured, summaryLabel } = getObservationSummary(observationText);
                        const isExpanded = expandedItems[index] ?? !collapseObservationsByDefault;

                        return (
                            <div key={index} className="relative">
                                <div className={`absolute -left-[13px] top-1.5 w-1.5 h-1.5 rounded-full ${isErrorState ? 'bg-error' : 'bg-success'}`} />
                                <div className="space-y-1">
                                    <p className="text-[10px] font-black text-text-main uppercase tracking-widest">{statusName}</p>
                                    {formattedDate && <p className="text-[8px] text-text-dim font-mono">{formattedDate}</p>}

                                    {observationText && (
                                        isStructured ? (
                                            <div className="pt-0.5">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleItem(index)}
                                                    aria-expanded={isExpanded}
                                                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text-dim hover:text-text-main transition-colors cursor-pointer"
                                                >
                                                    <span>{summaryLabel}</span>
                                                    <span className="text-text-dim/50">·</span>
                                                    <span className="underline underline-offset-2">
                                                        {isExpanded ? 'Ocultar detalle' : 'Ver detalle'}
                                                    </span>
                                                    {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                                </button>
                                                {isExpanded && renderTrazabilidadObservation(observationText, isErrorState)}
                                            </div>
                                        ) : (
                                            renderTrazabilidadObservation(observationText, isErrorState)
                                        )
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
});

ProjectTraceabilitySection.displayName = 'ProjectTraceabilitySection';
