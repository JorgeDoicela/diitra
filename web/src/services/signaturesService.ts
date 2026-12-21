import api from '../api/axios_config';

// ─────────────────────────────────────────────────────────────
//  Tipos
// ─────────────────────────────────────────────────────────────

export type TipoSelloPresentacion = 'solo_firma' | 'solo_sello' | 'sello_y_firma' | 'sello_institucional' | 'completo';

export interface UserSignatureProfileDto {
    idUsuario?: number;
    id_usuario?: number;
    esConfigurado?: boolean;
    es_configurado?: boolean;
    firmaImagenB64?: string;
    firma_imagen_b64?: string;
    iniciales?: string;
    cargo?: string;
    departamento?: string;
    tipoSello?: TipoSelloPresentacion;
    tipo_sello?: TipoSelloPresentacion;
    actualizadoEn?: string;
    actualizado_en?: string;
}

export interface UpdateSignatureProfileDto {
    firmaImagenB64?: string;
    iniciales?: string;
    cargo?: string;
    departamento?: string;
    tipoSello?: TipoSelloPresentacion;
}

export interface SignDocumentDto {
    documentoUuid: string;
    password?: string;
    rolFirmante?: string;
}

export interface SignatureResultDto {
    message: string;
    firmaCode: string;
    firma_code?: string;
    docHash: string;
    doc_hash?: string;
    firmadoEn: string;
    firmado_en?: string;
    verificationUrl: string;
    verification_url?: string;
}

export interface SignatureRecordDto {
    idFirma?: number;
    id_firma?: number;
    firmaCode?: string;
    firma_code?: string;
    firmanteNombre?: string;
    firmante_nombre?: string;
    firmanteId?: string;
    firmante_id?: string;
    firmanteRol?: string;
    firmante_rol?: string;
    fechaFirma?: string;
    fecha_firma?: string;
    estado?: number; // 1=Valid, 2=Revoked
    esValida?: boolean;
    es_valida?: boolean;
    docHash?: string;
    doc_hash?: string;
    motivoRevocacion?: string;
    motivo_revocacion?: string;
    revocadaEn?: string;
    revocada_en?: string;
}

export interface SignatureVerificationDto {
    esValida: boolean;
    firmaCode: string;
    firmanteNombre: string;
    firmanteRol: string;
    documentoUuid: string;
    fechaFirma: string;
    docHash: string;
    mensajeEstado: string;
}

export interface RevokeSignatureDto {
    firmaCode: string;
    motivoRevocacion: string;
}

function normalizeTipoSello(rawTipo?: string): TipoSelloPresentacion {
    if (rawTipo === 'solo_sello' || rawTipo === 'sello_sin_firma') {
        return 'solo_sello';
    }
    if (
        rawTipo === 'sello_y_firma' ||
        rawTipo === 'sello_institucional' ||
        rawTipo === 'sello_vectorial' ||
        rawTipo === 'sello_oficial'
    ) {
        return 'sello_y_firma';
    }
    if (rawTipo === 'solo_firma') {
        return 'solo_firma';
    }
    return 'completo';
}

function normalizeProfileResponse(
    raw: Record<string, unknown>,
    fallbackTipo?: TipoSelloPresentacion,
    fallbackImg?: string,
    fallbackConfigured = false
): UserSignatureProfileDto {
    const rawTipo = (raw.tipo_sello as string | undefined) ?? (raw.tipoSello as string | undefined) ?? fallbackTipo;
    const tipo = normalizeTipoSello(rawTipo);
    const img = (raw.firma_imagen_b64 as string | undefined) ?? (raw.firmaImagenB64 as string | undefined) ?? fallbackImg;
    const conf = Boolean(raw.es_configurado ?? raw.esConfigurado ?? fallbackConfigured);
    const actualizado = (raw.actualizado_en as string | undefined) ?? (raw.actualizadoEn as string | undefined);
    const idUsuario = (raw.id_usuario as number | undefined) ?? (raw.idUsuario as number | undefined);

    return {
        ...(raw as UserSignatureProfileDto),
        idUsuario,
        id_usuario: idUsuario,
        tipoSello: tipo,
        tipo_sello: tipo,
        firmaImagenB64: img,
        firma_imagen_b64: img,
        esConfigurado: conf,
        es_configurado: conf,
        actualizadoEn: actualizado,
        actualizado_en: actualizado,
    };
}

