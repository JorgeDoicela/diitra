import React from 'react';
import type { Career } from '../types';

interface LinkedCareersSectionProps {
    carreras_ids: number[];
    carreras: Career[];
    formatCareerName: (name: string) => string;
}

export const LinkedCareersSection: React.FC<LinkedCareersSectionProps> = ({
    carreras_ids,
    carreras,
    formatCareerName
}) => {
    const linkedCareers = carreras_ids.map(carrId => {
        const career = carreras.find(c => c.id_carrera === carrId);
        return career ? career.carrera1 : null;
    }).filter(c => c !== null) as string[];

    const filtered = linkedCareers.filter((cName: string) => {
        const clean = cName.trim().toUpperCase();
        return clean !== 'DOCENTE' && clean !== 'ESTUDIANTE';
    });

    return (
        <section className="space-y-2 p-6 bg-bg-deep/20 rounded-2xl border border-border-thin">
            <label className="text-[10px] font-black text-text-dim uppercase tracking-widest block">Carreras Vinculadas Automáticamente</label>
            {filtered.length === 0 ? (
                <p className="text-xs text-text-dim">Sin carreras vinculadas.</p>
            ) : (
                <p className="text-xs font-medium text-text-main leading-relaxed">
                    {filtered.map((c) => formatCareerName(c)).join(' · ')}
                </p>
            )}
        </section>
    );
};
