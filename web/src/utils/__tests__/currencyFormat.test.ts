import { describe, it, expect } from 'vitest';
import { parseCurrencyInput, formatCurrency } from '../currencyFormat';

describe('utils/currencyFormat', () => {
    it('parsea entradas numéricas con coma o punto decimal y separadores de miles', () => {
        expect(parseCurrencyInput(1500)).toBe(1500);
        expect(parseCurrencyInput('1500.50')).toBe(1500.5);
        expect(parseCurrencyInput('1500,50')).toBe(1500.5);
        expect(parseCurrencyInput('1.500,75')).toBe(1500.75);
        expect(parseCurrencyInput('1,500.75')).toBe(1500.75);
        expect(parseCurrencyInput('')).toBe(0);
        expect(parseCurrencyInput(null)).toBe(0);
    });

    it('formatea valores monetarios en USD es-EC y respeta emptyOnNonPositive', () => {
        expect(formatCurrency(1200)).toContain('1');
        expect(formatCurrency(0, { emptyOnNonPositive: true })).toBe('');
        expect(formatCurrency('-50', { emptyOnNonPositive: true })).toBe('');
        expect(formatCurrency('abc', { emptyOnNonPositive: true })).toBe('');
        expect(formatCurrency('2500.5', { emptyOnNonPositive: true })).toContain('2');
    });
});
