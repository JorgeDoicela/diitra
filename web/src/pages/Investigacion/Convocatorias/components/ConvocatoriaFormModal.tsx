import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Save, FileText, Pencil, Plus, Trash2, Loader2, Check, ArrowRight } from 'lucide-react';
import { GeistSelect } from '../../../../components/Common/GeistSelect';
import { GeistDatePicker } from '../../../../components/Common/GeistDatePicker';
import { useAuth } from '../../../../api/AuthContext';
import { DraftBanner, type UseFormDraftResult } from '../../../../core/drafts';
import { toDisplayDate, toISODate } from '../../../../utils/dateFormat';
import type { Periodo, Catalogo, Convocatoria } from '../types';

const extractYear = (dateStr?: string) => {
    if (!dateStr) return '';
    const iso = toISODate(dateStr);
    return iso ? iso.split('-')[0] : '';
};

interface FormData {
    codigo_convocatoria: string;
    titulo: string;
    id_periodo: string;
    anio: string;
    id_tipo_convocatoria: number | undefined;
    tipos_convocatoria_ids: number[];
    fecha_apertura: string;
    fecha_cierre: string;
}

interface FormFieldErrors {
    codigo_convocatoria?: string;
    anio?: string;
}

interface ConvocatoriaFormModalProps {
    showModal: boolean;
    isEditing: boolean;
    editingEstado?: Convocatoria['estado'];
    returnToPublish?: boolean;
    formData: FormData;
    setFormData: React.Dispatch<React.SetStateAction<FormData>>;
    formFieldErrors: FormFieldErrors;
    setFormFieldErrors: React.Dispatch<React.SetStateAction<FormFieldErrors>>;
    periodos: Periodo[];
    tiposConv: Catalogo[];
    isDraftRestored: boolean;
    convocatoriaDraft?: UseFormDraftResult;
    onDiscardDraft: () => void;
    handleCloseModal: () => void;
    handleSave: (e: React.FormEvent, options?: { openPublishAfterSave?: boolean }) => void;
    onCreateTipo?: (nombre: string) => Promise<Catalogo | null>;
    onUpdateTipo?: (id: number, nombre: string) => Promise<Catalogo | null>;
    onDeleteTipo?: (id: number) => Promise<boolean>;
}

