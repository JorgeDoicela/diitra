import React from 'react';
import type { WorkspaceViewMode } from '../../../../api/AuthContext';

interface SidebarModeSwitcherProps {
    viewMode: WorkspaceViewMode;
    onChangeMode: (mode: WorkspaceViewMode) => void;
}

export const SidebarModeSwitcher: React.FC<SidebarModeSwitcherProps> = ({
    viewMode,
    onChangeMode
}) => {
    const isAdminMode = viewMode === 'admin';

    return (
        <div className="px-3 mb-2.5" role="group" aria-label="Modo de trabajo">
            <div className="grid grid-cols-2 rounded-lg overflow-hidden bg-surface-raised/70 border border-border-thin divide-x divide-border-thin">
                <button
                    type="button"
                    onClick={() => onChangeMode('admin')}
                    aria-pressed={isAdminMode}
                    className={`w-full h-8 flex items-center justify-center text-[11px] font-medium transition-colors cursor-pointer ${
                        isAdminMode
                            ? 'bg-surface text-text-main font-semibold'
                            : 'text-text-dim hover:text-text-main hover:bg-surface/40'
                    }`}
                >
                    Gestión
                </button>
                <button
                    type="button"
                    onClick={() => onChangeMode('researcher')}
                    aria-pressed={!isAdminMode}
                    className={`w-full h-8 flex items-center justify-center text-[11px] font-medium transition-colors cursor-pointer ${
                        !isAdminMode
                            ? 'bg-surface text-text-main font-semibold'
                            : 'text-text-dim hover:text-text-main hover:bg-surface/40'
                    }`}
                >
                    Investigador
                </button>
            </div>
        </div>
    );
};