// ─────────────────────────────────────────────────────────────
//  Llamadas API
// ─────────────────────────────────────────────────────────────

export const getSignatureProfile = (): Promise<UserSignatureProfileDto> =>
    api.get<Record<string, unknown>>('/signatures/profile').then(r =>
        normalizeProfileResponse(r.data ?? {})
    );

export const updateSignatureProfile = (dto: UpdateSignatureProfileDto): Promise<UserSignatureProfileDto> => {
    const payload = {
        cargo: dto.cargo,
        departamento: dto.departamento,
        iniciales: dto.iniciales,
        firma_imagen_b64: dto.firmaImagenB64,
        tipo_sello: dto.tipoSello,
        tipoSello: dto.tipoSello,
    };
    return api.put<Record<string, unknown>>('/signatures/profile', payload).then(r =>
        normalizeProfileResponse(r.data ?? {}, dto.tipoSello, dto.firmaImagenB64, true)
    );
};

function normalizeSignatureResult(raw: Record<string, unknown>): SignatureResultDto {
    const firmaCode = (raw.firma_code as string | undefined) ?? (raw.firmaCode as string | undefined) ?? '';
    const docHash = (raw.doc_hash as string | undefined) ?? (raw.docHash as string | undefined) ?? '';
    const firmadoEn = (raw.firmado_en as string | undefined) ?? (raw.firmadoEn as string | undefined) ?? '';
    const verificationUrl = (raw.verification_url as string | undefined) ?? (raw.verificationUrl as string | undefined) ?? '';
    const message = (raw.message as string | undefined) ?? '';

    return {
        message,
        firmaCode,
        firma_code: firmaCode,
        docHash,
        doc_hash: docHash,
        firmadoEn,
        firmado_en: firmadoEn,
        verificationUrl,
        verification_url: verificationUrl,
    };
}

export const signDocumentWithDiitra = (dto: SignDocumentDto): Promise<SignatureResultDto> => {
    const payload = {
        documento_uuid: dto.documentoUuid,
        password: dto.password,
        rol_firmante: dto.rolFirmante,
    };
    return api.post<Record<string, unknown>>('/signatures/sign', payload).then(r =>
        normalizeSignatureResult(r.data ?? {})
    );
};

export const getDocumentSignatures = (documentUuid: string): Promise<SignatureRecordDto[]> =>
    api.get<SignatureRecordDto[]>(`/signatures/document/${documentUuid}`).then(r => r.data);

export const verifySignaturePublic = (firmaCode: string): Promise<SignatureVerificationDto> =>
    api.get<Record<string, unknown>>(`/signatures/verify/${firmaCode}`).then(r => {
        const d = r.data ?? {};
        return {
            esValida: Boolean(d.es_valida ?? d.esValida),
            firmaCode: (d.firma_code as string | undefined) ?? (d.firmaCode as string | undefined) ?? firmaCode,
            firmanteNombre: (d.firmante_nombre as string | undefined) ?? (d.firmanteNombre as string | undefined) ?? '',
            firmanteRol: (d.firmante_rol as string | undefined) ?? (d.firmanteRol as string | undefined) ?? '',
            documentoUuid: (d.documento_uuid as string | undefined) ?? (d.documentoUuid as string | undefined) ?? '',
            fechaFirma: (d.fecha_firma as string | undefined) ?? (d.fechaFirma as string | undefined) ?? '',
            docHash: (d.doc_hash as string | undefined) ?? (d.docHash as string | undefined) ?? '',
            mensajeEstado: (d.mensaje_estado as string | undefined) ?? (d.mensajeEstado as string | undefined) ?? '',
        };
    });

export const revokeSignature = (dto: RevokeSignatureDto): Promise<{ message: string }> => {
    const payload = {
        firma_code: dto.firmaCode,
        motivo_revocacion: dto.motivoRevocacion,
    };
    return api.post<{ message: string }>('/signatures/revoke', payload).then(r => r.data);
};

export const signDocumentWithP12 = (formData: FormData): Promise<SignatureResultDto> =>
    api.post<Record<string, unknown>>('/signatures/sign-p12', formData, {
        headers: { 'Content-Type': undefined },
        transformRequest: [(data, headers) => {
            if (data instanceof FormData && headers) {
                delete headers['Content-Type'];
            }
            return data;
        }],
    }).then(r => normalizeSignatureResult(r.data ?? {}));
