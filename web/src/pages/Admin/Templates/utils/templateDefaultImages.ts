import { getApiBaseUrl } from '../../../../api/axios_config';

export const REPO_IMAGE_PREFIX = 'repo:';

export const DEFAULT_REPO_BACKGROUND_KEY = `${REPO_IMAGE_PREFIX}fondo_hojas_investigacion.jpg`;
export const DEFAULT_REPO_COVER_INVESTIGACION_KEY = `${REPO_IMAGE_PREFIX}portada_innovacion.png`;
export const DEFAULT_REPO_COVER_INNOVACION_KEY = `${REPO_IMAGE_PREFIX}portada_proyecto.jpg`;

export const DEFAULT_REPO_LOGO_COLOR_KEY = `${REPO_IMAGE_PREFIX}logo_istpet_negro.png`;
export const DEFAULT_REPO_LOGO_BLANCO_KEY = `${REPO_IMAGE_PREFIX}logo_istpet_blanco.png`;
export const DEFAULT_REPO_LOGO_REDUCIDO_KEY = `${REPO_IMAGE_PREFIX}logo_negro.png`;

const LEGACY_PUBLIC_LOGO_MAP: Record<string, string> = {
    '/logo_istpet_negro.png': 'logo_istpet_negro.png',
    '/logo_istpet_blanco.png': 'logo_istpet_blanco.png',
    '/logo_negro.png': 'logo_negro.png',
};

export interface DefaultTemplateImages {
    coverImage: string;
    backgroundImage: string;
    backgroundImageLandscape?: string;
}

/**
 * Devuelve las referencias por defecto del repositorio (almacenadas en una única
 * fuente de verdad en el backend: Common/Documents/Resources/Images/) para la
 * primera carga de cada documento. Si el usuario elimina la imagen manualmente (''),
 * NO se vuelve a aplicar este valor por defecto.
 */
export function getDefaultTemplateImages(templateCode?: string): DefaultTemplateImages {
    const upper = (templateCode || '').trim().toUpperCase();

    let coverImage = '';
    if (upper === 'PROTOCOLO_INVESTIGACION') {
        coverImage = DEFAULT_REPO_COVER_INVESTIGACION_KEY;
    } else if (upper === 'PROTOCOLO_INNOVACION') {
        coverImage = DEFAULT_REPO_COVER_INNOVACION_KEY;
    }

    return {
        coverImage,
        backgroundImage: DEFAULT_REPO_BACKGROUND_KEY,
    };
}

/**
 * Resuelve automáticamente la URL de fondo correspondiente a la orientación de la hoja:
 * - Hoja horizontal (landscape):
 *   - Si hay fondo horizontal configurado -> usa ese fondo.
 *   - Si fue borrado explícitamente ('') -> no muestra fondo.
 *   - Si nunca fue configurado (undefined) -> hereda el fondo vertical para evitar regresiones.
 * - Hoja vertical (portrait): usa siempre el fondo vertical.
 */
export function resolvePageBackgroundUrl(
    brand: Record<string, any> | undefined,
    isLandscape: boolean
): string {
    if (!brand) return '';

    if (isLandscape) {
        const hasExplicitLandscape =
            Object.prototype.hasOwnProperty.call(brand, 'backgroundImageLandscape') ||
            Object.prototype.hasOwnProperty.call(brand, 'background_image_landscape');

        if (hasExplicitLandscape) {
            const rawLandscape = brand.backgroundImageLandscape ?? brand.background_image_landscape ?? '';
            return resolveTemplateImageUrl(rawLandscape);
        }

        return resolveTemplateImageUrl(brand.backgroundImage ?? brand.background_image ?? '');
    }

    return resolveTemplateImageUrl(brand.backgroundImage ?? brand.background_image ?? '');
}

/**
 * Construye la URL HTTP hacia el endpoint único del backend que sirve
 * las imágenes institucionales desde Resources/Images/.
 */
export function buildDefaultImageApiUrl(fileName: string): string {
    const cleanName = fileName.trim();
    if (!cleanName) return '';
    const apiBase = getApiBaseUrl().replace(/\/$/, '');
    return `${apiBase}/templates/default-images/${encodeURIComponent(cleanName)}`;
}

/**
 * Resuelve un valor de imagen del tema ('repo:archivo.jpg', rutas heredadas '/logo_*.png'
 * o data URL Base64) a una URL utilizable por <img> y CSS background-image en el navegador.
 */
export function resolveTemplateImageUrl(value?: string | null): string {
    if (!value) return '';

    if (value.startsWith(REPO_IMAGE_PREFIX)) {
        return buildDefaultImageApiUrl(value.slice(REPO_IMAGE_PREFIX.length));
    }

    const legacyLogo = LEGACY_PUBLIC_LOGO_MAP[value.trim()];
    if (legacyLogo) {
        return buildDefaultImageApiUrl(legacyLogo);
    }

    return value;
}

export function isRepoDefaultImage(value?: string | null): boolean {
    return Boolean(value && value.startsWith(REPO_IMAGE_PREFIX));
}

export function getRepoDefaultFileName(value?: string | null): string {
    if (!value) return '';
    return value.startsWith(REPO_IMAGE_PREFIX)
        ? value.slice(REPO_IMAGE_PREFIX.length)
        : value;
}
