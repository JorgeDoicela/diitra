import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getSignatureProfile, updateSignatureProfile } from '../../../services/signaturesService';
import type { UserSignatureProfileDto } from '../../../services/signaturesService';
import { useAuth } from '../../../api/AuthContext';

export type SignatureMode = 'auto' | 'upload' | 'draw';
export type EditableTipoSello = 'solo_firma' | 'solo_sello' | 'sello_y_firma' | 'completo';

const toTitleCase = (str: string): string =>
    str.toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

export interface SignatureProfileState {
    profile: UserSignatureProfileDto | null;
    loading: boolean;
    saving: boolean;
    message: { text: string; type: 'success' | 'error' } | null;
    isEditing: boolean;
    cargo: string;
    departamento: string;
    tipoSello: EditableTipoSello;
    canUseOfficialStamp: boolean;
    firmaImagenB64: string | undefined;
    firmaAutoB64: string | undefined;
    firmaUploadB64: string | undefined;
    firmaDrawB64: string | undefined;
    activeMode: SignatureMode;
    autoText: string;
    selectedFont: string;
    setIsEditing: (v: boolean) => void;
    setCargo: (v: string) => void;
    setDepartamento: (v: string) => void;
    setTipoSello: (v: EditableTipoSello) => void;
    setAutoText: (v: string) => void;
    setSelectedFont: (v: string) => void;
    setMessage: (v: { text: string; type: 'success' | 'error' } | null) => void;
    cancelEdit: () => void;
    executeSaveProfile: () => Promise<void>;
    toTitleCase: (str: string) => string;
    selectMode: (mode: SignatureMode) => void;
    updateFirmaAuto: (b64: string | undefined) => void;
    updateFirmaUpload: (b64: string | undefined) => void;
    updateFirmaDraw: (b64: string | undefined) => void;
}

export function useSignatureProfile(): SignatureProfileState {
    const { user, isAdmin, isSuperAdmin } = useAuth();
    const canUseOfficialStamp = isAdmin || isSuperAdmin;
    const [searchParams] = useSearchParams();

    const [profile, setProfile] = useState<UserSignatureProfileDto | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [isEditing, setIsEditing] = useState(
        () => searchParams.get('editFirma') === 'true' || window.location.hash === '#perfil-firma'
    );
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
    const [cargo, setCargo] = useState('');
    const [departamento, setDepartamento] = useState('');
    const [tipoSello, setTipoSello] = useState<EditableTipoSello>(
        canUseOfficialStamp ? 'sello_y_firma' : 'solo_firma'
    );
    const [firmaImagenB64, setFirmaImagenB64] = useState<string | undefined>(undefined);
    const [firmaAutoB64, setFirmaAutoB64] = useState<string | undefined>(undefined);
    const [firmaUploadB64, setFirmaUploadB64] = useState<string | undefined>(undefined);
    const [firmaDrawB64, setFirmaDrawB64] = useState<string | undefined>(undefined);
    const [activeMode, setActiveMode] = useState<SignatureMode>('auto');
    const [autoText, setAutoText] = useState('');
    const [selectedFont, setSelectedFont] = useState('Caveat');

    const resolveTipoSello = useCallback((raw?: string): EditableTipoSello => {
        if (raw === 'solo_sello' || raw === 'sello_sin_firma') {
            return canUseOfficialStamp ? 'solo_sello' : 'solo_firma';
        }
        if (raw === 'sello_y_firma' || raw === 'sello_institucional' || raw === 'sello_vectorial' || raw === 'sello_oficial') {
            return canUseOfficialStamp ? 'sello_y_firma' : 'solo_firma';
        }
        if (raw === 'solo_firma') return 'solo_firma';
        return 'completo';
    }, [canUseOfficialStamp]);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                setLoading(true);
                const data = await getSignatureProfile();
                if (!active) return;
                setProfile(data);
                setCargo(data.cargo || '');
                setDepartamento(data.departamento || '');
                setTipoSello(resolveTipoSello(data.tipoSello || data.tipo_sello));
                const img = data.firmaImagenB64 || data.firma_imagen_b64;
                setFirmaImagenB64(img);
                setFirmaUploadB64(img);
                setFirmaDrawB64(img);
                setAutoText(toTitleCase(user?.nombre_completo || ''));
            } catch (err) {
                console.error('Error al cargar perfil de firma:', err);
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => { active = false; };
    }, [user, resolveTipoSello]);

    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => {
            setMessage(null);
        }, message.type === 'success' ? 4000 : 6000);
        return () => clearTimeout(timer);
    }, [message]);

    useEffect(() => {
        if (searchParams.get('editFirma') === 'true' || window.location.hash === '#perfil-firma') {
            const timer = setTimeout(() => {
                const el = document.getElementById('perfil-firma');
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [searchParams]);

    const cancelEdit = () => {
        setIsEditing(false);
        setMessage(null);
        setCargo(profile?.cargo || '');
        setDepartamento(profile?.departamento || '');
        setTipoSello(resolveTipoSello(profile?.tipoSello || profile?.tipo_sello));
        const img = profile?.firmaImagenB64 || profile?.firma_imagen_b64;
        setFirmaImagenB64(img);
        setFirmaUploadB64(img);
        setFirmaDrawB64(img);
        setActiveMode('auto');
    };

    const selectMode = (mode: SignatureMode) => {
        if (mode === activeMode) return;
        setActiveMode(mode);
        if (mode === 'auto') setFirmaImagenB64(firmaAutoB64);
        if (mode === 'upload') setFirmaImagenB64(firmaUploadB64);
        if (mode === 'draw') setFirmaImagenB64(firmaDrawB64);
    };

    const updateFirmaAuto = useCallback((b64: string | undefined) => {
        setFirmaAutoB64(b64);
        setFirmaImagenB64(b64);
    }, []);

    const updateFirmaUpload = useCallback((b64: string | undefined) => {
        setFirmaUploadB64(b64);
        setFirmaImagenB64(b64);
    }, []);

    const updateFirmaDraw = useCallback((b64: string | undefined) => {
        setFirmaDrawB64(b64);
        setFirmaImagenB64(b64);
    }, []);

    const executeSaveProfile = async () => {
        if (firmaImagenB64 && firmaImagenB64.length > 307200) {
            setMessage({
                text: 'La imagen de firma optimizada excede el tamaño máximo permitido de 300 KB. Intente de nuevo recortando un área menor o usando trazos más compactos.',
                type: 'error',
            });
            return;
        }

        try {
            setSaving(true);
            setMessage(null);
            const updated = await updateSignatureProfile({
                cargo: cargo.trim() || undefined,
                departamento: departamento.trim() || undefined,
                firmaImagenB64,
                tipoSello,
            });
            setProfile(updated);
            setIsEditing(false);
            setMessage({ text: 'Perfil de firma institucional guardado con éxito.', type: 'success' });
        } catch (err: unknown) {
            const apiError = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
            setMessage({ text: apiError || 'No se pudo guardar el perfil de firma.', type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    return {
        profile, loading, saving, message, isEditing,
        cargo, departamento, tipoSello, canUseOfficialStamp,
        firmaImagenB64, firmaAutoB64, firmaUploadB64, firmaDrawB64,
        activeMode, autoText, selectedFont,
        setIsEditing, setCargo, setDepartamento, setTipoSello,
        setAutoText, setSelectedFont, setMessage,
        cancelEdit, executeSaveProfile, toTitleCase,
        selectMode, updateFirmaAuto, updateFirmaUpload, updateFirmaDraw,
    };
}
