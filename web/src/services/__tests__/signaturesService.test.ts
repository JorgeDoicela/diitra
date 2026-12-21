import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();

vi.mock('../../api/axios_config', () => ({
    default: {
        get: (...args: unknown[]) => mockGet(...args),
        post: (...args: unknown[]) => mockPost(...args),
        put: (...args: unknown[]) => mockPut(...args),
    },
}));

import {
    getSignatureProfile,
    updateSignatureProfile,
    signDocumentWithDiitra,
    revokeSignature,
    verifySignaturePublic,
} from '../signaturesService';

describe('signaturesService — contratos snake_case y normalización dual', () => {
    beforeEach(() => {
        mockGet.mockReset();
        mockPost.mockReset();
        mockPut.mockReset();
    });

    it('normaliza perfil de firma recibido en snake_case incluyendo tipo_sello', async () => {
        mockGet.mockResolvedValue({
            data: {
                id_usuario: 7,
                es_configurado: true,
                firma_imagen_b64: 'data:image/png;base64,AAA',
                cargo: 'Administrador DIITRA',
                departamento: 'Investigación',
                tipo_sello: 'sello_institucional',
            },
        });

        const profile = await getSignatureProfile();

        expect(profile.idUsuario).toBe(7);
        expect(profile.esConfigurado).toBe(true);
        expect(profile.tipoSello).toBe('sello_y_firma');
        expect(profile.firmaImagenB64).toBe('data:image/png;base64,AAA');
    });

    it('envía signDocumentWithDiitra en snake_case y normaliza la respuesta', async () => {
        mockPost.mockResolvedValue({
            data: {
                message: 'ok',
                firma_code: 'DFRM-2026-ABC12345',
                doc_hash: 'sha256-hash',
                firmado_en: '2026-06-15T12:00:00Z',
                verification_url: 'https://diitra.istpet.edu.ec/verificacion/DFRM-2026-ABC12345',
            },
        });

        const res = await signDocumentWithDiitra({
            documentoUuid: 'doc-uuid-1',
            rolFirmante: 'Director de Proyecto',
        });

        expect(mockPost).toHaveBeenCalledWith('/signatures/sign', {
            documento_uuid: 'doc-uuid-1',
            password: undefined,
            rol_firmante: 'Director de Proyecto',
        });
        expect(res.firmaCode).toBe('DFRM-2026-ABC12345');
        expect(res.docHash).toBe('sha256-hash');
    });

    it('envía revokeSignature y updateSignatureProfile en snake_case', async () => {
        mockPost.mockResolvedValue({ data: { message: 'Firma revocada correctamente.' } });
        mockPut.mockResolvedValue({
            data: {
                es_configurado: true,
                tipo_sello: 'solo_firma',
                firma_imagen_b64: 'data:image/png;base64,BBB',
            },
        });

        await revokeSignature({
            firmaCode: 'DFRM-2026-XYZ',
            motivoRevocacion: 'Corrección de versión',
        });
        expect(mockPost).toHaveBeenCalledWith('/signatures/revoke', {
            firma_code: 'DFRM-2026-XYZ',
            motivo_revocacion: 'Corrección de versión',
        });

        const updated = await updateSignatureProfile({
            cargo: 'Docente',
            departamento: 'Software',
            firmaImagenB64: 'data:image/png;base64,BBB',
            tipoSello: 'solo_firma',
        });
        expect(mockPut).toHaveBeenCalledWith('/signatures/profile', expect.objectContaining({
            firma_imagen_b64: 'data:image/png;base64,BBB',
            tipo_sello: 'solo_firma',
        }));
        expect(updated.tipoSello).toBe('solo_firma');
    });

    it('normaliza verifySignaturePublic desde snake_case', async () => {
        mockGet.mockResolvedValue({
            data: {
                es_valida: true,
                firma_code: 'DFRM-2026-9999',
                firmante_nombre: 'Docente Ejemplo',
                firmante_rol: 'Director de Proyecto',
                documento_uuid: 'doc-1',
                fecha_firma: '2026-06-15T12:00:00Z',
                doc_hash: 'abc',
                mensaje_estado: 'Firma válida',
            },
        });

        const res = await verifySignaturePublic('DFRM-2026-9999');
        expect(res.esValida).toBe(true);
        expect(res.firmanteNombre).toBe('Docente Ejemplo');
        expect(res.firmaCode).toBe('DFRM-2026-9999');
    });
});
