import { describe, it, expect } from 'vitest';
import { getApiBaseUrl } from '../../../../../api/axios_config';
import { buildDefaultTheme, mergeWithDefaults } from '../theme-schema';
import {
    DEFAULT_REPO_BACKGROUND_KEY,
    DEFAULT_REPO_COVER_INVESTIGACION_KEY,
    DEFAULT_REPO_COVER_INNOVACION_KEY,
    resolveTemplateImageUrl,
    resolvePageBackgroundUrl,
    isRepoDefaultImage,
    getRepoDefaultFileName,
} from '../templateDefaultImages';

describe('theme-schema & templateDefaultImages', () => {
    it('carga el fondo y portada por defecto del repositorio en la primera carga', () => {
        const inv = mergeWithDefaults(null, 'PROTOCOLO_INVESTIGACION');
        expect(inv.brand.backgroundImage).toBe(DEFAULT_REPO_BACKGROUND_KEY);
        expect(inv.brand.coverImage).toBe(DEFAULT_REPO_COVER_INVESTIGACION_KEY);

        const inno = mergeWithDefaults(null, 'PROTOCOLO_INNOVACION');
        expect(inno.brand.backgroundImage).toBe(DEFAULT_REPO_BACKGROUND_KEY);
        expect(inno.brand.coverImage).toBe(DEFAULT_REPO_COVER_INNOVACION_KEY);

        const plan = mergeWithDefaults(null, 'PLAN_APRENDIZAJE');
        expect(plan.brand.backgroundImage).toBe(DEFAULT_REPO_BACKGROUND_KEY);
        expect(plan.brand.coverImage).toBe('');
    });

    it('carga el fondo por defecto cuando el JSON guardado no tiene claves de imagen en brand', () => {
        const partial = JSON.stringify({
            colors: { primary: '#111111' },
            brand: { documentCode: 'F-001' },
        });
        const merged = mergeWithDefaults(partial, 'PROTOCOLO_INVESTIGACION');
        expect(merged.colors.primary).toBe('#111111');
        expect(merged.brand.backgroundImage).toBe(DEFAULT_REPO_BACKGROUND_KEY);
        expect(merged.brand.coverImage).toBe(DEFAULT_REPO_COVER_INVESTIGACION_KEY);
    });

    it('NO vuelve al valor por defecto cuando el usuario elimina la imagen (camelCase)', () => {
        const deleted = JSON.stringify({
            brand: {
                backgroundImage: '',
                coverImage: '',
            },
        });
        const merged = mergeWithDefaults(deleted, 'PROTOCOLO_INVESTIGACION');
        expect(merged.brand.backgroundImage).toBe('');
        expect(merged.brand.coverImage).toBe('');
    });

    it('NO vuelve al valor por defecto cuando el usuario elimina la imagen (snake_case)', () => {
        const deleted = JSON.stringify({
            brand: {
                background_image: '',
                cover_image: '',
            },
        });
        const merged = mergeWithDefaults(deleted, 'PROTOCOLO_INNOVACION');
        expect(merged.brand.backgroundImage).toBe('');
        expect(merged.brand.coverImage).toBe('');
    });

    it('preserva imágenes personalizadas en Base64', () => {
        const customBg = 'data:image/png;base64,iVBORw0KGgo=';
        const custom = JSON.stringify({
            brand: {
                backgroundImage: customBg,
            },
        });
        const merged = mergeWithDefaults(custom, 'PLAN_APRENDIZAJE');
        expect(merged.brand.backgroundImage).toBe(customBg);
        expect(isRepoDefaultImage(merged.brand.backgroundImage)).toBe(false);
        expect(resolveTemplateImageUrl(merged.brand.backgroundImage)).toBe(customBg);
    });

    it('resuelve correctamente las URLs del endpoint backend para imágenes repo: y logos heredados', () => {
        const expectedBase = `${getApiBaseUrl().replace(/\/$/, '')}/templates/default-images`;

        expect(resolveTemplateImageUrl(DEFAULT_REPO_BACKGROUND_KEY)).toBe(
            `${expectedBase}/fondo_hojas_investigacion.jpg`
        );
        expect(resolveTemplateImageUrl(DEFAULT_REPO_COVER_INVESTIGACION_KEY)).toBe(
            `${expectedBase}/portada_innovacion.png`
        );
        expect(resolveTemplateImageUrl(DEFAULT_REPO_COVER_INNOVACION_KEY)).toBe(
            `${expectedBase}/portada_proyecto.jpg`
        );
        expect(resolveTemplateImageUrl('repo:cualquier_fondo_nuevo.png')).toBe(
            `${expectedBase}/cualquier_fondo_nuevo.png`
        );
        expect(resolveTemplateImageUrl('/logo_istpet_negro.png')).toBe(
            `${expectedBase}/logo_istpet_negro.png`
        );

        expect(isRepoDefaultImage(DEFAULT_REPO_BACKGROUND_KEY)).toBe(true);
        expect(getRepoDefaultFileName(DEFAULT_REPO_COVER_INNOVACION_KEY)).toBe('portada_proyecto.jpg');
    });

    it('buildDefaultTheme aplica los valores por defecto del documento solicitado', () => {
        const theme = buildDefaultTheme('PROTOCOLO_INNOVACION');
        expect(theme.brand.backgroundImage).toBe(DEFAULT_REPO_BACKGROUND_KEY);
        expect(theme.brand.coverImage).toBe(DEFAULT_REPO_COVER_INNOVACION_KEY);
        expect(theme.brand.backgroundImageLandscape).toBeUndefined();
    });

    it('detecta orientación horizontal vs vertical y selecciona el fondo correspondiente', () => {
        const expectedBase = `${getApiBaseUrl().replace(/\/$/, '')}/templates/default-images`;
        const customLandscape = 'data:image/png;base64,LANDSCAPE_IMG=';

        // 1. Con fondo horizontal configurado -> hoja horizontal usa el horizontal, hoja vertical usa el vertical
        const withLandscape = mergeWithDefaults(
            JSON.stringify({
                brand: {
                    backgroundImage: DEFAULT_REPO_BACKGROUND_KEY,
                    backgroundImageLandscape: customLandscape,
                },
            }),
            'PROTOCOLO_INVESTIGACION'
        );
        expect(resolvePageBackgroundUrl(withLandscape.brand, false)).toBe(
            `${expectedBase}/fondo_hojas_investigacion.jpg`
        );
        expect(resolvePageBackgroundUrl(withLandscape.brand, true)).toBe(customLandscape);

        // 2. Sin fondo horizontal configurado nunca -> hoja horizontal hereda el vertical
        const withoutLandscape = mergeWithDefaults(null, 'PROTOCOLO_INVESTIGACION');
        expect(resolvePageBackgroundUrl(withoutLandscape.brand, true)).toBe(
            `${expectedBase}/fondo_hojas_investigacion.jpg`
        );

        // 3. Con fondo horizontal borrado explícitamente ('') -> hoja horizontal queda sin fondo
        const clearedLandscape = mergeWithDefaults(
            JSON.stringify({
                brand: {
                    backgroundImage: DEFAULT_REPO_BACKGROUND_KEY,
                    backgroundImageLandscape: '',
                },
            }),
            'PROTOCOLO_INVESTIGACION'
        );
        expect(resolvePageBackgroundUrl(clearedLandscape.brand, true)).toBe('');
        expect(resolvePageBackgroundUrl(clearedLandscape.brand, false)).toBe(
            `${expectedBase}/fondo_hojas_investigacion.jpg`
        );

        // 4. Soporta snake_case background_image_landscape
        const snakeLandscape = mergeWithDefaults(
            JSON.stringify({
                brand: {
                    background_image_landscape: 'repo:fondo_hojas_horizontal.jpg',
                },
            }),
            'PLAN_APRENDIZAJE'
        );
        expect(resolvePageBackgroundUrl(snakeLandscape.brand, true)).toBe(
            `${expectedBase}/fondo_hojas_horizontal.jpg`
        );
    });
});
