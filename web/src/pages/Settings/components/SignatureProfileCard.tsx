import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, PenLine, ShieldCheck, CheckCircle2, AlertCircle, Check, Loader2 } from 'lucide-react';
import { useSignatureProfile } from './useSignatureProfile';
import { useImageCropper } from './useImageCropper';
import { useAuth } from '../../../api/AuthContext';
import { AutoSignatureTab } from './AutoSignatureTab';
import { UploadSignatureTab } from './UploadSignatureTab';
import { DrawSignatureTab } from './DrawSignatureTab';
import { DocumentStampPreview } from './DocumentStampPreview';
import type { TipoSelloPresentacion } from '../../../services/signaturesService';
import './SignatureProfileCard.css';

function getInstrumentLabel(tipo?: TipoSelloPresentacion): string {
    if (tipo === 'solo_sello') return 'Solo Sello Oficial';
    if (tipo === 'solo_firma') return 'Solo Firma Personal';
    if (tipo === 'sello_y_firma' || tipo === 'sello_institucional') return 'Firma y Sello Oficial';
    return 'Sello Criptográfico Completo (QR)';
}

function getPreviewMode(tipo?: TipoSelloPresentacion): TipoSelloPresentacion {
    if (tipo === 'solo_sello') return 'solo_sello';
    if (tipo === 'solo_firma') return 'solo_firma';
    if (tipo === 'sello_y_firma' || tipo === 'sello_institucional') return 'sello_y_firma';
    return 'completo';
}