export const ConvocatoriaFormModal = ({
    showModal,
    isEditing,
    editingEstado,
    returnToPublish = false,
    formData,
    setFormData,
    formFieldErrors,
    setFormFieldErrors,
    periodos,
    tiposConv,
    isDraftRestored,
    convocatoriaDraft,
    onDiscardDraft,
    handleCloseModal,
    handleSave,
    onCreateTipo,
    onUpdateTipo,
    onDeleteTipo
}: ConvocatoriaFormModalProps) => {
    const { isAdmin, isSuperAdmin } = useAuth();
    const canManageTipos = (isAdmin || isSuperAdmin) && Boolean(onCreateTipo && onDeleteTipo);
    const [isManagingTipos, setIsManagingTipos] = useState(false);
    const [newTipoName, setNewTipoName] = useState('');
    const [isSavingTipo, setIsSavingTipo] = useState(false);
    const [editingTipoId, setEditingTipoId] = useState<number | null>(null);
    const submitIntentRef = useRef<'save' | 'publish'>('publish');
    const canOfferPublishOnSave = !isEditing || editingEstado === 'Borrador';
    const [editingTipoName, setEditingTipoName] = useState('');
    const [isUpdatingTipo, setIsUpdatingTipo] = useState(false);
    const [deletingTipoId, setDeletingTipoId] = useState<number | null>(null);
    const [tiposPopoverPos, setTiposPopoverPos] = useState<{ top: number; left: number; width: number } | null>(null);
    const tiposContainerRef = useRef<HTMLDivElement>(null);
    const tiposPopoverRef = useRef<HTMLDivElement>(null);

    const closeTiposPopover = () => {
        setIsManagingTipos(false);
        setTiposPopoverPos(null);
        setEditingTipoId(null);
        setEditingTipoName('');
    };

    useLayoutEffect(() => {
        if (!isManagingTipos) {
            return;
        }

        const updatePosition = () => {
            if (!tiposContainerRef.current) return;
            const rect = tiposContainerRef.current.getBoundingClientRect();
            const width = Math.min(Math.max(rect.width, 624), window.innerWidth - 24);
            const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
            const top = Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 460));
            setTiposPopoverPos({
                top,
                left,
                width
            });
        };

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (
                !target ||
                tiposContainerRef.current?.contains(target) ||
                tiposPopoverRef.current?.contains(target) ||
                target.closest('[data-toast-container="true"]') ||
                target.closest('[data-confirm-modal="true"]')
            ) {
                return;
            }
            closeTiposPopover();
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !document.querySelector('[data-confirm-modal="true"]')) {
                closeTiposPopover();
            }
        };

        updatePosition();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);

        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isManagingTipos]);

    if (!showModal) return null;

    const handleAddTipo = async () => {
        if (!onCreateTipo || isSavingTipo) return;
        const clean = newTipoName.trim();
        if (!clean) return;
        setIsSavingTipo(true);
        const created = await onCreateTipo(clean);
        if (created) {
            setNewTipoName('');
        }
        setIsSavingTipo(false);
    };

    const handleRemoveTipo = async (id: number) => {
        if (!onDeleteTipo || deletingTipoId !== null) return;
        setDeletingTipoId(id);
        const deleted = await onDeleteTipo(id);
        if (deleted && editingTipoId === id) {
            setEditingTipoId(null);
            setEditingTipoName('');
        }
        setDeletingTipoId(null);
    };

    const handleStartEditTipo = (tipo: Catalogo) => {
        setEditingTipoId(tipo.id);
        setEditingTipoName(tipo.nombre);
    };

    const handleCancelEditTipo = () => {
        setEditingTipoId(null);
        setEditingTipoName('');
    };

    const handleSaveEditTipo = async () => {
        if (!onUpdateTipo || editingTipoId === null || isUpdatingTipo) return;
        const clean = editingTipoName.trim();
        if (!clean) return;
        const currentTipo = tiposConv.find(t => t.id === editingTipoId);
        if (currentTipo && currentTipo.nombre.trim() === clean) {
            setEditingTipoId(null);
            setEditingTipoName('');
            return;
        }
        setIsUpdatingTipo(true);
        const updated = await onUpdateTipo(editingTipoId, clean);
        if (updated) {
            setEditingTipoId(null);
            setEditingTipoName('');
        }
        setIsUpdatingTipo(false);
    };

    const handleDiscardDraftAction = () => {
        onDiscardDraft();
    };

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex justify-end">
            <div
                className="absolute inset-0 bg-bg-deep/90 backdrop-blur-sm cursor-pointer"
                onClick={handleCloseModal}
            />
            <div className="relative w-full max-w-2xl h-full bg-surface border-l border-border-thin flex flex-col z-10 animate-fade-up">
                <div className="modal-header">
                    <div>
                        <h3 className="text-xl font-bold tracking-tighter text-text-main uppercase">
                            {isEditing ? 'Editar Convocatoria' : 'Nueva Convocatoria'}
                        </h3>
                        <p className="text-[10px] text-text-dim font-mono uppercase tracking-widest">Registro de Ciclo de Investigación e Innovación</p>
                    </div>
                    <button onClick={handleCloseModal} className="p-2 text-text-dim hover:text-text-main transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <form
                    onSubmit={(e) => {
                        const openPublish = returnToPublish
                            ? true
                            : canOfferPublishOnSave
                                ? submitIntentRef.current === 'publish'
                                : false;
                        submitIntentRef.current = !isEditing || returnToPublish ? 'publish' : 'save';
                        handleSave(e, { openPublishAfterSave: openPublish });
                    }}
                    className="modal-body space-y-6"
                >
                    {convocatoriaDraft ? (
                        <DraftBanner
                            draft={convocatoriaDraft}
                            variant="inline"
                            contextText="de la convocatoria"
                            className="mb-6"
                        />
                    ) : isDraftRestored ? (
                        <DraftBanner
                            status="restored"
                            variant="inline"
                            onDiscard={handleDiscardDraftAction}
                            className="mb-6"
                        />
                    ) : null}
                    {/* Fila 1: Código Identificador */}
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Código Identificador</label>
                        <input
                            required
                            className="input-vercel"
                            placeholder="EJ: CONV-2026-TEC"
                            value={formData.codigo_convocatoria}
                            onChange={e => {
                                setFormFieldErrors(prev => ({ ...prev, codigo_convocatoria: undefined }));
                                setFormData({ ...formData, codigo_convocatoria: e.target.value });
                            }}
                            data-geist-state={formFieldErrors.codigo_convocatoria ? 'error' : undefined}
                            aria-invalid={!!formFieldErrors.codigo_convocatoria}
                        />
                        {formFieldErrors.codigo_convocatoria && (
                            <p className="text-[10px] text-error ml-1">{formFieldErrors.codigo_convocatoria}</p>
                        )}
                    </div>

                    {/* Fila 2: Título de la Convocatoria */}
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Título de la Convocatoria</label>
                        <input
                            required
                            className="input-vercel"
                            placeholder="Nombre oficial de la convocatoria..."
                            value={formData.titulo}
                            onChange={e => setFormData({ ...formData, titulo: e.target.value })}
                        />
                    </div>

                    {/* Fila 3: Periodo Académico y Tipo de Convocatoria */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <span className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1 block">Periodo Académico (Inicio)</span>
                            <GeistSelect
                                required
                                value={formData.id_periodo}
                                options={periodos.map(p => ({
                                    value: p.id_periodo,
                                    label: p.detalle
                                }))}
                                placeholder="Seleccionar Periodo..."
                                onChange={val => setFormData(prev => ({ ...prev, id_periodo: String(val) }))}
                            />
                        </div>
                        <div ref={tiposContainerRef} className="space-y-2 relative">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5 ml-1">
                                    <span className="text-[10px] font-bold text-text-dim uppercase tracking-widest">Tipo de Convocatoria</span>
                                    {formData.tipos_convocatoria_ids.length > 1 && (
                                        <span className="text-[10px] font-mono font-semibold text-text-dim">
                                            ({formData.tipos_convocatoria_ids.length})
                                        </span>
                                    )}
                                </div>
                                {canManageTipos && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (isManagingTipos) {
                                                closeTiposPopover();
                                            } else {
                                                setIsManagingTipos(true);
                                            }
                                        }}
                                        className={`inline-flex items-center justify-center p-1 rounded transition-colors cursor-pointer ${
                                            isManagingTipos
                                                ? 'text-text-main bg-surface-hover'
                                                : 'text-text-dim hover:text-text-main hover:bg-surface-hover'
                                        }`}
                                        title={isManagingTipos ? 'Cerrar gestión de tipos' : 'Añadir o quitar tipos de convocatoria'}
                                        aria-label="Gestionar tipos de convocatoria"
                                    >
                                        <Pencil size={12} />
                                    </button>
                                )}
                            </div>
                            <GeistSelect
                                multiple
                                required
                                hideMultipleCount
                                values={formData.tipos_convocatoria_ids}
                                options={tiposConv.map(t => ({
                                    value: t.id,
                                    label: t.nombre
                                }))}
                                placeholder="Seleccionar Tipo(s) de Convocatoria..."
                                validationMessage="Selecciona al menos un tipo de convocatoria"
                                onChangeValues={vals => {
                                    const nextIds = vals.map(Number).filter(n => Number.isFinite(n) && n > 0);
                                    setFormData(prev => ({
                                        ...prev,
                                        id_tipo_convocatoria: nextIds[0],
                                        tipos_convocatoria_ids: nextIds
                                    }));
                                }}
                            />
                            {formData.tipos_convocatoria_ids.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                    {formData.tipos_convocatoria_ids.map(tipoId => {
                                        const label = tiposConv.find(t => t.id === tipoId)?.nombre ?? `Tipo #${tipoId}`;
                                        return (
                                            <span
                                                key={tipoId}
                                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-border-thin bg-bg-deep text-[11px] font-medium text-text-main"
                                            >
                                                <span>{label}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFormData(prev => {
                                                            const nextIds = prev.tipos_convocatoria_ids.filter(id => id !== tipoId);
                                                            return {
                                                                ...prev,
                                                                id_tipo_convocatoria: nextIds[0],
                                                                tipos_convocatoria_ids: nextIds
                                                            };
                                                        });
                                                    }}
                                                    className="text-text-dim hover:text-text-main transition-colors cursor-pointer"
                                                    aria-label={`Quitar ${label}`}
                                                >
                                                    <X size={11} />
                                                </button>
                                            </span>
                                        );
                                    })}
                                </div>
                            )}
                            {canManageTipos && isManagingTipos && tiposPopoverPos && createPortal(
                                <div
                                    ref={tiposPopoverRef}
                                    style={{
                                        position: 'fixed',
                                        top: tiposPopoverPos.top,
                                        left: tiposPopoverPos.left,
                                        width: tiposPopoverPos.width,
                                        maxHeight: 'calc(100vh - 24px)'
                                    }}
                                    className="z-[10002] border border-border-thin bg-bg-deep rounded-xl shadow-2xl p-5 space-y-4 flex flex-col animate-fade-in"
                                >
                                    <div className="flex items-center justify-between border-b border-border-thin pb-2">
                                        <span className="text-[10px] font-bold text-text-dim uppercase tracking-widest">
                                            Gestionar Tipos
                                        </span>
                                        <button
                                            type="button"
                                            onClick={closeTiposPopover}
                                            className="p-1 text-text-dim hover:text-text-main rounded hover:bg-surface-hover transition-colors cursor-pointer"
                                            aria-label="Cerrar gestor de tipos"
                                        >
                                            <X size={13} />
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={newTipoName}
                                            onChange={e => setNewTipoName(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    void handleAddTipo();
                                                }
                                            }}
                                            placeholder="Nuevo tipo de convocatoria..."
                                            className="input-vercel !py-2 text-xs flex-1 min-w-0"
                                            disabled={isSavingTipo}
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddTipo}
                                            disabled={isSavingTipo || !newTipoName.trim()}
                                            className="btn-vercel-primary !px-3.5 !py-2 text-xs inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                                            title="Añadir tipo de convocatoria"
                                        >
                                            {isSavingTipo ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                                            <span>Añadir</span>
                                        </button>
                                    </div>
                                    <div className="min-h-[260px] max-h-[min(420px,60vh)] overflow-y-auto custom-scrollbar divide-y divide-border-thin pr-1">
                                        {tiposConv.map(tipo => {
                                            const isRowEditing = editingTipoId === tipo.id;
                                            return (
                                                <div key={tipo.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                                                    {isRowEditing ? (
                                                        <>
                                                            <input
                                                                type="text"
                                                                value={editingTipoName}
                                                                onChange={e => setEditingTipoName(e.target.value)}
                                                                onKeyDown={e => {
                                                                    if (e.key === 'Enter') {
                                                                        e.preventDefault();
                                                                        void handleSaveEditTipo();
                                                                    } else if (e.key === 'Escape') {
                                                                        e.stopPropagation();
                                                                        handleCancelEditTipo();
                                                                    }
                                                                }}
                                                                className="input-vercel !py-1 text-xs flex-1 min-w-0"
                                                                disabled={isUpdatingTipo}
                                                            />
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={handleSaveEditTipo}
                                                                    disabled={isUpdatingTipo || !editingTipoName.trim()}
                                                                    className="p-1.5 text-success hover:bg-surface-hover rounded transition-colors cursor-pointer disabled:opacity-50"
                                                                    title="Guardar cambios"
                                                                    aria-label={`Guardar tipo ${tipo.nombre}`}
                                                                >
                                                                    {isUpdatingTipo ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={handleCancelEditTipo}
                                                                    disabled={isUpdatingTipo}
                                                                    className="p-1.5 text-text-dim hover:text-text-main hover:bg-surface-hover rounded transition-colors cursor-pointer disabled:opacity-50"
                                                                    title="Cancelar edición"
                                                                    aria-label="Cancelar edición de tipo"
                                                                >
                                                                    <X size={13} />
                                                                </button>
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <span className="text-text-main truncate flex-1">{tipo.nombre}</span>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                {onUpdateTipo && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleStartEditTipo(tipo)}
                                                                        disabled={deletingTipoId === tipo.id}
                                                                        className="p-1.5 text-text-dim hover:text-text-main rounded hover:bg-surface-hover transition-colors cursor-pointer disabled:opacity-50"
                                                                        title={`Editar "${tipo.nombre}"`}
                                                                        aria-label={`Editar tipo ${tipo.nombre}`}
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveTipo(tipo.id)}
                                                                    disabled={deletingTipoId === tipo.id}
                                                                    className="p-1.5 text-text-dim hover:text-error rounded hover:bg-surface-hover transition-colors cursor-pointer disabled:opacity-50"
                                                                    title={`Quitar "${tipo.nombre}"`}
                                                                    aria-label={`Quitar tipo ${tipo.nombre}`}
                                                                >
                                                                    {deletingTipoId === tipo.id
                                                                        ? <Loader2 size={12} className="animate-spin" />
                                                                        : <Trash2 size={12} />}
                                                                </button>
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        {tiposConv.length === 0 && (
                                            <p className="text-[11px] text-text-dim py-3 text-center">No hay tipos registrados.</p>
                                        )}
                                    </div>
                                </div>,
                                document.body
                            )}
                        </div>
                    </div>

                    {/* Fila 4: Fecha Apertura y Fecha Cierre */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Fecha Apertura</label>
                            <GeistDatePicker
                                required
                                value={toDisplayDate(formData.fecha_apertura)}
                                placeholder="dd/mm/aaaa"
                                onChange={newVal => {
                                    const isoVal = toISODate(newVal);
                                    const sY = extractYear(newVal);
                                    const cY = extractYear(formData.fecha_cierre);
                                    const newAnio = (sY && cY) ? (sY === cY ? sY : `${sY} - ${cY}`) : (sY || cY || formData.anio);
                                    setFormData(prev => ({ ...prev, fecha_apertura: isoVal, anio: newAnio }));
                                }}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Fecha Cierre</label>
                            <GeistDatePicker
                                required
                                value={toDisplayDate(formData.fecha_cierre)}
                                minDate={toDisplayDate(formData.fecha_apertura) || undefined}
                                placeholder="dd/mm/aaaa"
                                onChange={newVal => {
                                    const isoVal = toISODate(newVal);
                                    const sY = extractYear(formData.fecha_apertura);
                                    const cY = extractYear(newVal);
                                    const newAnio = (sY && cY) ? (sY === cY ? sY : `${sY} - ${cY}`) : (sY || cY || formData.anio);
                                    setFormData(prev => ({ ...prev, fecha_cierre: isoVal, anio: newAnio }));
                                }}
                            />
                        </div>
                    </div>

                    {/* Fila 5: Año Calendario (Auto-calculado según las fechas de arriba) */}
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Año Calendario</label>
                        <input
                            type="text"
                            required
                            className="input-vercel"
                            placeholder="EJ: 2026 o 2026 - 2027"
                            value={formData.anio}
                            onChange={e => {
                                const val = e.target.value;
                                setFormData({ ...formData, anio: val });
                                
                                const anioRegex = /^(?:19|20|21)\d{2}(?:\s*[-/]\s*(?:19|20|21)\d{2})?$/;
                                if (val.trim() && !anioRegex.test(val.trim())) {
                                    setFormFieldErrors(prev => ({ 
                                        ...prev, 
                                        anio: 'Formato inválido. Ejemplos válidos: 2026, 2026 - 2027, 2026/2027.' 
                                    }));
                                } else {
                                    setFormFieldErrors(prev => ({ 
                                        ...prev, 
                                        anio: undefined 
                                    }));
                                }
                            }}
                            data-geist-state={formFieldErrors.anio ? 'error' : undefined}
                            aria-invalid={!!formFieldErrors.anio}
                        />
                        {formFieldErrors.anio && (
                            <p className="text-[10px] text-error ml-1 mt-1">{formFieldErrors.anio}</p>
                        )}
                    </div>

                    <div className="modal-footer flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={handleCloseModal}
                            className="btn-vercel-secondary"
                        >
                            {returnToPublish ? 'Volver a difusión' : 'Cancelar'}
                        </button>

                        {!returnToPublish && canOfferPublishOnSave && (
                            <button
                                type="submit"
                                onClick={() => { submitIntentRef.current = 'save'; }}
                                className="btn-vercel-secondary"
                            >
                                <Save size={14} />
                                {isEditing ? 'Guardar cambios' : 'Guardar borrador'}
                            </button>
                        )}

                        <button
                            type="submit"
                            onClick={() => {
                                submitIntentRef.current = (returnToPublish || canOfferPublishOnSave) ? 'publish' : 'save';
                            }}
                            className="btn-vercel-primary"
                        >
                            {returnToPublish ? (
                                <>
                                    <Save size={14} />
                                    Guardar y volver a difusión
                                </>
                            ) : canOfferPublishOnSave ? (
                                <>
                                    <span>Guardar y difundir</span>
                                    <ArrowRight size={14} />
                                </>
                            ) : (
                                <>
                                    <Save size={14} />
                                    Actualizar Convocatoria
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};
