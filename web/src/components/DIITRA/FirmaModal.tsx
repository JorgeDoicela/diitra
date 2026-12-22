import React, { useEffect, useState } from 'react';
import { getSignatureProfile, signDocumentWithDiitra } from '../../services/signaturesService';
import type { UserSignatureProfileDto } from '../../services/signaturesService';
import { DocumentStampPreview } from '../../pages/Settings/components/DocumentStampPreview';
import { useAuth } from '../../api/AuthContext';
import './FirmaModal.css';

interface FirmaModalProps {
    documentoUuid: string;
    rolFirmante: string;
    onSuccess: (code: string) => void;
    onClose: () => void;
}

export const FirmaModal: React.FC<FirmaModalProps> = ({
    documentoUuid,
    rolFirmante,
    onSuccess,
    onClose,
}) => {
    const { user } = useAuth();
    const [profile, setProfile] = useState<UserSignatureProfileDto | null>(null);
    const [loadingProfile, setLoadingProfile] = useState(true);
    const [signing, setSigning] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        const loadProfile = async () => {
            try {
                setLoadingProfile(true);
                const data = await getSignatureProfile();
                if (active) setProfile(data);
            } catch (err) {
                console.error('Error al cargar perfil de firma:', err);
                if (active) setError('No se pudo verificar su perfil de firma institucional.');
            } finally {
                if (active) setLoadingProfile(false);
            }
        };
        loadProfile();
        return () => { active = false; };
    }, []);

    const handleSign = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            setSigning(true);
            setError(null);
            const result = await signDocumentWithDiitra({
                documentoUuid,
                rolFirmante,
            });
            onSuccess(result.firmaCode ?? result.firma_code ?? '');
        } catch (err: unknown) {
            const apiError = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
            setError(apiError || 'Error al estampar la firma institucional.');
        } finally {
            setSigning(false);
        }
    };

    const isConfigured = Boolean(profile?.esConfigurado ?? profile?.es_configurado);
    const tipoPresentacion = profile?.tipoSello ?? profile?.tipo_sello ?? 'completo';
    const firmaImg = profile?.firmaImagenB64 ?? profile?.firma_imagen_b64;

    return (
        <div className="firma-modal-overlay">
            <div className="firma-modal-content">
                <div className="firma-modal-header">
                    <h3>Firmar Documento Oficial</h3>
                    <button type="button" onClick={onClose} className="btn-close-modal" aria-label="Cerrar">×</button>
                </div>

                {loadingProfile ? (
                    <div className="firma-modal-loading">
                        <div className="spinner" />
                        <p>Verificando credenciales de firma...</p>
                    </div>
                ) : !isConfigured ? (
                    <div className="firma-modal-body no-profile">
                        <div className="sig-warning-icon" />
                        <h4>Perfil de firma incompleto</h4>
                        <p>No ha configurado su cargo o su trazo de firma manuscrita. Debe hacerlo en la sección de configuración de perfil antes de firmar.</p>
                        <div className="firma-modal-actions">
                            <button type="button" onClick={onClose} className="btn-vercel-secondary text-xs">Cancelar</button>
                            <a href="/configuracion?editFirma=true#perfil-firma" className="btn-vercel-primary text-xs text-center-link">
                                Ir a Configuración
                            </a>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleSign} className="firma-modal-body">
                        <p className="firma-info-text">
                            Usted está aplicando su <strong>Firma Digital Institucional</strong> como <strong>{profile?.cargo || rolFirmante}</strong> en este documento.
                        </p>

                        <div className="firma-preview-wrapper">
                            <span className="preview-label">Estampado a aplicar:</span>
                            <DocumentStampPreview
                                nombreFirmante={user?.nombre_completo || 'Docente Investigador'}
                                cargo={profile?.cargo || rolFirmante}
                                departamento={profile?.departamento || ''}
                                cedula={user?.id_referencia || ''}
                                firmaImagenB64={firmaImg}
                                tipoPresentacion={tipoPresentacion}
                            />
                        </div>

                        {error && (
                            <div className="p-3 rounded-lg border border-error bg-surface text-error text-xs font-sans">
                                {error}
                            </div>
                        )}

                        <div className="firma-modal-actions">
                            <button
                                type="button"
                                onClick={onClose}
                                className="btn-vercel-secondary text-xs"
                                disabled={signing}
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                className="btn-vercel-primary text-xs"
                                disabled={signing}
                            >
                                {signing ? 'Firmando y Estampando...' : 'Confirmar y Firmar'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};
