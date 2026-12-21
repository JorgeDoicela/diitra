import { describe, it, expect } from 'vitest';
import {
    resolveProjectCollaborationProfile,
    resolveCollaborationChatVisibility,
    hasConversationalChatMessages,
    isAuditCommentContent,
} from '../collaborationPolicy';

describe('collaborationPolicy', () => {
    describe('resolveProjectCollaborationProfile', () => {
        it('detects solo author when there is 0 or 1 active researcher and no group', () => {
            expect(resolveProjectCollaborationProfile(null)).toEqual({
                isCollaborative: false,
                hasMultipleResearchers: false,
                hasResearchGroup: false,
                activeResearchersCount: 0,
            });

            expect(
                resolveProjectCollaborationProfile({
                    Investigadores: [{ Nombre: 'Autor Uno', Activo: true }],
                    GrupoInvestigacionTipo: 'NO',
                })
            ).toEqual({
                isCollaborative: false,
                hasMultipleResearchers: false,
                hasResearchGroup: false,
                activeResearchersCount: 1,
            });
        });

        it('ignores inactive researchers when counting active team members', () => {
            const result = resolveProjectCollaborationProfile({
                Investigadores: [
                    { Nombre: 'Autor Uno', Activo: true },
                    { Nombre: 'Ex Miembro', Activo: false },
                ],
                GrupoInvestigacionTipo: 'NO',
            });
            expect(result.isCollaborative).toBe(false);
            expect(result.activeResearchersCount).toBe(1);
        });

        it('detects collaborative team with multiple active researchers (camelCase and snake_case)', () => {
            const result = resolveProjectCollaborationProfile({
                investigadores: [
                    { nombre: 'Docente A', activo: true },
                    { nombre: 'Docente B' },
                ],
            });
            expect(result.isCollaborative).toBe(true);
            expect(result.hasMultipleResearchers).toBe(true);
            expect(result.activeResearchersCount).toBe(2);
        });

        it('detects research group via GrupoInvestigacionTipo, TieneGrupoInvestigacion or UUID', () => {
            expect(
                resolveProjectCollaborationProfile({ GrupoInvestigacionTipo: 'SI' }).hasResearchGroup
            ).toBe(true);
            expect(
                resolveProjectCollaborationProfile({ tiene_grupo_investigacion: true }).hasResearchGroup
            ).toBe(true);
            expect(
                resolveProjectCollaborationProfile({ grupo_investigacion_uuid: 'grp-123' }).hasResearchGroup
            ).toBe(true);
            expect(
                resolveProjectCollaborationProfile({
                    GrupoInvestigacionTipo: 'NO',
                    GrupoInvestigacionUuid: 'stale-uuid',
                }).hasResearchGroup
            ).toBe(false);
        });
    });

    describe('hasConversationalChatMessages', () => {
        it('ignores structured audit correction comments and detects real chat messages', () => {
            expect(isAuditCommentContent('[Antecedentes] (Observado): Faltan citas APA')).toBe(true);
            expect(
                hasConversationalChatMessages([
                    { contenido: '[Antecedentes] (Observado): Faltan citas APA' },
                ])
            ).toBe(false);
            expect(
                hasConversationalChatMessages([
                    { contenido: '[Antecedentes] (Observado): Faltan citas APA' },
                    { contenido: 'Hola, por favor revisa el presupuesto.' },
                ])
            ).toBe(true);
        });
    });

    describe('resolveCollaborationChatVisibility', () => {
        it('hides chat tab for solo researcher without group or chat messages', () => {
            const result = resolveCollaborationChatVisibility({
                isAdmin: false,
                formData: {
                    Investigadores: [{ Nombre: 'Investigador Único', Activo: true }],
                    GrupoInvestigacionTipo: 'NO',
                },
                hasExistingChatMessages: false,
            });

            expect(result.visible).toBe(false);
            expect(result.reason).toBe('solo_author');
        });

        it('shows chat tab for admin even when the researcher is solo', () => {
            const result = resolveCollaborationChatVisibility({
                isAdmin: true,
                formData: {
                    Investigadores: [{ Nombre: 'Investigador Único', Activo: true }],
                    GrupoInvestigacionTipo: 'NO',
                },
                hasExistingChatMessages: false,
            });

            expect(result.visible).toBe(true);
            expect(result.reason).toBe('admin_direct_channel');
            expect(result.isCollaborative).toBe(false);
        });

        it('shows chat tab for solo researcher when admin has sent a conversational message', () => {
            const result = resolveCollaborationChatVisibility({
                isAdmin: false,
                formData: {
                    Investigadores: [{ Nombre: 'Investigador Único', Activo: true }],
                    GrupoInvestigacionTipo: 'NO',
                },
                hasExistingChatMessages: true,
            });

            expect(result.visible).toBe(true);
            expect(result.reason).toBe('admin_messages_present');
        });

        it('shows chat tab for team or research group members', () => {
            const teamResult = resolveCollaborationChatVisibility({
                isAdmin: false,
                formData: {
                    Investigadores: [{ Nombre: 'A' }, { Nombre: 'B' }],
                },
            });
            expect(teamResult.visible).toBe(true);
            expect(teamResult.reason).toBe('team_or_group');

            const groupResult = resolveCollaborationChatVisibility({
                isAdmin: false,
                formData: {
                    Investigadores: [{ Nombre: 'A' }],
                    GrupoInvestigacionTipo: 'SI',
                },
            });
            expect(groupResult.visible).toBe(true);
            expect(groupResult.reason).toBe('team_or_group');
        });
    });
});
