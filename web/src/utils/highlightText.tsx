import React from 'react';

/**
 * Resalta coincidencias de búsqueda dentro de un texto escapando caracteres regex.
 */
export function highlightText(text: string | null | undefined, search: string): React.ReactNode {
    if (!text) return '';
    if (!search.trim()) return <>{text}</>;

    try {
        const escapedSearch = search.trim().replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp(`(${escapedSearch})`, 'gi');
        const parts = text.split(regex);

        return (
            <>
                {parts.map((part, i) =>
                    i % 2 === 1 ? (
                        <mark key={i} className="bg-brand/20 text-brand font-semibold px-0.5 rounded-sm">
                            {part}
                        </mark>
                    ) : (
                        part
                    )
                )}
            </>
        );
    } catch {
        return <>{text}</>;
    }
}
