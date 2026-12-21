import { describe, it, expect } from 'vitest';
import { detectImageCharacteristics, applyAdaptiveThreshold } from '../canvasUtils';

function createMockCanvasContext(width: number, height: number, pixels: Uint8ClampedArray) {
    let written: Uint8ClampedArray | null = null;
    const ctx = {
        getImageData: () => ({ data: pixels, width, height }),
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        putImageData: (img: { data: Uint8ClampedArray }) => {
            written = img.data;
        },
    } as unknown as CanvasRenderingContext2D;

    const canvas = { width, height } as HTMLCanvasElement;
    return {
        canvas,
        ctx,
        getWritten: () => written,
    };
}

describe('canvasUtils — detección de características y limpieza de fondo', () => {
    it('detecta transparencia nativa cuando hay más del 3% de píxeles transparentes', () => {
        const pixels = new Uint8ClampedArray(4 * 4 * 4);
        // 8 píxeles transparentes (alpha = 0), 8 píxeles opacos azules
        for (let i = 8; i < 16; i++) {
            pixels[i * 4] = 10;
            pixels[i * 4 + 1] = 50;
            pixels[i * 4 + 2] = 100;
            pixels[i * 4 + 3] = 255;
        }
        const { ctx } = createMockCanvasContext(4, 4, pixels);
        const info = detectImageCharacteristics(ctx, 4, 4);

        expect(info.hasNativeTransparency).toBe(true);
        expect(info.isDarkBackground).toBe(false);
    });

    it('detecta fondo oscuro cuando los bordes tienen luminancia baja y sin transparencia', () => {
        const pixels = new Uint8ClampedArray(4 * 4 * 4);
        for (let i = 0; i < 16; i++) {
            pixels[i * 4] = 20;
            pixels[i * 4 + 1] = 20;
            pixels[i * 4 + 2] = 20;
            pixels[i * 4 + 3] = 255;
        }
        const { ctx } = createMockCanvasContext(4, 4, pixels);
        const info = detectImageCharacteristics(ctx, 4, 4);

        expect(info.hasNativeTransparency).toBe(false);
        expect(info.isDarkBackground).toBe(true);
    });

    it('conserva la tinta en azul institucional cuando thresholdValue es 0', () => {
        const pixels = new Uint8ClampedArray([
            0, 0, 0, 255,       // píxel opaco -> azul institucional
            255, 255, 255, 0,   // píxel transparente -> permanece transparente
        ]);
        const { canvas, ctx, getWritten } = createMockCanvasContext(2, 1, pixels);

        applyAdaptiveThreshold(canvas, ctx, 0, 'blue', false);
        const out = getWritten();

        expect(out).not.toBeNull();
        expect(out![0]).toBe(10);
        expect(out![1]).toBe(50);
        expect(out![2]).toBe(100);
        expect(out![3]).toBe(255);
        expect(out![7]).toBe(0);
    });
});
