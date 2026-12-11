/**
 * Parsea entradas monetarias en formato estándar o ecuatoriano (`.` o `,` decimal/miles)
 * devolviendo un número seguro (0 si está vacío o es inválido).
 */
export function parseCurrencyInput(val: string | number | null | undefined): number {
    if (typeof val === 'number') return Number.isNaN(val) ? 0 : val;
    if (!val) return 0;
    let s = String(val).trim();
    if (!s) return 0;

    if (s.includes('.') && s.includes(',')) {
        if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
            s = s.replace(/\./g, '').replace(',', '.');
        } else {
            s = s.replace(/,/g, '');
        }
    } else if (s.includes(',')) {
        s = s.replace(',', '.');
    }

    const n = Number.parseFloat(s);
    return Number.isNaN(n) ? 0 : n;
}

export interface FormatCurrencyOptions {
    /** Si es true, devuelve cadena vacía cuando el valor es <= 0 o inválido (útil en formularios). */
    emptyOnNonPositive?: boolean;
}

/**
 * Formatea montos monetarios en dólares estadounidenses con convención `es-EC`.
 */
export function formatCurrency(
    val: string | number | null | undefined,
    options?: FormatCurrencyOptions
): string {
    const num = typeof val === 'number' ? val : parseCurrencyInput(val);
    if (Number.isNaN(num)) return options?.emptyOnNonPositive ? '' : '$0,00';
    if (options?.emptyOnNonPositive && num <= 0) return '';

    return new Intl.NumberFormat('es-EC', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
    }).format(num);
}
