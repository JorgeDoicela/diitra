const SPANISH_NAME_CONNECTORS = new Set([
    'de',
    'del',
    'la',
    'las',
    'los',
    'y',
    'e',
    'da',
    'do',
    'dos',
]);

const SPANISH_TITLE_CONNECTORS = new Set([
    ...SPANISH_NAME_CONNECTORS,
    'en',
    'el',
    'con',
    'para',
    'a',
]);

function formatSpanishTitle(value: string | null | undefined, connectors: Set<string>): string {
    if (!value) return '';
    const trimmed = value.trim();
    if (!trimmed) return '';

    return trimmed
        .toLocaleLowerCase('es-EC')
        .split(/\s+/)
        .filter(Boolean)
        .map((word, index) => {
            if (index > 0 && connectors.has(word)) {
                return word;
            }
            return word.charAt(0).toLocaleUpperCase('es-EC') + word.slice(1);
        })
        .join(' ');
}

/**
 * Normaliza nombres propios provenientes de SIGAFI (usualmente en MAYÚSCULAS)
 * a formato título en español, respetando tildes, ñ y conectores intermedios.
 */
export function formatNombre(nombre?: string | null): string {
    return formatSpanishTitle(nombre, SPANISH_NAME_CONNECTORS);
}

/**
 * Normaliza nombres de carreras o titulaciones académicas en español,
 * preservando preposiciones y artículos intermedios en minúscula.
 */
export function formatCarrera(carrera?: string | null): string {
    return formatSpanishTitle(carrera, SPANISH_TITLE_CONNECTORS);
}
