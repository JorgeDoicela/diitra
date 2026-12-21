import React, { useEffect, useState } from 'react';
import { getDocumentSignatures } from '../../services/signaturesService';
import type { SignatureRecordDto } from '../../services/signaturesService';

interface SignatureBlockProps {
    documentoUuid: string;
    refreshTrigger?: number;
}

export const SignatureBlock: React.FC<SignatureBlockProps> = ({
    documentoUuid,
    refreshTrigger = 0,
}) => {
    const [signatures, setSignatures] = useState<SignatureRecordDto[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        getDocumentSignatures(documentoUuid)
            .then(data => {
                if (active) setSignatures(Array.isArray(data) ? data : []);
            })
            .catch(err => {
                console.error('Error al cargar firmas del documento:', err);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [documentoUuid, refreshTrigger]);

    if (loading) {
        return (
            <div className="flex items-center gap-2 text-xs text-text-dim py-3 font-sans">
                <span className="w-3.5 h-3.5 border-2 border-brand border-t-transparent rounded-full animate-spin" />
                <span>Cargando registro de firmas...</span>
            </div>
        );
    }

    if (signatures.length === 0) {
        return null;
    }

    return (
        <div className="flex flex-col gap-3 w-full font-sans">
            <h4 className="text-[10px] font-semibold uppercase tracking-wider text-text-dim">
                Firmas del Documento ({signatures.length})
            </h4>
            <div className="bento-card static p-0 divide-y divide-border-thin overflow-hidden">
                {signatures.map((sig, idx) => {
                    const idFirma = sig.idFirma ?? sig.id_firma;
                    const firmanteNombre = sig.firmanteNombre ?? sig.firmante_nombre ?? sig.firmanteId ?? sig.firmante_id ?? 'Firmante';
                    const firmanteRol = sig.firmanteRol ?? sig.firmante_rol ?? 'Firmante';
                    const fechaFirma = sig.fechaFirma ?? sig.fecha_firma;
                    const firmaCode = sig.firmaCode ?? sig.firma_code ?? '';
                    const estado = sig.estado ?? 1;
                    const motivoRevocacion = sig.motivoRevocacion ?? sig.motivo_revocacion;
                    const isRevocada = sig.esValida === false || sig.es_valida === false || estado === 2 || Boolean(sig.revocadaEn || sig.revocada_en);

                    return (
                        <div
                            key={idFirma ?? firmaCode ?? idx}
                            className="p-4 flex flex-col gap-2.5"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs sm:text-sm font-semibold text-text-main">
                                    {firmanteNombre}
                                </span>
                                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${isRevocada ? 'text-warning' : 'text-success'}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${isRevocada ? 'bg-warning' : 'bg-success'}`} />
                                    {isRevocada ? 'Firma Revocada (Por Subsanar)' : 'Firma Válida'}
                                </span>
                            </div>

                            <div className="flex flex-col gap-1.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-text-dim">Rol</span>
                                    <span className="text-text-main font-medium">{firmanteRol}</span>
                                </div>
                                {fechaFirma && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-text-dim">Fecha</span>
                                        <span className="text-text-main font-medium tabular-nums">
                                            {new Date(fechaFirma).toLocaleString('es-EC')}
                                        </span>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-text-dim">Código</span>
                                    <span className="font-mono text-xs text-text-main">{firmaCode}</span>
                                </div>
                                {isRevocada && motivoRevocacion && (
                                    <div className="mt-1 flex flex-col gap-1 text-xs">
                                        <span className="text-error font-semibold">Motivo de Anulación:</span>
                                        <span className="text-error">{motivoRevocacion}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
