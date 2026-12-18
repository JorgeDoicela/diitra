import { describe, it, expect } from 'vitest';
import {
    isSectionTemplateLocked,
    isFieldTemplateLocked,
    isItemTemplateLocked,
    getGroupLockState,
    setFieldsLockState,
    getFieldTemplateLockReason,
    type TemplateLockableConfig,
} from '../templateLockPolicy';

describe('templateLockPolicy', () => {
    it('returns false when config is empty or unlocked', () => {
        expect(isSectionTemplateLocked(undefined, false)).toBe(false);
        expect(isFieldTemplateLocked({}, 'IdCarrera', false)).toBe(false);
        expect(isItemTemplateLocked({ locked: false }, {}, false)).toBe(false);
    });

    it('enforces section lock according to admin_only vs nobody mode', () => {
        const adminOnlyCfg: TemplateLockableConfig = {
            lockedInWorkspace: true,
            lockMode: 'admin_only',
        };
        expect(isSectionTemplateLocked(adminOnlyCfg, false)).toBe(true);
        expect(isSectionTemplateLocked(adminOnlyCfg, true)).toBe(false);

        const immutableCfg: TemplateLockableConfig = {
            lockedInWorkspace: true,
            lockMode: 'nobody',
        };
        expect(isSectionTemplateLocked(immutableCfg, false)).toBe(true);
        expect(isSectionTemplateLocked(immutableCfg, true)).toBe(true);
    });

    it('supports snake_case fallback properties from backend serialization', () => {
        const snakeCfg: TemplateLockableConfig = {
            locked_in_workspace: true,
            lock_mode: 'admin_only',
            lock_reason: 'Sincronizado con SIGAFI',
        };
        expect(isSectionTemplateLocked(snakeCfg, false)).toBe(true);
        expect(isSectionTemplateLocked(snakeCfg, true)).toBe(false);
        expect(getFieldTemplateLockReason(snakeCfg, 'IdCarrera')).toBe('Sincronizado con SIGAFI');
    });

    it('enforces granular field locks and respects admin override by default', () => {
        const cfg: TemplateLockableConfig = {
            lockedFields: {
                IdCarrera: true,
                Periodo: { locked: true, mode: 'nobody', reason: 'Periodo oficial de convocatoria' },
            },
        };
        expect(isFieldTemplateLocked(cfg, 'IdCarrera', false)).toBe(true);
        expect(isFieldTemplateLocked(cfg, 'IdCarrera', true)).toBe(false);
        expect(isFieldTemplateLocked(cfg, 'Periodo', false)).toBe(true);
        expect(isFieldTemplateLocked(cfg, 'Periodo', true)).toBe(true);
        expect(isFieldTemplateLocked(cfg, 'Titulo', false)).toBe(false);
        expect(getFieldTemplateLockReason(cfg, 'Periodo')).toBe('Periodo oficial de convocatoria');
    });

    it('computes group lock state (none, partial, all) for composite fields', () => {
        expect(getGroupLockState({}, 'showLinea')).toBe('none');
        expect(getGroupLockState({ lockedFields: { Dominio: true } }, 'showLinea')).toBe('partial');
        expect(
            getGroupLockState(
                { lockedFields: { Dominio: true, LineaInvestigacion: true, SublineaInvestigacion: true } },
                'showLinea'
            )
        ).toBe('all');
    });

    it('updates lockedFields immutably via setFieldsLockState', () => {
        const initial = { IdCarrera: true };
        const added = setFieldsLockState(initial, ['Dominio', 'LineaInvestigacion'], true);
        expect(initial).toEqual({ IdCarrera: true });
        expect(added).toEqual({ IdCarrera: true, Dominio: true, LineaInvestigacion: true });

        const removed = setFieldsLockState(added, ['Dominio'], false);
        expect(removed).toEqual({ IdCarrera: true, LineaInvestigacion: true });
    });

    it('evaluates item-level locks combined with section lock', () => {
        expect(isItemTemplateLocked({ locked: true }, {}, false)).toBe(true);
        expect(isItemTemplateLocked({ locked: true }, {}, true)).toBe(false);
        expect(isItemTemplateLocked({ locked: true, lockMode: 'nobody' }, {}, true)).toBe(true);
        expect(isItemTemplateLocked({ locked: false }, { lockedInWorkspace: true }, false)).toBe(true);
    });
});
