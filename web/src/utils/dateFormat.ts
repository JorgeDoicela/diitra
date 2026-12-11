/**
 * Utilidades centralizadas de conversión y parseo de fechas sin desfase UTC.
 * - Almacenamiento / API: ISO `YYYY-MM-DD`
 * - Visualización / GeistDatePicker: `DD/MM/YYYY`
 */

export function toDisplayDate(val?: string | null): string {
    if (!val) return '';
    const clean = val.trim().split('T')[0];
    if (clean.includes('-')) {
        const parts = clean.split('-');
        if (parts.length === 3) {
            const [y, m, d] = parts;
            if (y && m && d) {
                return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
            }
        }
    }
    return clean;
}

export function toISODate(val?: string | null): string {
    if (!val) return '';
    const clean = val.trim().split('T')[0];
    if (clean.includes('/')) {
        const parts = clean.split('/');
        if (parts.length === 3) {
            const [d, m, y] = parts;
            if (d && m && y) {
                return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            }
        }
    }
    return clean;
}

/**
 * Parsea una fecha `YYYY-MM-DD` o `DD/MM/YYYY` a `Date` en hora local (00:00:00)
 * evitando el desplazamiento de -1 día provocado por `new Date("YYYY-MM-DD")` en UTC.
 */
export function parseLocalDate(val?: string | null): Date | null {
    if (!val) return null;
    const iso = toISODate(val);
    const parts = iso.split('-');
    if (parts.length === 3) {
        const [year, month, day] = parts.map(Number);
        if (!Number.isNaN(year) && !Number.isNaN(month) && !Number.isNaN(day) && year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return new Date(year, month - 1, day);
        }
    }
    const fallback = new Date(val);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
}
