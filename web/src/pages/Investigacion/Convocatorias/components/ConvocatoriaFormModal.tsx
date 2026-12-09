import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Save, FileText, Pencil, Plus, Trash2, Loader2, Check } from 'lucide-react';
import { GeistSelect } from '../../../../components/Common/GeistSelect';
import { GeistDatePicker } from '../../../../components/Common/GeistDatePicker';
import { useAuth } from '../../../../api/AuthContext';
import type { Periodo, Catalogo, Convocatoria } from '../types';

const toDisplayDate = (val?: string) => {
    if (!val) return '';
    const clean = val.split('T')[0];
    if (clean.includes('-')) {
        const [y, m, d] = clean.split('-');
        if (y && m && d) return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
    }
    return clean;
};

const toISODate = (val?: string) => {
    if (!val) return '';
    const clean = val.trim();
    if (clean.includes('/')) {
        const [d, m, y] = clean.split('/');
        if (d && m && y) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return clean;
};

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
    formData: FormData;
    setFormData: React.Dispatch<React.SetStateAction<FormData>>;
    formFieldErrors: FormFieldErrors;
    setFormFieldErrors: React.Dispatch<React.SetStateAction<FormFieldErrors>>;
    periodos: Periodo[];
    tiposConv: Catalogo[];
    isDraftRestored: boolean;
    setIsDraftRestored: (val: boolean) => void;
    setPendingDraft: (val: unknown) => void;
    selectedUuid: string | null;
    convocatorias: Convocatoria[];
    handleCloseModal: () => void;
    handleSave: (e: React.FormEvent) => void;
    onCreateTipo?: (nombre: string) => Promise<Catalogo | null>;
    onUpdateTipo?: (id: number, nombre: string) => Promise<Catalogo | null>;
    onDeleteTipo?: (id: number) => Promise<boolean>;
}

export const ConvocatoriaFormModal = ({
    showModal,
    isEditing,
    formData,
    setFormData,
    formFieldErrors,
    setFormFieldErrors,
    periodos,
    tiposConv,
    isDraftRestored,
    setIsDraftRestored,
    setPendingDraft,
    selectedUuid,
    convocatorias,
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
            const width = Math.min(Math.max(rect.width, 460), window.innerWidth - 24);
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
                target.closest('[data-toast-container="true"]')
            ) {
                return;
            }
            closeTiposPopover();
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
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
        if (isEditing && selectedUuid) {
            const conv = convocatorias.find(c => c.uuid === selectedUuid);
            if (conv) {
                setFormData({
                    codigo_convocatoria: conv.codigo_convocatoria,
                    titulo: conv.titulo,
                    id_periodo: conv.id_periodo,
                    anio: conv.anio,
                    id_tipo_convocatoria: conv.id_tipo_convocatoria,
                    fecha_apertura: conv.fecha_apertura,
                    fecha_cierre: conv.fecha_cierre
                });
            }
        } else {
            setFormData({
                codigo_convocatoria: '',
                titulo: '',
                id_periodo: periodos[0]?.id_periodo || '',
                anio: new Date().getFullYear().toString(),
                id_tipo_convocatoria: undefined,
                fecha_apertura: '',
                fecha_cierre: ''
            });
        }
        localStorage.removeItem('new_convocatoria_form_draft');
        localStorage.removeItem('convocatoria_draft_metadata');
        if (selectedUuid) {
            localStorage.removeItem(`edit_convocatoria_form_draft_${selectedUuid}`);
        }
        setIsDraftRestored(false);
        setPendingDraft(null);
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

                <form onSubmit={handleSave} className="modal-body space-y-6">
                    {isDraftRestored && (
                        <div className="border border-border-thin bg-surface-hover rounded-lg p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 animate-fade-in mb-6">
                            <div className="flex items-center gap-3">
                                <FileText size={16} className="text-text-main shrink-0" />
                                <p className="text-xs text-text-dim">
                                    <span className="text-text-main font-semibold">Borrador restaurado:</span> Se han recuperado tus datos no guardados localmente.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleDiscardDraftAction}
                                className="text-xs font-medium text-brand hover:underline cursor-pointer shrink-0"
                            >
                                Descartar borrador
                            </button>
                        </div>
                    )}
                    {/* Fila 1: Código Identificador */}
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Código Identificador</label>
                        <input
                            required
                            className={`input-vercel ${formFieldErrors.codigo_convocatoria ? 'border-error focus:border-error' : ''}`}
                            placeholder="EJ: CONV-2026-TEC"
                            value={formData.codigo_convocatoria}
                            onChange={e => {
                                setFormFieldErrors(prev => ({ ...prev, codigo_convocatoria: undefined }));
                                setFormData({ ...formData, codigo_convocatoria: e.target.value });
                            }}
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

                    {/* Fila 3: Periodo SIGAFI y Tipo de Convocatoria */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Periodo SIGAFI (Inicio)</label>
                            <GeistSelect
                                value={formData.id_periodo}
                                options={periodos.slice(0, 3).map(p => ({
                                    value: p.id_periodo,
                                    label: p.detalle
                                }))}
                                placeholder="Seleccionar Periodo..."
                                onChange={val => setFormData(prev => ({ ...prev, id_periodo: String(val) }))}
                            />
                        </div>
                        <div ref={tiposContainerRef} className="space-y-2 relative">
                            <div className="flex items-center justify-between">
                                <label className="text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1">Tipo de Convocatoria</label>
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
                                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                                            isManagingTipos
                                                ? 'text-text-main bg-surface-hover'
                                                : 'text-text-dim hover:text-text-main hover:bg-surface-hover'
                                        }`}
                                        title="Añadir o quitar tipos de convocatoria"
                                        aria-label="Gestionar tipos de convocatoria"
                                    >
                                        <Pencil size={11} />
                                        <span>{isManagingTipos ? 'Listo' : 'Editar'}</span>
                                    </button>
                                )}
                            </div>
                            <GeistSelect
                                value={formData.id_tipo_convocatoria || ''}
                                options={tiposConv.map(t => ({
                                    value: t.id,
                                    label: t.nombre
                                }))}
                                placeholder="Seleccionar Tipo de Convocatoria..."
                                onChange={val => setFormData(prev => ({ ...prev, id_tipo_convocatoria: val ? Number(val) : undefined }))}
                            />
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
                                                    handleAddTipo();
                                                }
                                            }}
                                            placeholder="Nuevo tipo de convocatoria..."
                                            className="input-vercel !py-2 text-xs flex-1 min-w-0"
                                            disabled={isSavingTipo}
                                            autoFocus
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
                                                                        handleSaveEditTipo();
                                                                    } else if (e.key === 'Escape') {
                                                                        e.stopPropagation();
                                                                        handleCancelEditTipo();
                                                                    }
                                                                }}
                                                                className="input-vercel !py-1 text-xs flex-1 min-w-0"
                                                                disabled={isUpdatingTipo}
                                                                autoFocus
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
                                value={toDisplayDate(formData.fecha_cierre)}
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
                            className={`input-vercel ${formFieldErrors.anio ? 'border-error focus:border-error' : ''}`}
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
                            aria-invalid={!!formFieldErrors.anio}
                        />
                        {formFieldErrors.anio && (
                            <p className="text-[10px] text-error ml-1 mt-1">{formFieldErrors.anio}</p>
                        )}
                    </div>

                    <div className="modal-footer">
                        <button
                            type="button"
                            onClick={handleCloseModal}
                            className="btn-vercel-secondary"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            className="btn-vercel-primary"
                        >
                            <Save size={14} />
                            {isEditing ? 'Actualizar Convocatoria' : 'Guardar Convocatoria'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};
