import React from 'react';

interface KeepAlivePanelProps {
    isActive: boolean;
    className?: string;
    children: React.ReactNode;
}

/**
 * Mantiene montada una pestaña/sección visitada (preservando el estado de TipTap/Yjs)
 * pero congela completamente sus re-renders mientras permanece oculta (!isActive).
 */
export const KeepAlivePanel = React.memo<KeepAlivePanelProps>(
    ({ isActive, className = '', children }) => (
        <div
            className={isActive ? `block min-w-0 ${className}`.trim() : 'hidden'}
            style={isActive ? undefined : { display: 'none' }}
        >
            {children}
        </div>
    ),
    (prev, next) => !prev.isActive && !next.isActive
);

KeepAlivePanel.displayName = 'KeepAlivePanel';
