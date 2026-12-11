import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    DRAFT_CHANGED_EVENT,
    resolveUserScope,
    buildDraftKey,
    readDraft,
    writeDraft,
    removeDraft,
    listDraftsByPrefix,
    purgeExpiredDrafts,
    purgeLegacyDraftKeysOnce,
    stableEqual,
} from '../draftStorage';

describe('core/drafts — draftStorage', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('resolveUserScope prioriza id_referencia y rechaza usuarios nulos', () => {
        expect(resolveUserScope(null)).toBeNull();
        expect(resolveUserScope(undefined)).toBeNull();
        expect(resolveUserScope({})).toBeNull();
        expect(resolveUserScope({ id_referencia: 'usr-123', id_usuario: 9 })).toBe('usr-123');
        expect(resolveUserScope({ id_sigafi: 'sig-456' })).toBe('sig-456');
        expect(resolveUserScope({ id_usuario: 42 })).toBe('42');
    });

    it('aisla borradores estrictamente por userScope (sin fugas entre usuarios)', () => {
        writeDraft('user-A', 'preproposal:new', {
            data: { titulo: 'Proyecto A' },
            label: 'Proyecto A',
        });

        expect(readDraft('user-A', 'preproposal:new')?.data).toEqual({ titulo: 'Proyecto A' });
        expect(readDraft('user-B', 'preproposal:new')).toBeNull();
        expect(readDraft(null, 'preproposal:new')).toBeNull();
    });

    it('purga borradores expirados o con versión incompatible al leer', () => {
        writeDraft('user-A', 'group:new', {
            data: { nombre: 'G1' },
            label: 'G1',
            version: 1,
            ttlMs: -1000, // ya expirado
        });

        expect(readDraft('user-A', 'group:new', 1)).toBeNull();
        expect(localStorage.getItem(buildDraftKey('user-A', 'group:new'))).toBeNull();

        writeDraft('user-A', 'group:new', {
            data: { nombre: 'G2' },
            label: 'G2',
            version: 1,
        });
        expect(readDraft('user-A', 'group:new', 2)).toBeNull();
        expect(localStorage.getItem(buildDraftKey('user-A', 'group:new'))).toBeNull();
    });

    it('purga borradores corruptos o que fallan validación personalizada', () => {
        const key = buildDraftKey('user-A', 'conv:new');
        localStorage.setItem(key, '{json-corrupto');
        expect(readDraft('user-A', 'conv:new')).toBeNull();
        expect(localStorage.getItem(key)).toBeNull();

        writeDraft('user-A', 'conv:new', {
            data: { titulo: 123 },
            label: 'Bad',
        });
        const isStringTitle = (raw: unknown): raw is { titulo: string } =>
            typeof (raw as { titulo?: unknown })?.titulo === 'string';
        expect(readDraft('user-A', 'conv:new', 1, isStringTitle)).toBeNull();
        expect(localStorage.getItem(key)).toBeNull();
    });

    it('emite evento reactivo al escribir y eliminar', () => {
        const listener = vi.fn();
        window.addEventListener(DRAFT_CHANGED_EVENT, listener);

        writeDraft('user-A', 'email:composer', { data: { subject: 'Hola' }, label: 'Hola' });
        removeDraft('user-A', 'email:composer');

        expect(listener).toHaveBeenCalledTimes(2);
        window.removeEventListener(DRAFT_CHANGED_EVENT, listener);
    });

    it('listDraftsByPrefix devuelve borradores ordenados del más reciente al más antiguo', () => {
        const base = Date.now();
        vi.spyOn(Date, 'now').mockReturnValueOnce(base - 2000).mockReturnValueOnce(base - 1000);

        writeDraft('user-A', 'group:new', {
            data: { nombre: 'Viejo' },
            label: 'Viejo',
            actionType: 'new',
        });
        writeDraft('user-A', 'group:edit:u-1', {
            data: { nombre: 'Reciente' },
            label: 'Reciente',
            actionType: 'edit',
            entityId: 'u-1',
        });
        writeDraft('user-A', 'other:1', { data: {}, label: 'Otro' });

        const list = listDraftsByPrefix('user-A', 'group:');
        expect(list).toHaveLength(2);
        expect(list[0].draftId).toBe('group:edit:u-1');
        expect(list[0].actionType).toBe('edit');
        expect(list[0].entityId).toBe('u-1');
        expect(list[1].draftId).toBe('group:new');
    });

    it('purgeExpiredDrafts elimina únicamente los expirados', () => {
        writeDraft('user-A', 'a', { data: 1, label: 'A', ttlMs: -500 });
        writeDraft('user-A', 'b', { data: 2, label: 'B', ttlMs: 60_000 });

        const removed = purgeExpiredDrafts();
        expect(removed).toBe(1);
        expect(readDraft('user-A', 'a')).toBeNull();
        expect(readDraft('user-A', 'b')?.data).toBe(2);
    });

    it('purgeLegacyDraftKeysOnce limpia claves antiguas sin tocar claves v1', () => {
        localStorage.setItem('preproposal_form_draft', '{}');
        localStorage.setItem('edit_group_form_draft_abc', '{}');
        writeDraft('user-A', 'preproposal:new', { data: { titulo: 'OK' }, label: 'OK' });

        purgeLegacyDraftKeysOnce();

        expect(localStorage.getItem('preproposal_form_draft')).toBeNull();
        expect(localStorage.getItem('edit_group_form_draft_abc')).toBeNull();
        expect(readDraft('user-A', 'preproposal:new')?.data).toEqual({ titulo: 'OK' });
    });

    it('stableEqual compara objetos sin importar orden de claves y arrays anidados', () => {
        expect(stableEqual({ a: 1, b: [2, { c: 3 }] }, { b: [2, { c: 3 }], a: 1 })).toBe(true);
        expect(stableEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
        expect(stableEqual({ a: 1, b: [2, 3] }, { a: 1, b: [3, 2] })).toBe(false);
    });
});
