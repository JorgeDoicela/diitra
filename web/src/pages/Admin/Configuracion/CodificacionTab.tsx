import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Save, Loader2, Check } from 'lucide-react';
import api from '../../../api/axios_config';
import { useNotifications } from '../../../api/NotificationsContext';

interface DocumentCodePrefixItem {
    templateCode: string;
    templateName: string;
    codePrefix: string;
}

interface PeriodCodeOverrideItem {
    idPeriodo: string;
    detalle: string;
    autoCode: string;
    customCode: string;
    effectiveCode: string;
    activo: boolean;
}

const DEFAULT_SEPARATOR = '-';
const DEFAULT_DIGITS = 2;

function parsePatternSettings(pattern: string): { separator: string; digits: number } {
    const seqMatch = pattern.match(/\{SEQ(?::(\d+))?\}/i);
    const digits = seqMatch?.[1] ? Math.min(4, Math.max(2, Number.parseInt(seqMatch[1], 10))) : DEFAULT_DIGITS;

    if (pattern.includes('/')) return { separator: '/', digits };
    if (pattern.includes('.') && !pattern.includes('-')) return { separator: '.', digits };
    return { separator: DEFAULT_SEPARATOR, digits };
}

function buildPatternString(separator: string, digits: number): string {
    return `{EJE}${separator}{DOC}${separator}{PERIODO}${separator}{SEQ:${digits}}`;
}

function formatPreview(
    eje: string,
    doc: string,
    period: string,
    separator: string,
    digits: number,
    seq: number = 1
): string {
    const cleanEje = (eje || 'INV').trim().toUpperCase();
    const cleanDoc = (doc || 'PROY').trim().toUpperCase();
    const cleanPeriod = (period || '26.27').trim().toUpperCase();
    const cleanSeq = String(seq).padStart(digits, '0');
    return [cleanEje, cleanDoc, cleanPeriod, cleanSeq].join(separator);
}

