import React from 'react';
import { History } from 'lucide-react';
import { formatNombre } from '../../../../../../utils/textFormat';

interface TeamHistorySectionProps {
    investigadores: any[];
    tieneGrupo: boolean;
    isHistoryExpanded: boolean;
    setIsHistoryExpanded: (val: boolean) => void;
}

export const TeamHistorySection: React.FC<TeamHistorySectionProps> = ({
    investigadores,
    tieneGrupo,
    isHistoryExpanded,
    setIsHistoryExpanded,
}) => {
    const inactiveMembers = investigadores.filter((member: any) => member.activo === false);
    if (inactiveMembers.length === 0) return null;

    return (
        <div className="border-t border-border-thin pt-4">
            <button
                type="button"
                onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
                className="w-full flex items-center justify-between text-[10px] font-semibold text-text-dim uppercase tracking-wider hover:text-text-main transition-colors py-1 outline-none"
            >
                <div className="flex items-center gap-2">
                    <History size={12} className="text-brand-light" />
                    <span>
                        {tieneGrupo ? 'Ex-Integrantes' : 'Ex-Investigadores'} ({inactiveMembers.length})
                    </span>
                </div>
                <span className="font-mono text-[10px]">{isHistoryExpanded ? '▲' : '▼'}</span>
            </button>
            {isHistoryExpanded && (
                <div className="mt-3 space-y-2 animate-fade-in">
                    {inactiveMembers.map((member: any, idx: number) => {
                        const isExDirector = member.rol?.toLowerCase().includes('director');
                        return (
                            <div
                                key={member.cedula || idx}
                                className="p-3 rounded-md bg-bg-deep border border-border-thin/50 flex items-center justify-between gap-3"
                            >
                                <div className="flex items-center gap-2">
                                    <div
                                        className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[9px] font-semibold border uppercase ${
                                            isExDirector
                                                ? 'icon-circle-brand !p-0 !w-7 !h-7'
                                                : 'bg-surface border-border-thin text-text-dim'
                                        }`}
                                    >
                                        {member.nombre ? member.nombre.substring(0, 2) : 'EX'}
                                    </div>
                                    <div>
                                        <span className="text-[11px] font-semibold text-text-main">
                                            {formatNombre(member.nombre)}
                                        </span>
                                        <span className="text-[9px] text-text-dim font-mono ml-1.5">
                                            C.I. {member.cedula || 'N/A'}
                                        </span>
                                    </div>
                                </div>
                                <span className="badge-vercel badge-vercel-error text-[9px] font-semibold">
                                    Baja
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