export const SignatureProfileCard: React.FC = () => {
    const { user, isDocente } = useAuth();
    const sig = useSignatureProfile();
    const cropper = useImageCropper();
    const [showConfirmModal, setShowConfirmModal] = useState(false);

    const userName = user?.nombre_completo || sig.autoText || 'Docente Investigador';
    const userCi = user?.id_referencia || '17XXXXXXXX';
    const requiresPersonalSignature = sig.tipoSello !== 'solo_sello' || isDocente;
    const activeTipoSello = sig.profile?.tipoSello ?? sig.profile?.tipo_sello;
    const activeFirmaImg = sig.profile?.firmaImagenB64 ?? sig.profile?.firma_imagen_b64 ?? sig.firmaImagenB64;

    const handleSaveProfile = (e: React.FormEvent) => {
        e.preventDefault();
        if (!sig.cargo.trim()) {
            sig.setMessage({ text: 'Por favor, ingrese su Cargo Institucional.', type: 'error' });
            return;
        }
        if (!sig.departamento.trim()) {
            sig.setMessage({ text: 'Por favor, ingrese su Departamento o Unidad Académica.', type: 'error' });
            return;
        }
        if (!sig.firmaImagenB64 && requiresPersonalSignature) {
            sig.setMessage({
                text: sig.tipoSello === 'solo_sello' && isDocente
                    ? 'Como también posee rol Docente Investigador, debe registrar su firma personal para sus proyectos.'
                    : 'Por favor, establezca su firma digital.',
                type: 'error',
            });
            return;
        }
        setShowConfirmModal(true);
    };

    const handleConfirmSave = async () => {
        setShowConfirmModal(false);
        await sig.executeSaveProfile();
    };

    if (sig.loading) {
        return (
            <div className="bento-card static p-6 flex justify-center py-12">
                <Loader2 className="animate-spin text-brand" size={24} />
            </div>
        );
    }

    return (
        <div className="signature-profile-container bento-card static p-6 space-y-6 font-sans" id="perfil-firma">
            {/* Cabecera de la Sección — Idéntica a las demás tarjetas de SettingsPage */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-text-main">
                        Firma Digital Institucional
                    </h2>
                    {sig.profile?.esConfigurado && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                            <span className="w-1.5 h-1.5 rounded-full bg-success" />
                            <span>Perfil Activo</span>
                        </span>
                    )}
                </div>
                {!sig.isEditing && sig.profile?.esConfigurado && (
                    <button
                        type="button"
                        onClick={() => sig.setIsEditing(true)}
                        className="btn-vercel-secondary text-xs inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                    >
                        <PenLine size={13} className="text-brand" />
                        <span>Editar Perfil</span>
                    </button>
                )}
            </div>

            {sig.message && (
                <div className={`p-3 rounded-lg border bg-surface text-xs flex items-center gap-2.5 ${sig.message.type === 'error'
                    ? 'border-error text-error'
                    : 'border-success text-success'
                    }`}>
                    {sig.message.type === 'error' ? <AlertCircle size={15} className="shrink-0" /> : <CheckCircle2 size={15} className="shrink-0" />}
                    <span>{sig.message.text}</span>
                </div>
            )}

            {/* ── VISTA VACÍA (NO CONFIGURADO) ─────────────────────────── */}
            {!sig.isEditing && !sig.profile?.esConfigurado && (
                <div
                    onClick={() => sig.setIsEditing(true)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sig.setIsEditing(true); } }}
                    className="p-8 text-center border border-dashed border-border-thin rounded-xl hover:border-brand transition-colors cursor-pointer space-y-3"
                >
                    <ShieldCheck size={28} className="mx-auto text-text-dim opacity-50" />
                    <div>
                        <h4 className="text-sm font-semibold text-text-main">Firma digital no configurada</h4>
                        <p className="text-xs text-text-dim max-w-md mx-auto mt-1 leading-relaxed">
                            Para firmar protocolos de investigación, informes de avance, informes finales y actas oficiales, configure su trazo y cargo institucional.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); sig.setIsEditing(true); }}
                        className="btn-vercel-primary text-xs inline-flex items-center gap-1.5"
                    >
                        <PenLine size={13} />
                        <span>Configurar Firma Ahora</span>
                    </button>
                </div>
            )}

            {/* ── VISTA DE DETALLE (READ-ONLY) ─────────────────────────── */}
            {!sig.isEditing && sig.profile?.esConfigurado && (
                <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-center">
                    <dl className="space-y-3.5 text-xs">
                        <div className="flex flex-col gap-0.5">
                            <dt className="text-[10px] font-semibold uppercase tracking-wider text-text-dim">
                                Cargo Institucional
                            </dt>
                            <dd className="text-xs font-semibold text-text-main">
                                {sig.profile?.cargo || 'Docente Investigador'}
                            </dd>
                        </div>
                        <div className="flex flex-col gap-0.5">
                            <dt className="text-[10px] font-semibold uppercase tracking-wider text-text-dim">
                                Departamento / Área
                            </dt>
                            <dd className="text-xs font-semibold text-text-main">
                                {sig.profile?.departamento || 'DIITRA · ISTPET'}
                            </dd>
                        </div>
                        <div className="flex flex-col gap-0.5">
                            <dt className="text-[10px] font-semibold uppercase tracking-wider text-text-dim">
                                Instrumento Registrado
                            </dt>
                            <dd className="text-xs font-semibold text-text-main">
                                {getInstrumentLabel(activeTipoSello)}
                            </dd>
                        </div>
                    </dl>

                    <div className="w-full flex items-center justify-center">
                        <DocumentStampPreview
                            nombreFirmante={userName}
                            cargo={sig.profile?.cargo || 'Docente Investigador'}
                            departamento={sig.profile?.departamento || ''}
                            cedula={userCi}
                            firmaImagenB64={activeFirmaImg}
                            tipoPresentacion={getPreviewMode(activeTipoSello)}
                            firmadoEn={sig.profile?.actualizadoEn ? `${new Date(sig.profile.actualizadoEn).toLocaleDateString('es-EC')} UTC` : undefined}
                        />
                    </div>
                </div>
            )}

            {/* ── FORMULARIO DE EDICIÓN ─────────────────────────────────── */}
            {sig.isEditing && (
                <form onSubmit={handleSaveProfile} className="space-y-6">
                    {/* Datos institucionales comunes a los tres modos */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label htmlFor="sig-cargo" className="text-xs font-medium text-text-main block">
                                Cargo institucional <span className="text-error">*</span>
                            </label>
                            <input
                                id="sig-cargo"
                                type="text"
                                value={sig.cargo}
                                onChange={(e) => sig.setCargo(e.target.value)}
                                placeholder="Ej. Docente Investigador"
                                className="w-full h-10 bg-surface border border-border-thin rounded-lg px-3.5 text-sm text-text-main placeholder:text-text-dim/60 focus:outline-none focus:border-text-main transition-colors"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label htmlFor="sig-dept" className="text-xs font-medium text-text-main block">
                                Departamento / Carrera <span className="text-error">*</span>
                            </label>
                            <input
                                id="sig-dept"
                                type="text"
                                value={sig.departamento}
                                onChange={(e) => sig.setDepartamento(e.target.value)}
                                placeholder="Ej. Desarrollo de Software"
                                className="w-full h-10 bg-surface border border-border-thin rounded-lg px-3.5 text-sm text-text-main placeholder:text-text-dim/60 focus:outline-none focus:border-text-main transition-colors"
                            />
                        </div>
                    </div>

                    {/* Selector de modo alineado a la izquierda */}
                    <div className="flex items-center gap-6 border-b border-border-thin" role="tablist" aria-label="Modo de creación de firma">
                        {([
                            { id: 'auto', label: 'Automática' },
                            { id: 'upload', label: 'Subir imagen' },
                            { id: 'draw', label: 'Dibujar' },
                        ] as const).map((tab) => {
                            const isActive = sig.activeMode === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    onClick={() => sig.selectMode(tab.id)}
                                    className={`pb-2.5 -mb-px text-xs font-medium border-b-2 transition-colors cursor-pointer ${isActive
                                        ? 'border-brand text-brand font-semibold'
                                        : 'border-transparent text-text-dim hover:text-text-main'
                                        }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* Workspace del modo activo */}
                    <div className="pt-1">
                        {sig.activeMode === 'auto' && (
                            <AutoSignatureTab
                                autoText={sig.autoText}
                                selectedFont={sig.selectedFont}
                                firmaImagenB64={sig.firmaImagenB64}
                                onAutoTextChange={sig.setAutoText}
                                onFontChange={sig.setSelectedFont}
                                onSignatureGenerated={sig.updateFirmaAuto}
                            />
                        )}
                        {sig.activeMode === 'upload' && (
                            <UploadSignatureTab
                                {...cropper}
                                firmaImagenB64={sig.firmaImagenB64}
                                onSuccess={sig.updateFirmaUpload}
                                onError={(msg) => sig.setMessage({ text: msg, type: 'error' })}
                            />
                        )}
                        {sig.activeMode === 'draw' && (
                            <DrawSignatureTab
                                firmaDrawB64={sig.firmaDrawB64}
                                onSignatureChange={sig.updateFirmaDraw}
                            />
                        )}
                    </div>

                    {/* Selector de Estilo de Firma */}
                    <div className="space-y-2.5 pt-2">
                        <label className="text-[10px] font-semibold uppercase tracking-wider text-text-dim block">
                            Estilo de Firma y Estampado en Documentos
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {sig.canUseOfficialStamp && (
                                <div
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => sig.setTipoSello('sello_y_firma')}
                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sig.setTipoSello('sello_y_firma'); } }}
                                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 bg-surface ${sig.tipoSello === 'sello_y_firma'
                                        ? 'border-brand ring-1 ring-brand'
                                        : 'border-border-thin hover:border-border-hover'
                                        }`}
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs sm:text-sm font-semibold text-text-main block">
                                                Firma y Sello Oficial (Los dos)
                                            </span>
                                            <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${sig.tipoSello === 'sello_y_firma'
                                                ? 'bg-brand border-brand text-white'
                                                : 'border-border-thin bg-bg-deep text-transparent'
                                                }`}>
                                                <Check size={10} strokeWidth={3} />
                                            </div>
                                        </div>
                                        <span className="text-xs text-text-dim block leading-relaxed">
                                            Sello circular oficial del ISTPET con su rúbrica manuscrita superpuesta en el centro.
                                        </span>
                                    </div>
                                </div>
                            )}

                            <div
                                role="button"
                                tabIndex={0}
                                onClick={() => sig.setTipoSello('solo_firma')}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sig.setTipoSello('solo_firma'); } }}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 bg-surface ${sig.tipoSello === 'solo_firma'
                                    ? 'border-brand ring-1 ring-brand'
                                    : 'border-border-thin hover:border-border-hover'
                                    }`}
                            >
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs sm:text-sm font-semibold text-text-main block">
                                            Solo Firma Personal
                                        </span>
                                        <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${sig.tipoSello === 'solo_firma'
                                            ? 'bg-brand border-brand text-white'
                                            : 'border-border-thin bg-bg-deep text-transparent'
                                            }`}>
                                            <Check size={10} strokeWidth={3} />
                                        </div>
                                    </div>
                                    <span className="text-xs text-text-dim block leading-relaxed">
                                        Únicamente su trazo manuscrito personal o firma escaneada sobre la línea documental.
                                    </span>
                                </div>
                            </div>

                            {sig.canUseOfficialStamp && (
                                <div
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => sig.setTipoSello('solo_sello')}
                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sig.setTipoSello('solo_sello'); } }}
                                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 bg-surface ${sig.tipoSello === 'solo_sello'
                                        ? 'border-brand ring-1 ring-brand'
                                        : 'border-border-thin hover:border-border-hover'
                                        }`}
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs sm:text-sm font-semibold text-text-main block">
                                                Solo Sello Oficial
                                            </span>
                                            <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${sig.tipoSello === 'solo_sello'
                                                ? 'bg-brand border-brand text-white'
                                                : 'border-border-thin bg-bg-deep text-transparent'
                                                }`}>
                                                <Check size={10} strokeWidth={3} />
                                            </div>
                                        </div>
                                        <span className="text-xs text-text-dim block leading-relaxed">
                                            Únicamente el sello circular oficial vectorial del ISTPET (sin rúbrica personal).
                                        </span>
                                    </div>
                                </div>
                            )}

                            <div
                                role="button"
                                tabIndex={0}
                                onClick={() => sig.setTipoSello('completo')}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sig.setTipoSello('completo'); } }}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 bg-surface ${sig.tipoSello === 'completo'
                                    ? 'border-brand ring-1 ring-brand'
                                    : 'border-border-thin hover:border-border-hover'
                                    }`}
                            >
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs sm:text-sm font-semibold text-text-main block">
                                            Sello Criptográfico QR
                                        </span>
                                        <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${sig.tipoSello === 'completo'
                                            ? 'bg-brand border-brand text-white'
                                            : 'border-border-thin bg-bg-deep text-transparent'
                                            }`}>
                                            <Check size={10} strokeWidth={3} />
                                        </div>
                                    </div>
                                    <span className="text-xs text-text-dim block leading-relaxed">
                                        Bloque institucional DIITRA con cabecera corporativa, metadatos y código QR de auditoría.
                                    </span>
                                </div>
                            </div>
                        </div>

                        {!sig.canUseOfficialStamp && (
                            <p className="text-xs text-text-dim pt-1">
                                El sello circular oficial institucional está habilitado únicamente para Administración DIITRA y autoridades.
                            </p>
                        )}
                        {sig.canUseOfficialStamp && isDocente && (
                            <p className="text-xs text-text-dim pt-1">
                                El sello circular oficial se aplicará en avales administrativos o de aprobación; al firmar sus proyectos como investigador se estampará su firma personal.
                            </p>
                        )}
                    </div>

                    {/* Previsualización en Tiempo Real del Sello Institucional */}
                    <div className="pt-2">
                        <DocumentStampPreview
                            nombreFirmante={sig.autoText || userName}
                            cargo={sig.cargo.trim() || 'Docente Investigador'}
                            departamento={sig.departamento.trim()}
                            cedula={userCi}
                            firmaImagenB64={sig.firmaImagenB64}
                            tipoPresentacion={sig.tipoSello}
                        />
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={sig.cancelEdit}
                            className="btn-vercel-secondary text-xs"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={sig.saving || (requiresPersonalSignature && !sig.firmaImagenB64)}
                            className="btn-vercel-primary text-xs"
                        >
                            {sig.saving ? 'Guardando...' : 'Guardar y Activar Firma'}
                        </button>
                    </div>
                </form>
            )}

            {/* Precarga de tipografías cursivas */}
            <div style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', height: 0, overflow: 'hidden' }}>
                {['Caveat', 'Dancing Script', 'Sacramento', 'Alex Brush', 'Great Vibes', 'Pinyon Script', 'Mrs Saint Delafield'].map(f => (
                    <span key={f} style={{ fontFamily: f }}>preload</span>
                ))}
            </div>

            {/* ── MODAL CENTRADO DE CONFIRMACIÓN ─────────────────────────────────── */}
            {showConfirmModal && createPortal(
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 animate-fade-in">
                    <div
                        className="absolute inset-0 cursor-pointer"
                        onClick={() => setShowConfirmModal(false)}
                        aria-hidden="true"
                    />

                    <div
                        className="relative w-full max-w-xl max-h-[90vh] bg-surface border border-border-thin rounded-xl flex flex-col z-10 animate-scale-up shadow-2xl overflow-hidden font-sans"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-border-thin bg-surface">
                            <div>
                                <h2 className="text-sm font-semibold text-text-main tracking-tight">
                                    Confirmar Firma y Sello Institucional
                                </h2>
                                <p className="text-xs text-text-dim mt-0.5">
                                    Verifique el estampado oficial para protocolos, informes y actas de DIITRA
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                className="p-1.5 rounded-lg text-text-dim hover:text-text-main hover:bg-surface-hover transition-colors cursor-pointer"
                                aria-label="Cerrar diálogo de confirmación"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 bg-surface text-left custom-scrollbar">
                            <DocumentStampPreview
                                nombreFirmante={sig.autoText || userName}
                                cargo={sig.cargo.trim()}
                                departamento={sig.departamento.trim()}
                                cedula={userCi}
                                firmaImagenB64={sig.firmaImagenB64}
                                tipoPresentacion={sig.tipoSello}
                            />
                        </div>

                        <div className="px-6 py-4 border-t border-border-thin bg-surface flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                className="btn-vercel-secondary text-xs"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmSave}
                                className="btn-vercel-primary text-xs"
                            >
                                Confirmar y Activar
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};
