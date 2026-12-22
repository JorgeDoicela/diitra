import React from 'react';
import { useWorkflowStates } from '../../../../../hooks/useWorkflowStates';

interface WorkspaceTitleProps {
    currentProject: {
        title: string;
        status: string;
        uuid: string;
        id: string;
        tieneGrupoInvestigacion?: boolean;
        grupoInvestigacion?: string;
    };
    user: any;
    templateCode: string;
    setActiveDocument: (doc: string) => void;
}

export const WorkspaceTitle: React.FC<WorkspaceTitleProps> = ({
    currentProject,
}) => {
    const { getEstadoConfig } = useWorkflowStates();
    const cfg = getEstadoConfig(currentProject.status);
    return (
        <>
            {/* ── Page Title ── */}
            <header className="mb-6 md:mb-8 animate-fade-in">
                <div className="space-y-3 max-w-4xl">
                    <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight leading-snug break-words">
                        {currentProject.title?.trim() || '(Sin título)'}
                    </h1>

                    {/* Metadatos y Badges en una sola línea ordenada */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {((currentProject as any).codigo_institucional || (currentProject as any).codigo) && (
                            <span className="text-[11px] font-mono bg-surface border border-border-thin rounded px-2 py-0.5 text-text-dim font-medium">
                                {(currentProject as any).codigo_institucional || (currentProject as any).codigo}
                            </span>
                        )}
                        <div className={`badge-vercel ${cfg.badge} text-[11px] !py-0.5 !px-2.5 font-medium`} style={cfg.style}>
                            <span className={`dot ${cfg.dot}`} style={cfg.dotStyle} />
                            {cfg.label}
                        </div>
                        {currentProject.tieneGrupoInvestigacion && currentProject.grupoInvestigacion && (
                            <span className="badge-vercel badge-vercel-brand text-[11px] !py-0.5 !px-2.5 font-medium">
                                Grupo: {currentProject.grupoInvestigacion}
                            </span>
                        )}
                    </div>
                </div>
            </header>
        </>
    );
};

export default WorkspaceTitle;
