import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from '../../api/axios_config';
import { documentPortfolioService } from '../documentPortfolioService';
import { documentWorkflowService } from '../documentWorkflowService';

vi.mock('../../api/axios_config', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
    },
}));

describe('documentPortfolioService & documentWorkflowService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('mapea correctamente el portafolio en snake_case desde el backend', async () => {
        (api.get as any).mockResolvedValueOnce({
            data: {
                entity_uuid: 'proj-1',
                entity_type: 'Proyecto',
                scope_type: 'PROYECTO',
                plantillas_disponibles: [
                    {
                        code: 'INFORME_AVANCE',
                        name: 'Informe de Avance',
                        scope_type: 'PROYECTO',
                        cardinality: 'MULTIPLE',
                        version: 20,
                        requires_signature: true,
                        has_inheritance: false,
                    },
                ],
                documentos: [
                    {
                        uuid: 'inst-1',
                        template_code: 'INFORME_AVANCE',
                        template_name: 'Informe de Avance',
                        scope_type: 'PROYECTO',
                        cardinality: 'MULTIPLE',
                        sequence_number: 2,
                        workflow_state: 'EnRevision',
                        state: 2,
                        content_version: 3,
                        firmas_completadas: 1,
                        firmas_requeridas: 2,
                        has_parent_update: true,
                        parent_template_code: 'PROTOCOLO_INVESTIGACION',
                        parent_instance_uuid: 'parent-1',
                        updated_at: '2026-12-18T10:00:00Z',
                    },
                ],
            },
        });

        const portfolio = await documentPortfolioService.getPortfolio('proj-1', 'PROYECTO');
        expect(portfolio.plantillasDisponibles).toHaveLength(1);
        expect(portfolio.plantillasDisponibles[0].cardinality).toBe('MULTIPLE');
        expect(portfolio.documentos).toHaveLength(1);
        expect(portfolio.documentos[0].sequenceNumber).toBe(2);
        expect(portfolio.documentos[0].hasParentUpdate).toBe(true);
        expect(portfolio.documentos[0].firmasCompletadas).toBe(1);
    });

    it('mapea capabilities y transiciones del workflow declarativo', async () => {
        (api.get as any).mockResolvedValueOnce({
            data: {
                instance_uuid: 'inst-1',
                template_code: 'FICHA_NUEVA',
                workflow_state: 'Borrador',
                document_state: 1,
                can_edit: true,
                can_sign: true,
                suggested_signer_role: 'Coordinador de Investigación',
                firmas_completadas: 0,
                firmas_requeridas: 2,
                pending_observations_count: 1,
                available_transitions: [
                    {
                        action: 'ENVIAR_REVISION',
                        label: 'Enviar a Revisión',
                        target_state: 'EnRevision',
                        requires_motivo: false,
                    },
                ],
            },
        });

        const caps = await documentWorkflowService.getCapabilities('inst-1');
        expect(caps.suggestedSignerRole).toBe('Coordinador de Investigación');
        expect(caps.firmasRequeridas).toBe(2);
        expect(caps.pendingObservationsCount).toBe(1);
        expect(caps.availableTransitions[0].targetState).toBe('EnRevision');
    });
});