export const CodificacionTab: React.FC = () => {
    const { addToast } = useNotifications();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [savedFeedback, setSavedFeedback] = useState(false);

    const [separator, setSeparator] = useState(DEFAULT_SEPARATOR);
    const [digits, setDigits] = useState(DEFAULT_DIGITS);
    const [researchPrefix, setResearchPrefix] = useState('INV');
    const [innovationPrefix, setInnovationPrefix] = useState('INN');
    const [documents, setDocuments] = useState<DocumentCodePrefixItem[]>([]);
    const [periods, setPeriods] = useState<PeriodCodeOverrideItem[]>([]);

    const applyConfigPayload = useCallback((data: Record<string, unknown>) => {
        const rawPattern = String(data.pattern ?? '{EJE}-{DOC}-{PERIODO}-{SEQ:2}');
        const parsed = parsePatternSettings(rawPattern);
        setSeparator(parsed.separator);
        setDigits(parsed.digits);
        setResearchPrefix(String(data.research_prefix ?? data.researchPrefix ?? 'INV'));
        setInnovationPrefix(String(data.innovation_prefix ?? data.innovationPrefix ?? 'INN'));

        const rawDocs = Array.isArray(data.documents) ? data.documents : [];
        setDocuments(
            rawDocs.map((d: Record<string, unknown>) => ({
                templateCode: String(d.template_code ?? d.templateCode ?? ''),
                templateName: String(d.template_name ?? d.templateName ?? ''),
                codePrefix: String(d.code_prefix ?? d.codePrefix ?? ''),
            }))
        );

        const rawPeriods = Array.isArray(data.periods) ? data.periods : [];
        setPeriods(
            rawPeriods.map((p: Record<string, unknown>) => ({
                idPeriodo: String(p.id_periodo ?? p.idPeriodo ?? ''),
                detalle: String(p.detalle ?? ''),
                autoCode: String(p.auto_code ?? p.autoCode ?? ''),
                customCode: String(p.custom_code ?? p.customCode ?? ''),
                effectiveCode: String(p.effective_code ?? p.effectiveCode ?? ''),
                activo: Boolean(p.activo),
            }))
        );
    }, []);

    useEffect(() => {
        let cancelled = false;
        api.get('/catalogs/codificacion')
            .then(res => {
                if (!cancelled) {
                    applyConfigPayload((res.data || {}) as Record<string, unknown>);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    addToast('Error de carga', 'No se pudo cargar la configuración de códigos.', 'error');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [applyConfigPayload, addToast]);

    const activePeriodSample = useMemo(() => {
        const active = periods.find(p => p.activo) || periods[0];
        if (!active) return '26.27';
        return active.customCode.trim() || active.autoCode || '26.27';
    }, [periods]);

    const protocolDocPrefix = useMemo(() => {
        const proto = documents.find(d => d.templateCode === 'PROTOCOLO_INVESTIGACION');
        return proto?.codePrefix?.trim() || 'PROY';
    }, [documents]);

    const visiblePeriods = useMemo(() => periods.slice(0, 3), [periods]);

    const previewResearch = useMemo(
        () => formatPreview(researchPrefix, protocolDocPrefix, activePeriodSample, separator, digits, 1),
        [researchPrefix, protocolDocPrefix, activePeriodSample, separator, digits]
    );

    const previewInnovation = useMemo(
        () => formatPreview(innovationPrefix, protocolDocPrefix, activePeriodSample, separator, digits, 1),
        [innovationPrefix, protocolDocPrefix, activePeriodSample, separator, digits]
    );

    const handleDocumentPrefixChange = (templateCode: string, value: string) => {
        const cleaned = value.toUpperCase().replace(/[^A-Z0-9.-]/g, '');
        setDocuments(prev =>
            prev.map(d => (d.templateCode === templateCode ? { ...d, codePrefix: cleaned } : d))
        );
    };

    const handlePeriodCustomChange = (idPeriodo: string, value: string) => {
        const cleaned = value.toUpperCase().replace(/[^A-Z0-9.-]/g, '');
        setPeriods(prev =>
            prev.map(p =>
                p.idPeriodo === idPeriodo
                    ? { ...p, customCode: cleaned, effectiveCode: cleaned || p.autoCode }
                    : p
            )
        );
    };

    const handleSave = async () => {
        setSaving(true);
        setSavedFeedback(false);
        try {
            const res = await api.put('/catalogs/codificacion', {
                pattern: buildPatternString(separator, digits),
                researchPrefix: researchPrefix.trim().toUpperCase() || 'INV',
                innovationPrefix: innovationPrefix.trim().toUpperCase() || 'INN',
                documents: documents.map(d => ({
                    templateCode: d.templateCode,
                    codePrefix: d.codePrefix.trim().toUpperCase(),
                })),
                periods: periods.map(p => ({
                    idPeriodo: p.idPeriodo,
                    customCode: p.customCode.trim().toUpperCase() || null,
                })),
            });
            setSavedFeedback(true);
            addToast('Cambios guardados', 'El formato de códigos se actualizó correctamente.', 'success');
            if (res.data) {
                applyConfigPayload(res.data as Record<string, unknown>);
            }
            setTimeout(() => setSavedFeedback(false), 2500);
        } catch {
            addToast('Error al guardar', 'No se pudieron guardar los cambios.', 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20 gap-2 text-xs text-text-dim">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Cargando configuración...</span>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-8 font-sans">
            {/* Encabezado limpio */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-border-thin">
                <div>
                    <h3 className="text-sm font-bold text-text-main">
                        Formato de Código de Proyectos
                    </h3>
                    <p className="text-xs text-text-dim mt-0.5">
                        El código se asigna automáticamente cuando un proyecto es aprobado.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="btn-vercel-primary text-xs flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                >
                    {saving ? (
                        <Loader2 size={13} className="animate-spin" />
                    ) : savedFeedback ? (
                        <Check size={13} />
                    ) : (
                        <Save size={13} />
                    )}
                    <span>{saving ? 'Guardando...' : savedFeedback ? 'Guardado' : 'Guardar cambios'}</span>
                </button>
            </div>

            {/* 1. Configuración básica + Vista previa clara */}
            <div className="space-y-5 pb-6 border-b border-border-thin">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="space-y-1.5">
                        <label htmlFor="codificacion-sigla-inv" className="text-[11px] font-semibold text-text-dim block">
                            Sigla Investigación
                        </label>
                        <input
                            id="codificacion-sigla-inv"
                            type="text"
                            value={researchPrefix}
                            onChange={e => setResearchPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9.-]/g, ''))}
                            maxLength={12}
                            placeholder="INV"
                            className="input-vercel w-full font-mono text-sm font-bold uppercase"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="codificacion-sigla-inn" className="text-[11px] font-semibold text-text-dim block">
                            Sigla Innovación
                        </label>
                        <input
                            id="codificacion-sigla-inn"
                            type="text"
                            value={innovationPrefix}
                            onChange={e => setInnovationPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9.-]/g, ''))}
                            maxLength={12}
                            placeholder="INN"
                            className="input-vercel w-full font-mono text-sm font-bold uppercase"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="codificacion-separador" className="text-[11px] font-semibold text-text-dim block">
                            Separador
                        </label>
                        <select
                            id="codificacion-separador"
                            value={separator}
                            onChange={e => setSeparator(e.target.value)}
                            className="input-vercel w-full text-xs font-medium cursor-pointer"
                        >
                            <option value="-">Guion ( - )</option>
                            <option value="/">Barra ( / )</option>
                            <option value=".">Punto ( . )</option>
                        </select>
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="codificacion-digitos" className="text-[11px] font-semibold text-text-dim block">
                            Dígitos del número final
                        </label>
                        <select
                            id="codificacion-digitos"
                            value={digits}
                            onChange={e => setDigits(Number(e.target.value))}
                            className="input-vercel w-full text-xs font-medium cursor-pointer"
                        >
                            <option value={2}>2 dígitos (01, 02...)</option>
                            <option value={3}>3 dígitos (001, 002...)</option>
                            <option value={4}>4 dígitos (0001, 0002...)</option>
                        </select>
                    </div>
                </div>

                {/* Vista previa limpia */}
                <div className="flex flex-wrap items-center gap-x-10 gap-y-3 pt-1">
                    <div>
                        <span className="text-[10.5px] font-semibold text-text-dim uppercase tracking-wider block">
                            Así se verá en Investigación
                        </span>
                        <span className="text-base font-mono font-bold text-text-main">
                            {previewResearch}
                        </span>
                    </div>
                    <div>
                        <span className="text-[10.5px] font-semibold text-text-dim uppercase tracking-wider block">
                            Así se verá en Innovación
                        </span>
                        <span className="text-base font-mono font-bold text-text-main">
                            {previewInnovation}
                        </span>
                    </div>
                </div>
            </div>

            {/* 2. Siglas por Documento (simplificada: sin códigos internos) */}
            <div className="space-y-3 pb-6 border-b border-border-thin">
                <div>
                    <h4 className="text-xs font-bold text-text-main uppercase tracking-wider">
                        Sigla por Documento
                    </h4>
                    <p className="text-[11px] text-text-dim mt-0.5">
                        Cambia la abreviatura que identifica a cada formato oficial.
                    </p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-border-thin text-[10px] font-bold text-text-dim uppercase tracking-widest">
                                <th className="py-2 pr-4">Documento</th>
                                <th className="py-2 px-4 w-36">Sigla</th>
                                <th className="py-2 pl-4 w-56">Ejemplo</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-thin/60 text-xs">
                            {documents.map(doc => (
                                <tr key={doc.templateCode}>
                                    <td className="py-2.5 pr-4 font-medium text-text-main">{doc.templateName}</td>
                                    <td className="py-2.5 px-4">
                                        <input
                                            type="text"
                                            value={doc.codePrefix}
                                            onChange={e => handleDocumentPrefixChange(doc.templateCode, e.target.value)}
                                            maxLength={20}
                                            placeholder="PROY"
                                            className="input-vercel !py-1.5 !px-2.5 w-28 font-mono text-xs font-bold uppercase"
                                        />
                                    </td>
                                    <td className="py-2.5 pl-4 font-mono text-xs text-text-dim">
                                        {formatPreview(researchPrefix, doc.codePrefix, activePeriodSample, separator, digits, 1)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* 3. Código por Período (últimos 3, igual que la pestaña Períodos Académicos) */}
            <div className="space-y-3">
                <div>
                    <h4 className="text-xs font-bold text-text-main uppercase tracking-wider">
                        Código por Período Académico
                    </h4>
                    <p className="text-[11px] text-text-dim mt-0.5">
                        Opcional. Si lo dejas igual, se calcula solo (ej. 26.27).
                    </p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-border-thin text-[10px] font-bold text-text-dim uppercase tracking-widest">
                                <th className="py-2 pr-4">Período</th>
                                <th className="py-2 px-4 w-36">Código</th>
                                <th className="py-2 pl-4 w-56">Ejemplo</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-thin/60 text-xs">
                            {visiblePeriods.map(p => (
                                <tr key={p.idPeriodo}>
                                    <td className="py-2.5 pr-4 font-medium text-text-main">
                                        {p.detalle}
                                        {p.activo && (
                                            <span className="ml-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                                                Activo
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-2.5 px-4">
                                        <input
                                            type="text"
                                            value={p.customCode}
                                            onChange={e => handlePeriodCustomChange(p.idPeriodo, e.target.value)}
                                            maxLength={20}
                                            placeholder={p.autoCode}
                                            className="input-vercel !py-1.5 !px-2.5 w-28 font-mono text-xs font-bold uppercase"
                                        />
                                    </td>
                                    <td className="py-2.5 pl-4 font-mono text-xs text-text-dim">
                                        {formatPreview(researchPrefix, protocolDocPrefix, p.customCode || p.autoCode, separator, digits, 1)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
