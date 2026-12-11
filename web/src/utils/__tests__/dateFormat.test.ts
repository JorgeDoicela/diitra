import { describe, it, expect } from 'vitest';
import { toDisplayDate, toISODate, parseLocalDate } from '../dateFormat';

describe('utils/dateFormat', () => {
    it('toDisplayDate convierte ISO y timestamps a DD/MM/YYYY y maneja vacíos', () => {
        expect(toDisplayDate('2026-04-05')).toBe('05/04/2026');
        expect(toDisplayDate('2026-4-5T14:30:00Z')).toBe('05/04/2026');
        expect(toDisplayDate('05/04/2026')).toBe('05/04/2026');
        expect(toDisplayDate('')).toBe('');
        expect(toDisplayDate(null)).toBe('');
        expect(toDisplayDate(undefined)).toBe('');
    });

    it('toISODate convierte DD/MM/YYYY a YYYY-MM-DD y preserva ISO limpio', () => {
        expect(toISODate('5/4/2026')).toBe('2026-04-05');
        expect(toISODate('15/12/2026')).toBe('2026-12-15');
        expect(toISODate('2026-12-15T00:00:00Z')).toBe('2026-12-15');
        expect(toISODate('')).toBe('');
        expect(toISODate(null)).toBe('');
    });

    it('parseLocalDate crea fecha local sin desfase UTC tanto desde ISO como DD/MM/YYYY', () => {
        const fromIso = parseLocalDate('2026-04-01');
        expect(fromIso).not.toBeNull();
        expect(fromIso!.getFullYear()).toBe(2026);
        expect(fromIso!.getMonth()).toBe(3); // Abril = 3
        expect(fromIso!.getDate()).toBe(1);

        const fromDisplay = parseLocalDate('01/04/2026');
        expect(fromDisplay).not.toBeNull();
        expect(fromDisplay!.getDate()).toBe(1);

        expect(parseLocalDate('')).toBeNull();
        expect(parseLocalDate(null)).toBeNull();
    });
});
