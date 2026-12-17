import React from 'react';

export type PageContainerSize = 'narrow' | 'default' | 'wide' | 'full';
export type PageContainerPadding = 'default' | 'compact' | 'none';
export type PageContainerSpacing = 'none' | 'sm' | 'md' | 'lg';

export interface PageContainerProps {
    children: React.ReactNode;
    /** Ancho máximo del área de contenido centrada (por defecto: 1600px) */
    size?: PageContainerSize;
    /** Escala de padding exterior del contenedor */
    padding?: PageContainerPadding;
    /** Espaciado vertical entre secciones directas */
    spacing?: PageContainerSpacing;
    /** Slot opcional para <PageBreadcrumb /> con separación estandarizada */
    breadcrumb?: React.ReactNode;
    /** Elemento raíz ('main' por defecto; 'div' para vistas embebidas) */
    as?: 'main' | 'div';
    /** Clases adicionales para el contenedor raíz */
    className?: string;
    /** Clases adicionales para el contenedor interior centrado */
    innerClassName?: string;
}

const SIZE_CLASSES: Record<PageContainerSize, string> = {
    narrow: 'max-w-5xl mx-auto w-full',
    default: 'max-w-[1600px] mx-auto w-full',
    wide: 'max-w-[1800px] mx-auto w-full',
    full: 'w-full',
};

const PADDING_CLASSES: Record<PageContainerPadding, string> = {
    default: 'p-4 sm:p-6 md:p-8 lg:p-10',
    compact: 'p-4 sm:p-6 md:p-8',
    none: '',
};

const SPACING_CLASSES: Record<PageContainerSpacing, string> = {
    none: '',
    sm: 'space-y-4',
    md: 'space-y-6',
    lg: 'space-y-8',
};

export const PageContainer: React.FC<PageContainerProps> = ({
    children,
    size = 'default',
    padding = 'default',
    spacing = 'none',
    breadcrumb,
    as = 'main',
    className = '',
    innerClassName = '',
}) => {
    const Component = as;
    const rootClasses = [
        'flex-1 bg-bg-deep text-text-main overflow-y-auto custom-scrollbar selection:bg-selection-bg selection:text-selection-fg',
        PADDING_CLASSES[padding],
        className,
    ]
        .filter(Boolean)
        .join(' ');

    const contentClasses = [
        SIZE_CLASSES[size],
        SPACING_CLASSES[spacing],
        innerClassName,
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <Component className={rootClasses}>
            <div className={contentClasses}>
                {breadcrumb && <div className="mb-4">{breadcrumb}</div>}
                {children}
            </div>
        </Component>
    );
};
