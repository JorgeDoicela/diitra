import React, { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  Receipt,
  AlertCircle,
  Check,
  Search,
  Paperclip,
  ExternalLink
} from 'lucide-react';
import type {
  PresupuestoItem,
  GastoDetalle,
  RegistrarGastoPayload,
  ParticipantePresupuesto
} from '../types/budget.types';
import { GeistDatePicker } from '../../../components/Common/GeistDatePicker';
import { getApiRootUrl } from '../../../api/axios_config';
import { useConfirm } from '../../../api/ConfirmContext';

const resolveStorageHref = (url: string | null | undefined): string | null => {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  const root = getApiRootUrl();
  if (url.startsWith('/')) return `${root}${url}`;
  return `${root}/${url}`;
};

interface BudgetExpensesTabProps {
  items: PresupuestoItem[];
  gastos: GastoDetalle[];
  participantes?: ParticipantePresupuesto[];
  canManageExpenses: boolean;
  directorNombre?: string;
  onRegisterGasto: (payload: RegistrarGastoPayload, file?: File | null) => Promise<boolean>;
  onEditGasto: (gastoUuid: string, payload: RegistrarGastoPayload, file?: File | null) => Promise<boolean>;
  onDeleteGasto: (gastoUuid: string) => Promise<boolean>;
  actionLoading?: boolean;
}

