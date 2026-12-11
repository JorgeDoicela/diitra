import { describe, it, expect } from 'vitest';
import { formatNombre, formatCarrera } from '../textFormat';

describe('utils/textFormat — formatNombre', () => {
    it('formatea nombres en mayúsculas respetando conectores en español y tildes', () => {
        expect(formatNombre('MARÍA DE LOS ÁNGELES GARCÍA')).toBe('María de los Ángeles García');
        expect(formatNombre('JUAN DEL CASTILLO Y PÉREZ')).toBe('Juan del Castillo y Pérez');
        expect(formatNombre('ÁLVARO ÑACATO')).toBe('Álvaro Ñacato');
    });

    it('capitaliza la primera palabra aunque sea un conector', () => {
        expect(formatNombre('DE LA CRUZ LUIS')).toBe('De la Cruz Luis');
    });

    it('normaliza espacios múltiples y maneja valores vacíos o nulos', () => {
        expect(formatNombre('   ana   sofía   ')).toBe('Ana Sofía');
        expect(formatNombre('')).toBe('');
        expect(formatNombre('   ')).toBe('');
        expect(formatNombre(null)).toBe('');
        expect(formatNombre(undefined)).toBe('');
    });
});

describe('utils/textFormat — formatCarrera', () => {
    it('formatea nombres de carreras respetando preposiciones y tildes', () => {
        expect(formatCarrera('TECNOLOGÍA SUPERIOR EN DESARROLLO DE SOFTWARE')).toBe(
            'Tecnología Superior en Desarrollo de Software'
        );
        expect(formatCarrera('ADMINISTRACIÓN DE EMPRESAS CON MENCIÓN EN FINANZAS')).toBe(
            'Administración de Empresas con Mención en Finanzas'
        );
    });

    it('maneja valores vacíos o nulos', () => {
        expect(formatCarrera('')).toBe('');
        expect(formatCarrera(null)).toBe('');
        expect(formatCarrera(undefined)).toBe('');
    });
});
