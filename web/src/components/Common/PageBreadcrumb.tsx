import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
    /** Etiqueta visible del segmento en la ruta */
    label: string;
    /** Ruta de destino con react-router-dom para segmentos navegables */
    to?: string;
    /** Acción imperativa alternativa para segmentos navegables (ej. navigate(-1)) */
    onClick?: () => void;
    /** Aplica tipografía monoespaciada (códigos institucionales o identificadores) */
    mono?: boolean;
}

export interface PageBreadcrumbProps {
    /** Segmentos ordenados de la ruta jerárquica; el último representa la vista actual */
    items: BreadcrumbItem[];
    /** Ruta explícita para el botón de retorno (flecha izquierda) */
    backTo?: string;
    /** Callback explícito para el botón de retorno (tiene prioridad sobre backTo) */
    onBack?: () => void;
    /** Título y etiqueta accesible del botón de retorno */
    backTitle?: string;
    /** Clases CSS adicionales para el contenedor <nav> (ej. márgenes o animaciones) */
    className?: string;
}

interface BackTarget {
    to?: string;
    onClick?: () => void;
    label?: string;
}

const resolveBackTarget = (
    items: BreadcrumbItem[],
    backTo?: string,
    onBack?: () => void
): BackTarget | null => {
    if (onBack) {
        const matchingItem = [...items].reverse().find(item => item.onClick === onBack);
        return { onClick: onBack, label: matchingItem?.label };
    }

    if (backTo) {
        const matchingItem = [...items].reverse().find(item => item.to === backTo);
        return { to: backTo, label: matchingItem?.label };
    }

    // Fallback automático: último segmento navegable previo al actual
    const candidateLimit = items.length > 1 ? items.length - 1 : items.length;
    for (let i = candidateLimit - 1; i >= 0; i--) {
        const candidate = items[i];
        if (candidate.onClick) {
            return { onClick: candidate.onClick, label: candidate.label };
        }
        if (candidate.to) {
            return { to: candidate.to, label: candidate.label };
        }
    }

    return null;
};

const BACK_BUTTON_CLASSES =
    'p-1.5 -ml-1.5 rounded-md hover:bg-surface-hover text-text-dim hover:text-text-main transition-colors inline-flex items-center justify-center no-underline cursor-pointer group bg-transparent border-0 shrink-0';

const LINK_CLASSES =
    'hover:text-text-main cursor-pointer transition-colors font-medium no-underline text-inherit';

const BUTTON_ITEM_CLASSES =
    'hover:text-text-main cursor-pointer transition-colors font-medium bg-transparent border-0 p-0 text-inherit';

export const PageBreadcrumb: React.FC<PageBreadcrumbProps> = ({
    items,
    backTo,
    onBack,
    backTitle,
    className = '',
}) => {
    if (items.length === 0 && !backTo && !onBack) {
        return null;
    }

    const backTarget = resolveBackTarget(items, backTo, onBack);
    const resolvedBackTitle =
        backTitle ?? (backTarget?.label ? `Volver a ${backTarget.label}` : 'Volver');

    return (
        <nav
            aria-label="Breadcrumb"
            className={`flex items-center flex-wrap gap-2.5 py-1.5 text-[13px] sm:text-sm text-text-dim select-none ${className}`.trim()}
        >
            {backTarget &&
                (backTarget.onClick ? (
                    <button
                        type="button"
                        onClick={backTarget.onClick}
                        className={BACK_BUTTON_CLASSES}
                        title={resolvedBackTitle}
                        aria-label={resolvedBackTitle}
                    >
                        <ArrowLeft
                            size={16}
                            strokeWidth={2}
                            className="transition-transform group-hover:-translate-x-0.5 shrink-0"
                            aria-hidden="true"
                        />
                    </button>
                ) : backTarget.to ? (
                    <Link
                        to={backTarget.to}
                        className={BACK_BUTTON_CLASSES}
                        title={resolvedBackTitle}
                        aria-label={resolvedBackTitle}
                    >
                        <ArrowLeft
                            size={16}
                            strokeWidth={2}
                            className="transition-transform group-hover:-translate-x-0.5 shrink-0"
                            aria-hidden="true"
                        />
                    </Link>
                ) : null)}

            {items.length > 0 && (
                <ol className="flex items-center flex-wrap gap-2 list-none m-0 p-0">
                    {items.map((item, index) => {
                        const isLast = index === items.length - 1;
                        const isCurrentPage = isLast && (items.length > 1 || (!item.to && !item.onClick));
                        const monoClass = item.mono ? 'font-mono' : '';

                        return (
                            <li
                                key={`${item.label}-${index}`}
                                className="inline-flex items-center gap-2"
                            >
                                {index > 0 && (
                                    <ChevronRight
                                        size={14}
                                        className="opacity-45 shrink-0"
                                        aria-hidden="true"
                                    />
                                )}

                                {isCurrentPage ? (
                                    <span
                                        aria-current="page"
                                        className={`text-text-main font-semibold ${monoClass}`.trim()}
                                    >
                                        {item.label}
                                    </span>
                                ) : item.onClick ? (
                                    <button
                                        type="button"
                                        onClick={item.onClick}
                                        className={`${BUTTON_ITEM_CLASSES} ${monoClass}`.trim()}
                                    >
                                        {item.label}
                                    </button>
                                ) : item.to ? (
                                    <Link
                                        to={item.to}
                                        className={`${LINK_CLASSES} ${monoClass}`.trim()}
                                    >
                                        {item.label}
                                    </Link>
                                ) : (
                                    <span className={`font-medium ${monoClass}`.trim()}>
                                        {item.label}
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
        </nav>
    );
};