const formatUsd = (val: number) =>
  `$${Number(val || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const BudgetExpensesTab: React.FC<BudgetExpensesTabProps> = ({
  items,
  gastos,
  participantes = [],
  canManageExpenses,
  directorNombre = '',
  onRegisterGasto,
  onEditGasto,
  onDeleteGasto,
  actionLoading = false
}) => {
  const { confirm } = useConfirm();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGasto, setEditingGasto] = useState<GastoDetalle | null>(null);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [filterItemId, setFilterItemId] = useState<number>(0);

  // Form State
  const [selectedItemId, setSelectedItemId] = useState<number>(
    items.length > 0 ? (items[0].id_item ?? items[0].idItem ?? 0) : 0
  );
  const [monto, setMonto] = useState<number>(0);
  const [fechaGasto, setFechaGasto] = useState<string>(new Date().toISOString().split('T')[0]);
  const [numeroFactura, setNumeroFactura] = useState<string>('');
  const [rucProveedor, setRucProveedor] = useState<string>('');
  const [responsableNombre, setResponsableNombre] = useState<string>(directorNombre);
  const [descripcion, setDescripcion] = useState<string>('');
  const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedItem = items.find(i => (i.id_item ?? i.idItem) === selectedItemId);
  const baseSaldoItem = selectedItem ? (selectedItem.saldo_disponible ?? selectedItem.saldoDisponible ?? 0) : 0;
  const editingPrevMonto =
    editingGasto && (editingGasto.id_item ?? editingGasto.idItem) === selectedItemId
      ? editingGasto.monto || 0
      : 0;
  const saldoDisponibleItem = baseSaldoItem + editingPrevMonto;

  const filteredGastos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return gastos.filter(g => {
      const itemId = g.id_item ?? g.idItem ?? 0;
      if (filterItemId > 0 && itemId !== filterItemId) return false;
      if (!q) return true;
      const factura = (g.numero_factura ?? g.numeroFactura ?? '').toLowerCase();
      const ruc = (g.ruc_proveedor ?? g.rucProveedor ?? '').toLowerCase();
      const detalle = (g.detalle_item ?? g.detalleItem ?? '').toLowerCase();
      const desc = (g.descripcion ?? '').toLowerCase();
      const resp = (g.responsable_nombre ?? g.responsableNombre ?? '').toLowerCase();
      return (
        factura.includes(q) ||
        ruc.includes(q) ||
        detalle.includes(q) ||
        desc.includes(q) ||
        resp.includes(q)
      );
    });
  }, [gastos, searchQuery, filterItemId]);

  const openCreateModal = () => {
    const firstAvailableItem = items.find(i => (i.saldo_disponible ?? i.saldoDisponible ?? 0) > 0) || items[0];
    const firstId = firstAvailableItem ? (firstAvailableItem.id_item ?? firstAvailableItem.idItem ?? 0) : 0;
    setEditingGasto(null);
    setSelectedItemId(firstId);
    setMonto(0);
    setFechaGasto(new Date().toISOString().split('T')[0]);
    setNumeroFactura('');
    setRucProveedor('');
    setResponsableNombre(directorNombre || (participantes[0]?.nombre ?? participantes[0]?.Nombre ?? ''));
    setDescripcion('');
    setComprobanteFile(null);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (gasto: GastoDetalle) => {
    setEditingGasto(gasto);
    setSelectedItemId(gasto.id_item ?? gasto.idItem ?? 0);
    setMonto(gasto.monto || 0);
    setFechaGasto(gasto.fecha_gasto || gasto.fechaGasto || new Date().toISOString().split('T')[0]);
    setNumeroFactura(gasto.numero_factura ?? gasto.numeroFactura ?? '');
    setRucProveedor(gasto.ruc_proveedor ?? gasto.rucProveedor ?? '');
    setResponsableNombre(gasto.responsable_nombre ?? gasto.responsableNombre ?? directorNombre);
    setDescripcion(gasto.descripcion ?? '');
    setComprobanteFile(null);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleMontoChange = (val: number) => {
    setMonto(val);
    if (selectedItem && val > saldoDisponibleItem) {
      setFormError(`Control Anti-Sobregiro: El monto (${formatUsd(val)}) supera el saldo disponible de la partida (${formatUsd(saldoDisponibleItem)}).`);
    } else {
      setFormError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItemId <= 0) {
      setFormError('Debe seleccionar una partida planificada.');
      return;
    }
    if (monto <= 0) {
      setFormError('El monto del egreso debe ser mayor a cero.');
      return;
    }
    if (selectedItem && monto > saldoDisponibleItem) {
      setFormError(`Control Anti-Sobregiro: El monto supera el saldo disponible (${formatUsd(saldoDisponibleItem)}).`);
      return;
    }
    if (rucProveedor.trim() && !/^\d{10}(\d{3})?$/.test(rucProveedor.trim())) {
      setFormError('El RUC / Cédula del proveedor debe tener 10 o 13 dígitos numéricos.');
      return;
    }
    if (!descripcion.trim()) {
      setFormError('La justificación o detalle del egreso es requerida.');
      return;
    }

    const payload: RegistrarGastoPayload = {
      id_item: selectedItemId,
      monto,
      fecha_gasto: fechaGasto,
      numero_factura: numeroFactura.trim() || undefined,
      ruc_proveedor: rucProveedor.trim() || undefined,
      responsable_nombre: responsableNombre.trim() || directorNombre,
      descripcion: descripcion.trim(),
      id_evidencia: editingGasto?.id_evidencia ?? editingGasto?.idEvidencia ?? null
    };

    const ok = editingGasto
      ? await onEditGasto(editingGasto.uuid, payload, comprobanteFile)
      : await onRegisterGasto(payload, comprobanteFile);

    if (ok) {
      setIsModalOpen(false);
    }
  };

  const totalGastosMonto = filteredGastos.reduce((acc, curr) => acc + (curr.monto || 0), 0);

  return (
    <div className="space-y-4 animate-fade-in font-sans">
      {/* Cabecera de la sección de egresos */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-text-main uppercase tracking-wider font-mono">
              Libro Diario de Egresos y Comprobantes
            </span>
            <span className="badge-vercel badge-vercel-neutral !text-[9px] !py-0.2 !px-1.5 font-medium">
              {filteredGastos.length} {filteredGastos.length === 1 ? 'comprobante' : 'comprobantes'}
            </span>
          </div>
          <p className="text-[11px] text-text-dim">
            Registro de egresos devengados contra los recursos necesarios planificados (§4), con control anti-sobregiro y respaldo documental.
          </p>
        </div>

        {canManageExpenses && (
          <button
            type="button"
            onClick={openCreateModal}
            disabled={actionLoading || items.length === 0}
            className="btn-vercel-primary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={13} />
            <span>Registrar Egreso</span>
          </button>
        )}
      </div>

      {/* Barra de filtros */}
      {gastos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por factura, RUC, responsable o descripción..."
              className="w-full bg-surface border border-border-thin rounded-lg pl-8 pr-3 py-1.5 text-xs text-text-main focus:outline-none focus:border-brand"
            />
          </div>
          <select
            value={filterItemId}
            onChange={(e) => setFilterItemId(Number(e.target.value))}
            className="bg-surface border border-border-thin rounded-lg px-3 py-1.5 text-xs text-text-main focus:outline-none focus:border-brand"
          >
            <option value={0}>Todas las partidas ({items.length})</option>
            {items.map(i => {
              const id = i.id_item ?? i.idItem ?? 0;
              return (
                <option key={id} value={id}>
                  {i.detalle}
                </option>
              );
            })}
          </select>
        </div>
      )}

      {items.length === 0 && (
        <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-xs text-text-dim flex items-center gap-3">
          <AlertCircle size={16} className="text-amber-500 shrink-0" />
          <span>
            Para registrar egresos, primero debe planificar al menos un recurso necesario en la pestaña <strong>Recursos y Financiamiento</strong>.
          </span>
        </div>
      )}

      {/* Tabla de comprobantes y gastos */}
      <div className="border border-border-thin rounded-xl overflow-hidden bg-surface">
        {filteredGastos.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-hover/50 border-b border-border-thin text-[9px] font-bold text-text-dim uppercase tracking-wider font-mono">
                  <th className="p-3">Fecha</th>
                  <th className="p-3">Comprobante / RUC</th>
                  <th className="p-3">Recurso Asociado</th>
                  <th className="p-3">Responsable</th>
                  <th className="p-3 text-center">Respaldo</th>
                  <th className="p-3 text-right">Monto Devengado</th>
                  {canManageExpenses && <th className="p-3 text-right w-20">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-thin/40 text-[11px]">
                {filteredGastos.map((gasto) => {
                  const gastoUuid = gasto.uuid;
                  const fecha = gasto.fecha_gasto || gasto.fechaGasto || '-';
                  const factura = gasto.numero_factura || gasto.numeroFactura || 'S/N';
                  const ruc = gasto.ruc_proveedor || gasto.rucProveedor;
                  const partida = gasto.detalle_item || gasto.detalleItem || gasto.categoria_item || gasto.categoriaItem || 'Partida vinculada';
                  const resp = gasto.responsable_nombre || gasto.responsableNombre || '-';
                  const montoVal = gasto.monto || 0;
                  const compHref = resolveStorageHref(gasto.comprobante_url ?? gasto.comprobanteUrl);

                  return (
                    <tr key={gastoUuid} className="hover:bg-surface-hover/30 transition-colors">
                      <td className="p-3 font-mono text-text-dim whitespace-nowrap">{fecha}</td>
                      <td className="p-3 font-mono font-medium text-text-main">
                        <span className="bg-surface-hover/60 border border-border-thin rounded px-1.5 py-0.5 text-[10px]">
                          {factura}
                        </span>
                        {ruc && (
                          <div className="text-[9px] text-text-dim mt-0.5">RUC: {ruc}</div>
                        )}
                      </td>
                      <td className="p-3 text-text-main">
                        <div className="font-medium">{partida}</div>
                        {gasto.descripcion && (
                          <div className="text-[10px] text-text-dim mt-0.5">{gasto.descripcion}</div>
                        )}
                      </td>
                      <td className="p-3 text-text-dim">
                        <span className="text-[10px] font-medium">{resp}</span>
                      </td>
                      <td className="p-3 text-center">
                        {compHref ? (
                          <a
                            href={compHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-brand hover:underline font-mono"
                            title="Ver comprobante adjunto"
                          >
                            <ExternalLink size={11} />
                            <span>Ver</span>
                          </a>
                        ) : (
                          <span className="text-[10px] text-text-dim font-mono">-</span>
                        )}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-text-main whitespace-nowrap">
                        {formatUsd(montoVal)}
                      </td>
                      {canManageExpenses && (
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(gasto)}
                              className="p-1 rounded hover:bg-surface-hover text-text-dim hover:text-text-main transition-colors cursor-pointer"
                              title="Editar egreso"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const accepted = await confirm({
                                  title: 'Anular comprobante de egreso',
                                  message: `¿Deseas eliminar el egreso "${factura}" por ${formatUsd(montoVal)}? Esta acción revertirá el monto al saldo disponible de la partida.`,
                                  confirmText: 'Eliminar egreso',
                                  cancelText: 'Cancelar',
                                  variant: 'destructive'
                                });
                                if (accepted) await onDeleteGasto(gastoUuid);
                              }}
                              className="p-1 rounded hover:bg-error/10 text-text-dim hover:text-error transition-colors cursor-pointer"
                              title="Eliminar registro de gasto"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                <tr className="bg-surface-hover/40 border-t border-border-thin font-mono font-bold text-xs">
                  <td colSpan={5} className="p-3 text-right uppercase tracking-wider text-text-main">
                    Total Devengado / Ejecutado:
                  </td>
                  <td className="p-3 text-right text-text-main select-text text-sm">
                    {formatUsd(totalGastosMonto)}
                  </td>
                  {canManageExpenses && <td />}
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 text-center text-text-dim text-xs">
            {gastos.length === 0
              ? 'No se han registrado comprobantes de egreso en este proyecto.'
              : 'No se encontraron comprobantes que coincidan con el filtro aplicado.'}
          </div>
        )}
      </div>

      {/* Modal: Registrar / Editar Egreso */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-surface border border-border-thin rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4 custom-scrollbar">
            <div className="flex items-center justify-between border-b border-border-thin pb-3">
              <div className="flex items-center gap-2">
                <Receipt size={16} className="text-brand" />
                <h3 className="text-sm font-bold text-text-main uppercase tracking-wide font-mono">
                  {editingGasto ? 'Editar Comprobante de Egreso' : 'Registrar Comprobante de Egreso'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-text-dim hover:text-text-main text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-error/10 border border-error/20 text-error text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label htmlFor="budget-expense-item" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Recurso Necesario Planificado a Imputar
                </label>
                <select
                  id="budget-expense-item"
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(Number.parseInt(e.target.value, 10))}
                  className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                >
                  {items.map((i) => {
                    const id = i.id_item ?? i.idItem ?? 0;
                    const saldo = i.saldo_disponible ?? i.saldoDisponible ?? 0;
                    return (
                      <option key={id} value={id}>
                        {i.detalle} (Saldo disp: {formatUsd(saldo)})
                      </option>
                    );
                  })}
                </select>
                {selectedItem && (
                  <div className="mt-1 flex items-center justify-between text-[10px] text-text-dim font-mono">
                    <span>Partida: {selectedItem.categoria}</span>
                    <span>Saldo disponible: {formatUsd(saldoDisponibleItem)}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="budget-expense-monto" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Monto del Gasto (USD)
                  </label>
                  <input
                    id="budget-expense-monto"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={monto}
                    onChange={(e) => handleMontoChange(Number.parseFloat(e.target.value) || 0)}
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Fecha del Egreso
                  </span>
                  <GeistDatePicker
                    required
                    value={fechaGasto}
                    valueFormat="iso"
                    size="sm"
                    onChange={setFechaGasto}
                    clearable={false}
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="budget-expense-factura" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    N° Factura / Comprobante
                  </label>
                  <input
                    id="budget-expense-factura"
                    type="text"
                    value={numeroFactura}
                    onChange={(e) => setNumeroFactura(e.target.value)}
                    placeholder="Ej: 001-002-000012345"
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="budget-expense-ruc" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    RUC / Cédula Proveedor
                  </label>
                  <input
                    id="budget-expense-ruc"
                    type="text"
                    maxLength={13}
                    value={rucProveedor}
                    onChange={(e) => setRucProveedor(e.target.value.replace(/\D/g, ''))}
                    placeholder="13 dígitos (opcional)"
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="budget-expense-responsable" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Responsable del Gasto
                </label>
                {participantes.length > 0 ? (
                  <div className="space-y-1.5">
                    <select
                      id="budget-expense-responsable"
                      value={participantes.some(p => (p.nombre ?? p.Nombre) === responsableNombre) ? responsableNombre : '__OTRO__'}
                      onChange={(e) => {
                        if (e.target.value !== '__OTRO__') {
                          setResponsableNombre(e.target.value);
                        } else {
                          setResponsableNombre('');
                        }
                      }}
                      className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                    >
                      {participantes.map((p, idx) => {
                        const nom = p.nombre ?? p.Nombre ?? '';
                        const rol = p.rol_en_proyecto ?? p.rolEnProyecto ?? '';
                        return (
                          <option key={`${nom}-${idx}`} value={nom}>
                            {nom} ({rol})
                          </option>
                        );
                      })}
                      <option value="__OTRO__">Otro responsable...</option>
                    </select>
                    {!participantes.some(p => (p.nombre ?? p.Nombre) === responsableNombre) && (
                      <input
                        type="text"
                        aria-label="Nombre completo del responsable"
                        value={responsableNombre}
                        onChange={(e) => setResponsableNombre(e.target.value)}
                        placeholder="Nombre completo del responsable"
                        className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                      />
                    )}
                  </div>
                ) : (
                  <input
                    id="budget-expense-responsable"
                    type="text"
                    value={responsableNombre}
                    onChange={(e) => setResponsableNombre(e.target.value)}
                    placeholder="Docente o Investigador"
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                  />
                )}
              </div>

              <div>
                <label htmlFor="budget-expense-descripcion" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Justificación / Detalle de la Compra
                </label>
                <textarea
                  id="budget-expense-descripcion"
                  rows={2}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Detalle los insumos adquiridos y su vinculación con los objetivos del proyecto..."
                  className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand resize-none"
                />
              </div>

              <div>
                <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Comprobante / Factura Digital (PDF o Imagen, máx 10 MB)
                </span>
                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-dashed border-border-thin bg-surface-hover/40 hover:bg-surface-hover cursor-pointer transition-colors">
                  <Paperclip size={14} className="text-brand shrink-0" />
                  <span className="text-xs text-text-dim truncate">
                    {comprobanteFile
                      ? comprobanteFile.name
                      : (editingGasto?.comprobante_url || editingGasto?.comprobanteUrl
                          ? 'Reemplazar comprobante adjunto actual...'
                          : 'Seleccionar archivo PDF, PNG o JPG...')}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => setComprobanteFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-thin">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-vercel-secondary !h-9 !px-4 !text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="btn-vercel-primary !h-9 !px-4 !text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Check size={13} />
                  <span>{editingGasto ? 'Guardar Cambios' : 'Registrar Egreso'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
