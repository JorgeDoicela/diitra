import React, { useContext, useCallback } from 'react';
import { Target } from 'lucide-react';
import { CoWorkField } from '../../../core/cowork/components/CoWorkField';
import type { CoWorkHandle } from '../../../core/cowork/types';
import { SectionBlockGuard } from '../SectionBlockGuard';
import { SectionGuardContext, DocumentDataContext } from '../../../core/documents/context/DocumentDataContext';
import {
    isItemTemplateLocked,
    getFieldTemplateLockReason,
    type TemplateLockMode,
    type TemplateLockableConfig,
} from '../../../core/documents/templateLockPolicy';

interface ImpactCategoryItem {
    key: string;
    title: string;
    placeholder?: string;
    locked?: boolean;
    lockMode?: TemplateLockMode;
}

interface ImpactSectionProps {
    cowork: CoWorkHandle;
    onUpdateImpacto?: (tipo: string, value: string) => void;
    onUpdate?: (field: string, value: unknown) => void;
    readOnly?: boolean;
    isAdmin?: boolean;
    config?: Record<string, unknown>;
}

export const ImpactSection: React.FC<ImpactSectionProps> = ({
    cowork,
    onUpdateImpacto,
    onUpdate,
    readOnly = false,
    isAdmin = false,
    config
}) => {
    const { readOnly: blockReadOnly } = useContext(SectionGuardContext);
    const effectiveReadOnly = readOnly || blockReadOnly;
    const globalFormData = useContext(DocumentDataContext);
    const showAlcance = (config as Record<string, unknown> | undefined)?.showAlcance !== false;
    const alcanceOptions = ['Institucional', 'Parroquial', 'Cantonal', 'Provincial', 'Nacional', 'Internacional'] as const;
    const currentAlcance = String(
        (globalFormData as Record<string, unknown> | null)?.AlcanceProyecto ??
        (globalFormData as Record<string, unknown> | null)?.alcance_proyecto ??
        ''
    );

    const activeImpacts = React.useMemo<ImpactCategoryItem[]>(() => {
        const cfg = config as Record<string, unknown> | undefined;
        const cats = cfg?.impactCategories;
        if (Array.isArray(cats) && cats.length > 0) {
            return (cats as Record<string, unknown>[])
                .filter((c) => c.enabled !== false)
                .map((c) => ({
                    key: String(c.key || String(c.title ?? '').toLowerCase()),
                    title: String(c.title || `Impacto ${String(c.key)}`),
                    placeholder: c.placeholder ? String(c.placeholder) : `Describa el ${String(c.title)}...`,
                    locked: Boolean(c.locked),
                    lockMode: c.lockMode as TemplateLockMode | undefined,
                }));
        }

        const legacyList: ImpactCategoryItem[] = [];
        if (cfg?.showImpactoSocial !== false) legacyList.push({ key: 'social', title: 'Impacto Social' });
        if (cfg?.showImpactoCientifico !== false) legacyList.push({ key: 'cientifico', title: 'Impacto Científico' });
        if (cfg?.showImpactoEconomico !== false) legacyList.push({ key: 'economico', title: 'Impacto Económico' });
        if (cfg?.showImpactoPolitico !== false) legacyList.push({ key: 'politico', title: 'Impacto Político' });
        if (cfg?.showImpactoAmbiental !== false) legacyList.push({ key: 'ambiental', title: 'Impacto Ambiental' });
        if (cfg?.showImpactoOtro !== false) legacyList.push({ key: 'otro', title: 'Otro Impacto' });
        return legacyList;
    }, [config]);

    const impactSerializer = useCallback((_data: unknown): string => {
        const formRecord = globalFormData as Record<string, unknown> | null;
        const alcanceVal = String(formRecord?.AlcanceProyecto ?? formRecord?.alcance_proyecto ?? '');
        const lines: string[] = [];
        if (alcanceVal) {
            lines.push(`• Alcance del Proyecto: ${alcanceVal}`);
        }
        activeImpacts.forEach((item) => {
            const raw = formRecord?.[`Impacto_${item.key}`] ?? '';
            const text = typeof raw === 'string' ? raw.replace(/<[^>]+>/g, '').trim() : '';
            lines.push(`• ${item.title}: ${text || '(Sin descripción)'}`);
        });
        return lines.join('\n');
    }, [activeImpacts, globalFormData]);

    return (
        <SectionBlockGuard
            id="matriz_impacto"
            title="6. Alcance e Impacto del Proyecto"
            fieldKey="Impactos"
            instructions="Seleccionar el alcance territorial/institucional y determinar los impactos directos e indirectos de la investigación en los ámbitos social, científico, económico, político, ambiental u otro."
            requirementText="Marcar el alcance correspondiente y describir brevemente el aporte o efecto esperado únicamente en los impactos que apliquen."
            showInlineLock={true}
            contentSerializer={impactSerializer}
        >
            <div className="space-y-6 animate-fade-in">
                {showAlcance && (
                    <div className="space-y-3">
                        <h4 className="text-xs font-black uppercase tracking-widest px-2 flex items-center gap-2">
                            <Target size={18} /> Alcance del Proyecto
                        </h4>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                            {alcanceOptions.map((option) => {
                                const isSelected = currentAlcance.toLowerCase() === option.toLowerCase();
                                return (
                                    <button
                                        key={option}
                                        type="button"
                                        disabled={effectiveReadOnly}
                                        onClick={() => onUpdate && onUpdate('AlcanceProyecto', option)}
                                        className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                                            isSelected
                                                ? 'bg-text-main text-bg-deep border-text-main shadow-sm'
                                                : 'bg-bg-deep text-text-main border-border-thin hover:border-text-main/50'
                                        }`}
                                    >
                                        {option}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                <h4 className="text-xs font-black uppercase tracking-widest px-2 flex items-center gap-2">
                    <Target size={18} /> Matriz de Impactos del Proyecto
                </h4>
                <div className="grid grid-cols-1 gap-3">
                    {activeImpacts.map((item) => {
                        const isItemLocked =
                            effectiveReadOnly ||
                            isItemTemplateLocked(item, config as TemplateLockableConfig | undefined, isAdmin);
                        return (
                            <div key={item.key} className="p-5 bg-bg-deep border border-border-thin rounded-2xl flex gap-6 items-center shadow-sm">
                                <div className="w-36 text-[10px] font-black uppercase text-text-main">{item.title}</div>
                                <CoWorkField
                                    name={`Impacto_${item.key}`}
                                    cowork={cowork}
                                    placeholder={item.placeholder || `Describa el ${item.title.toLowerCase()} del proyecto...`}
                                    onValueChange={(v) => onUpdateImpacto && onUpdateImpacto(item.key, v)}
                                    readOnly={isItemLocked}
                                    lockTooltip={isItemLocked ? getFieldTemplateLockReason(config as TemplateLockableConfig | undefined, `Impacto_${item.key}`) : undefined}
                                    className="flex-1 bg-bg-deep border border-border-thin rounded-xl px-4 py-2.5 text-xs"
                                />
                            </div>
                        );
                    })}
                </div>
            </div>
        </SectionBlockGuard>
    );
};
