import { useState, useEffect, useMemo, useCallback } from 'react';
import { Award, Link, BookOpen, Fingerprint, Save, RefreshCw, ChevronRight, GraduationCap } from 'lucide-react';
import api from '../../../api/axios_config';
import { useConfirm } from '../../../api/ConfirmContext';
import { useFormDraft, DraftBanner, stableEqual } from '../../../core/drafts';
import { formatNombre } from '../../../utils/textFormat';

interface UserProfileModalProps {
    user: {
        id_profesor: string;
        nombre_completo: string;
        user_uuid: string;
        type?: string;
        carrera?: string;
        nivel?: string;
        es_graduado?: boolean;
        email?: string;
        firma_habilitada?: boolean;
    };
    onClose: () => void;
    onDraftCleared?: () => void;
    restoreDraftOnOpen?: boolean;
}

const UserProfileModal = ({ user, onClose, onDraftCleared, restoreDraftOnOpen = false }: UserProfileModalProps) => {
    const confirm = useConfirm();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [metadata, setMetadata] = useState({
        orcid_id: '',
        scopus_id: '',
        google_scholar_url: '',
        research_gate_url: '',
        especialidad: '',
        grado_academico_maximo: '',
        nombre: '',
        email: ''
    });

    const [officialMetadata, setOfficialMetadata] = useState<typeof metadata | null>(null);

    const normalizeMetadata = useCallback((raw: any) => ({
        orcid_id: typeof raw?.orcid_id === 'string' ? raw.orcid_id : '',
        scopus_id: typeof raw?.scopus_id === 'string' ? raw.scopus_id : '',
        google_scholar_url: typeof raw?.google_scholar_url === 'string' ? raw.google_scholar_url : '',
        research_gate_url: typeof raw?.research_gate_url === 'string' ? raw.research_gate_url : '',
        especialidad: typeof raw?.especialidad === 'string' ? raw.especialidad : '',
        grado_academico_maximo: typeof raw?.grado_academico_maximo === 'string' ? raw.grado_academico_maximo : '',
        nombre: typeof raw?.nombre === 'string' ? raw.nombre : '',
        email: typeof raw?.email === 'string' ? raw.email : '',
    }), []);

    useEffect(() => {
        if (user.user_uuid && user.type !== 'ESTUDIANTE') {
            fetchMetadata();
        }
    }, [user.user_uuid, user.type]);

    const fetchMetadata = async () => {
        setLoading(true);
        try {
            const response = await api.get(`/Admin/metadata/${user.user_uuid}`);
            const normalized = normalizeMetadata(response.data);
            setOfficialMetadata(normalized);
            setMetadata(normalized);
        } catch (error) {
            console.error('Error fetching metadata:', error);
        } finally {
            setLoading(false);
        }
    };

    const baseline = useMemo(
        () => officialMetadata ?? normalizeMetadata(null),
        [officialMetadata, normalizeMetadata]
    );

    const handleRestoreProfile = useCallback(
        (restored: typeof metadata) => {
            setMetadata(normalizeMetadata(restored));
        },
        [normalizeMetadata]
    );

    const profileDraft = useFormDraft({
        draftId: user.user_uuid ? `user-profile:edit:${user.user_uuid}` : null,
        data: metadata,
        baseline,
        enabled: user.type !== 'ESTUDIANTE' && !loading && officialMetadata !== null,
        mode: 'prompt',
        restoreOnOpen: restoreDraftOnOpen,
        actionType: 'edit',
        entityId: user.user_uuid,
        getLabel: () => user.nombre_completo,
        onRestore: handleRestoreProfile,
        onReset: () => setMetadata(baseline),
    });
    const { clear: clearStoredDraft, discard: discardStoredDraft } = profileDraft;

    const clearDraft = () => {
        clearStoredDraft();
        if (onDraftCleared) {
            onDraftCleared();
        }
    };

    const handleCloseModal = async () => {
        const hasChanges = officialMetadata !== null && !stableEqual(metadata, officialMetadata);
        if (hasChanges) {
            if (await confirm({
                title: "Salir del Formulario",
                message: "Tienes cambios sin guardar. Si sales y descartas, se perderán las modificaciones locales.",
                confirmText: "Salir y descartar",
                cancelText: "Permanecer",
                variant: "warning"
            })) {
                clearDraft();
                onClose();
            }
        } else {
            onClose();
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            await api.put(`/Admin/metadata/${user.user_uuid}`, metadata);
            clearDraft();
            onClose();
        } catch (error: any) {
            console.error('Error saving metadata:', error);
            const msg = error.response?.data?.message || 'Ocurrió un error inesperado al actualizar el perfil.';
            alert(msg);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[9999] flex justify-end">
            <div 
                className="absolute inset-0 bg-bg-deep/90 backdrop-blur-sm cursor-pointer animate-fade-in"
                onClick={handleCloseModal}
            />
            <div className="relative w-full max-w-xl h-full bg-surface border-l border-border-thin flex flex-col z-10 animate-fade-up overflow-hidden">
                <div className="modal-header">
                    <div className="flex items-center gap-3">
                        <div className="icon-circle icon-circle-brand">
                            {user.type === 'ESTUDIANTE' ? <GraduationCap size={20} /> : <Award size={20} />}
                        </div>
                        <div>
                            <h3 className="text-lg font-semibold text-text-main tracking-tight">{formatNombre(user.nombre_completo)}</h3>
                            <p className="section-label text-text-dim">
                                {user.type === 'ESTUDIANTE' ? 'Ficha del Estudiante - ISTPET' : 'Perfil del Investigador - CACES/SENESCYT'}
                            </p>
                        </div>
                    </div>
                    <button onClick={handleCloseModal} className="text-text-dim hover:text-text-main p-2 transition-colors">
                        <ChevronRight size={20} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    <DraftBanner
                        draft={profileDraft}
                        variant="inline"
                        contextText="en este perfil"
                        onDiscard={() => {
                            discardStoredDraft();
                            onDraftCleared?.();
                        }}
                        className="mb-6"
                    />

                    {user.type === 'ESTUDIANTE' ? (
                        <div className="space-y-6 animate-fade-in">
                            <div className="bento-card static p-4 space-y-3">
                                <label className="section-label text-text-main flex items-center gap-1.5">
                                    <GraduationCap size={14} className="text-brand" /> Registro Académico Oficial (SIGAFI)
                                </label>
                                <div className="divider-vercel !my-0" />
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="section-label text-text-dim mb-1">Cédula / Identificación</p>
                                        <p className="text-sm font-bold text-text-main font-mono">{user.id_profesor || 'No registrada'}</p>
                                    </div>
                                    <div>
                                        <p className="section-label text-text-dim mb-1">Correo Institucional</p>
                                        <p className="text-sm font-bold text-text-main break-all">{user.email || 'No registrado'}</p>
                                    </div>
                                    {user.carrera && (
                                        <div className="col-span-2">
                                            <p className="section-label text-text-dim mb-1">Carrera / Tecnología</p>
                                            <p className="text-sm font-bold text-text-main">{user.carrera}</p>
                                        </div>
                                    )}
                                    {user.nivel && (
                                        <div>
                                            <p className="section-label text-text-dim mb-1">Nivel Cursado</p>
                                            <p className="text-sm font-bold text-text-main">{user.nivel}</p>
                                        </div>
                                    )}
                                    <div>
                                        <p className="section-label text-text-dim mb-1">Estado Académico</p>
                                        <span className={`badge-vercel ${user.es_graduado ? 'badge-vercel-warning' : 'badge-vercel-success'}`}>
                                            {user.es_graduado ? 'Graduado' : 'Estudiante Regular'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="bento-card static p-4 space-y-3">
                                <label className="section-label text-text-main flex items-center gap-1.5">
                                    <Fingerprint size={14} className="text-brand" /> Firma Institucional
                                </label>
                                <div className="divider-vercel !my-0" />
                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-text-dim">Estado de Firma</span>
                                    <span className={`badge-vercel ${user.firma_habilitada ? 'badge-vercel-success' : 'badge-vercel-neutral'}`}>
                                        {user.firma_habilitada ? 'Firma Configurada' : 'Sin Firma Registrada'}
                                    </span>
                                </div>
                            </div>

                            <div className="p-4 rounded-xl border border-brand/20 bg-brand/[0.02] space-y-2">
                                <h4 className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                                    <Award size={14} className="text-brand" />
                                    Criterio Normativo CACES / SENESCYT
                                </h4>
                                <p className="text-xs text-text-dim leading-relaxed">
                                    De acuerdo con la normativa técnica del Consejo de Aseguramiento de la Calidad de la Educación Superior (CACES) y SENESCYT, la producción científica indexada (ORCID, Scopus, Google Scholar, ResearchGate) y grados de cuarto nivel aplican a la evaluación y categorización de la planta docente e investigadora. La información del estudiante se gestiona y sincroniza de forma centralizada con el sistema académico institucional (SIGAFI).
                                </p>
                            </div>
                        </div>
                    ) : loading ? (
                        <div className="py-20 flex flex-col items-center justify-center gap-4">
                            <RefreshCw className="animate-spin text-brand" size={24} />
                            <p className="section-label text-text-dim">Cargando perfiles externos...</p>
                        </div>
                    ) : (
                        <>
                            {user.type === 'EXTERNO' && (
                                <section className="grid grid-cols-2 gap-4 border border-border-thin bg-surface-hover/20 p-4 rounded-xl mb-6 animate-fade-in">
                                    <div className="space-y-1.5 col-span-2">
                                        <label className="section-label text-text-dim">Nombre Completo</label>
                                        <input 
                                            type="text" 
                                            value={metadata.nombre || ''}
                                            onChange={(e) => setMetadata({...metadata, nombre: e.target.value})}
                                            className="input-vercel"
                                            placeholder="Nombres y Apellidos"
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5 col-span-2">
                                        <label className="section-label text-text-dim">Correo Electrónico</label>
                                        <input 
                                            type="email" 
                                            value={metadata.email || ''}
                                            onChange={(e) => setMetadata({...metadata, email: e.target.value})}
                                            className="input-vercel"
                                            placeholder="correo@ejemplo.com"
                                            required
                                        />
                                    </div>
                                </section>
                            )}

                            <section className="grid grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="section-label text-text-dim">
                                        <Award size={12} /> ORCID ID
                                    </label>
                                    <input 
                                        type="text" 
                                        value={metadata.orcid_id || ''}
                                        onChange={(e) => setMetadata({...metadata, orcid_id: e.target.value})}
                                        className="input-vercel !font-mono"
                                        placeholder="0000-0000-0000-0000"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="section-label text-text-dim">
                                        <BookOpen size={12} /> Scopus ID
                                    </label>
                                    <input 
                                        type="text" 
                                        value={metadata.scopus_id || ''}
                                        onChange={(e) => setMetadata({...metadata, scopus_id: e.target.value})}
                                        className="input-vercel !font-mono"
                                        placeholder="572189..."
                                    />
                                </div>
                            </section>

                            <section className="space-y-4">
                                <div className="space-y-2">
                                    <label className="section-label text-text-dim">
                                        <Link size={12} /> Google Scholar Profile
                                    </label>
                                    <input 
                                        type="text" 
                                        value={metadata.google_scholar_url || ''}
                                        onChange={(e) => setMetadata({...metadata, google_scholar_url: e.target.value})}
                                        className="input-vercel"
                                        placeholder="https://scholar.google.com/citations?user=..."
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="section-label text-text-dim">
                                        <Link size={12} /> ResearchGate Profile
                                    </label>
                                    <input 
                                        type="text" 
                                        value={metadata.research_gate_url || ''}
                                        onChange={(e) => setMetadata({...metadata, research_gate_url: e.target.value})}
                                        className="input-vercel"
                                        placeholder="https://www.researchgate.net/profile/..."
                                    />
                                </div>
                            </section>

                            <div className="divider-vercel" />

                            <section className="grid grid-cols-2 gap-6">
                                <div className="space-y-2 col-span-2">
                                    <label className="section-label text-text-dim">
                                        <Award size={12} /> Especialidad / Área de Conocimiento
                                    </label>
                                    <textarea 
                                        rows={2}
                                        value={metadata.especialidad || ''}
                                        onChange={(e) => setMetadata({...metadata, especialidad: e.target.value})}
                                        className="input-vercel resize-none"
                                        placeholder="Ej: Inteligencia Artificial aplicada a la Educación..."
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="section-label text-text-dim">Máximo Grado Académico</label>
                                    <select 
                                        value={metadata.grado_academico_maximo || ''}
                                        onChange={(e) => setMetadata({...metadata, grado_academico_maximo: e.target.value})}
                                        className="input-vercel"
                                    >
                                        <option value="">Seleccione...</option>
                                        <option value="PHD">Doctorado (PhD)</option>
                                        <option value="MAESTRIA">Maestría</option>
                                        <option value="ESPECIALIDAD">Especialidad Médica</option>
                                        <option value="TERCER_NIVEL">Tercer Nivel / Grado</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="section-label text-text-dim">
                                        <Fingerprint size={12} /> Firma Electrónica
                                    </label>
                                    <div className="bento-card static p-3 text-[10px] font-bold text-text-dim uppercase tracking-widest flex items-center justify-between">
                                        <span>Estado del Certificado</span>
                                        <span className="text-error">No Cargado</span>
                                    </div>
                                </div>
                            </section>
                        </>
                    )}
                </div>

                <div className="modal-footer">
                    <button onClick={handleCloseModal} className="btn-vercel-secondary">
                        {user.type === 'ESTUDIANTE' ? 'Cerrar' : 'Cancelar'}
                    </button>
                    {user.type !== 'ESTUDIANTE' && (
                        <button 
                            onClick={handleSave}
                            disabled={saving || loading}
                            className="btn-vercel-primary flex items-center gap-2"
                        >
                            {saving ? <RefreshCw className="animate-spin" size={14} /> : <Save size={14} />}
                            {saving ? 'Guardando...' : 'Actualizar Perfil'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default UserProfileModal;