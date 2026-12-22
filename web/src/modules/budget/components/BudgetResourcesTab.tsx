import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  Building2,
  Check,
  AlertCircle,
  Landmark,
  Package
} from 'lucide-react';
import type {
  PresupuestoItem,
  FinanciamientoItem,
  RecursoDisponibleItem,
  GuardarItemPayload,
  GuardarFinanciamientoPayload
} from '../types/budget.types';
import { useConfirm } from '../../../api/ConfirmContext';

interface BudgetResourcesTabProps {
  items: PresupuestoItem[];
  financiamientos: FinanciamientoItem[];
  recursosDisponibles: RecursoDisponibleItem[];
  presupuestoTotalPlanificado: number;
  canEdit: boolean;
  modalidad?: string;
  onSaveItem: (payload: GuardarItemPayload) => Promise<boolean>;
  onDeleteItem: (itemId: number) => Promise<boolean>;
  onSaveFinanciamiento: (payload: GuardarFinanciamientoPayload) => Promise<boolean>;
  onDeleteFinanciamiento: (id: number) => Promise<boolean>;
  onSaveRecursosDisponibles: (recursos: RecursoDisponibleItem[]) => Promise<boolean>;
  actionLoading?: boolean;
}

const CATEGORIAS_INVESTIGACION = [
  'Equipos de Laboratorio',
  'Materiales Fungibles y Reactivos',
  'Publicación Científica (APC)',
  'Viáticos y Trabajo de Campo',
  'Servicios Técnicos Especializados',
  'Material Bibliográfico y Licencias',
  'Estipendios / Ayudantía Estudiantil',
  'Otros Gastos Operativos'
];

const CATEGORIAS_INNOVACION = [
  'Insumos de Prototipado Rápido',
  'Componentes Electrónicos e IoT',
  'Servicios de Maquila y Fabricación',
  'Tasas SENADI (Propiedad Intelectual)',
  'Infraestructura Cloud / Servidores',
  'Pruebas Piloto y Validación en Campo',
  'Estipendios / Ayudantía Estudiantil',
  'Otros Gastos de Desarrollo'
];

const formatUsd = (val: number) =>
  `$${Number(val || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type TipoFuente = 'ISTPET' | 'EMPRESA' | 'OTRAS';

export const BudgetResourcesTab: React.FC<BudgetResourcesTabProps> = ({
  items,
  financiamientos,
  recursosDisponibles,
  presupuestoTotalPlanificado,
  canEdit,
  modalidad = 'INVESTIGACION',
  onSaveItem,
  onDeleteItem,
  onSaveFinanciamiento,
  onDeleteFinanciamiento,
  onSaveRecursosDisponibles,
  actionLoading = false
}) => {
  const { confirm } = useConfirm();
  const isInnovacion = modalidad.toUpperCase().includes('INNOV');
  const categorias = isInnovacion ? CATEGORIAS_INNOVACION : CATEGORIAS_INVESTIGACION;

  // Modales
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PresupuestoItem | null>(null);
  const [isFinModalOpen, setIsFinModalOpen] = useState(false);
  const [editingFin, setEditingFin] = useState<FinanciamientoItem | null>(null);
  const [isDispModalOpen, setIsDispModalOpen] = useState(false);
  const [editingDispIndex, setEditingDispIndex] = useState<number | null>(null);

  // Formulario Recurso Necesario
  const [categoria, setCategoria] = useState(categorias[0]);
  const [idPartida, setIdPartida] = useState('');
  const [detalle, setDetalle] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [valorUnitario, setValorUnitario] = useState(0);
  const [esGastoCapital, setEsGastoCapital] = useState(false);
  const [formErrorItem, setFormErrorItem] = useState<string | null>(null);

  // Formulario Financiamiento
  const [tipoFuente, setTipoFuente] = useState<TipoFuente>('ISTPET');
  const [nombreEmpresa, setNombreEmpresa] = useState('');
  const [montoFin, setMontoFin] = useState(0);
  const [formErrorFin, setFormErrorFin] = useState<string | null>(null);

  // Formulario Recurso Disponible
  const [dispDesc, setDispDesc] = useState('');
  const [dispFuente, setDispFuente] = useState('ISTPET');
  const [dispCant, setDispCant] = useState('1');
  const [formErrorDisp, setFormErrorDisp] = useState<string | null>(null);

  const totalFinanciado = financiamientos.reduce((acc, curr) => acc + (curr.monto || 0), 0);
  const brechaFinanciera = Math.max(0, presupuestoTotalPlanificado - totalFinanciado);

  const openCreateItemModal = () => {
    setEditingItem(null);
    setCategoria(categorias[0]);
    setIdPartida('');
    setDetalle('');
    setCantidad(1);
    setValorUnitario(0);
    setEsGastoCapital(false);
    setFormErrorItem(null);
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: PresupuestoItem) => {
    setEditingItem(item);
    setCategoria(item.categoria || categorias[0]);
    setIdPartida(item.id_partida || item.idPartida || '');
    setDetalle(item.detalle);
    setCantidad(item.cantidad);
    setValorUnitario(item.valor_unitario ?? item.valorUnitario ?? 0);
    setEsGastoCapital(item.es_gasto_capital ?? item.esGastoCapital ?? false);
    setFormErrorItem(null);
    setIsItemModalOpen(true);
  };

  const handleSaveItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detalle.trim()) {
      setFormErrorItem('El detalle del recurso o partida es obligatorio.');
      return;
    }
    if (cantidad <= 0 || valorUnitario <= 0) {
      setFormErrorItem('La cantidad y el costo unitario deben ser mayores a cero.');
      return;
    }

    const ok = await onSaveItem({
      id_item: editingItem?.id_item || editingItem?.idItem,
      categoria,
      id_partida: idPartida.trim() || null,
      detalle: detalle.trim(),
      cantidad,
      valor_unitario: valorUnitario,
      es_gasto_capital: esGastoCapital
    });
    if (ok) setIsItemModalOpen(false);
  };

  const openCreateFinModal = () => {
    setEditingFin(null);
    setTipoFuente('ISTPET');
    setNombreEmpresa('');
    setMontoFin(brechaFinanciera > 0 ? brechaFinanciera : 0);
    setFormErrorFin(null);
    setIsFinModalOpen(true);
  };

  const openEditFinModal = (fin: FinanciamientoItem) => {
    const esIstpet = fin.es_istpet ?? fin.esIstpet;
    const empresa = fin.nombre_empresa ?? fin.nombreEmpresa ?? '';
    setEditingFin(fin);
    setTipoFuente(esIstpet ? 'ISTPET' : (empresa ? 'EMPRESA' : 'OTRAS'));
    setNombreEmpresa(empresa);
    setMontoFin(fin.monto || 0);
    setFormErrorFin(null);
    setIsFinModalOpen(true);
  };

  const handleSaveFinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (montoFin <= 0) {
      setFormErrorFin('El monto de financiamiento debe ser mayor a cero.');
      return;
    }
    if (tipoFuente === 'EMPRESA' && !nombreEmpresa.trim()) {
      setFormErrorFin('Especifique el nombre de la empresa o contraparte.');
      return;
    }

    const ok = await onSaveFinanciamiento({
      id_financiamiento: editingFin?.id_financiamiento || editingFin?.idFinanciamiento,
      es_istpet: tipoFuente === 'ISTPET',
      nombre_empresa: tipoFuente === 'EMPRESA' ? nombreEmpresa.trim() : null,
      otras_fuentes: tipoFuente === 'OTRAS',
      monto: montoFin
    });
    if (ok) setIsFinModalOpen(false);
  };

  const openCreateDispModal = () => {
    setEditingDispIndex(null);
    setDispDesc('');
    setDispFuente('ISTPET');
    setDispCant('1');
    setFormErrorDisp(null);
    setIsDispModalOpen(true);
  };

  const openEditDispModal = (rec: RecursoDisponibleItem, index: number) => {
    setEditingDispIndex(index);
    setDispDesc(rec.descripcion ?? rec.Descripcion ?? '');
    setDispFuente(rec.fuente ?? rec.Fuente ?? 'ISTPET');
    setDispCant(String(rec.cantidad ?? rec.Cantidad ?? '1'));
    setFormErrorDisp(null);
    setIsDispModalOpen(true);
  };

  const handleSaveDispSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispDesc.trim()) {
      setFormErrorDisp('La descripción del recurso disponible es obligatoria.');
      return;
    }
    const nextList = [...recursosDisponibles];
    const item: RecursoDisponibleItem = {
      descripcion: dispDesc.trim(),
      fuente: dispFuente.trim() || 'ISTPET',
      cantidad: dispCant.trim() || '1'
    };
    if (editingDispIndex !== null) {
      nextList[editingDispIndex] = item;
    } else {
      nextList.push(item);
    }
    const ok = await onSaveRecursosDisponibles(nextList);
    if (ok) setIsDispModalOpen(false);
  };

  const handleDeleteDisp = async (index: number, desc: string) => {
    const accepted = await confirm({
      title: 'Eliminar recurso disponible',
      message: `¿Deseas quitar "${desc}" de los recursos institucionales preexistentes (§4.1)?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      variant: 'destructive'
    });
    if (!accepted) return;
    const nextList = recursosDisponibles.filter((_, i) => i !== index);
    await onSaveRecursosDisponibles(nextList);
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* 1. RECURSOS NECESARIOS (PARTIDAS A ADQUIRIR) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-text-main uppercase tracking-wider font-mono">
                1. Recursos Necesarios a Adquirir (§4.2)
              </span>
              <span className="badge-vercel badge-vercel-neutral !text-[9px] !py-0.2 !px-1.5 font-medium">
                {items.length} {items.length === 1 ? 'partida' : 'partidas'}
              </span>
            </div>
            <p className="text-[11px] text-text-dim">
              Insumos, equipos y servicios que el proyecto requiere financiar para su desarrollo.
            </p>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openCreateItemModal}
              disabled={actionLoading}
              className="btn-vercel-primary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={13} />
              <span>Agregar Recurso</span>
            </button>
          )}
        </div>

        <div className="border border-border-thin rounded-xl overflow-hidden bg-surface">
          {items.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-hover/50 border-b border-border-thin text-[9px] font-bold text-text-dim uppercase tracking-wider font-mono">
                    <th className="p-3">Categoría / Partida</th>
                    <th className="p-3">Detalle del Recurso</th>
                    <th className="p-3 text-center">Cant.</th>
                    <th className="p-3 text-right">Costo Unit.</th>
                    <th className="p-3 text-right">Planificado</th>
                    <th className="p-3 text-right">Ejecutado / Saldo</th>
                    {canEdit && <th className="p-3 text-right w-16">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-thin/40 text-[11px]">
                  {items.map((item) => {
                    const itemId = item.id_item || item.idItem || 0;
                    const unitario = item.valor_unitario ?? item.valorUnitario ?? 0;
                    const total = item.valor_total ?? item.valorTotal ?? item.cantidad * unitario;
                    const ejecutado = item.total_ejecutado ?? item.totalEjecutado ?? 0;
                    const saldo = item.saldo_disponible ?? item.saldoDisponible ?? (total - ejecutado);
                    const pct = item.porcentaje_ejecucion ?? item.porcentajeEjecucion ?? (total > 0 ? (ejecutado / total) * 100 : 0);
                    const partida = item.id_partida || item.idPartida;
                    const esCapital = item.es_gasto_capital ?? item.esGastoCapital ?? false;

                    return (
                      <tr key={itemId} className="hover:bg-surface-hover/30 transition-colors">
                        <td className="p-3 font-semibold text-text-main">
                          <div>{item.categoria}</div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            {partida && (
                              <span className="text-[9px] font-mono text-text-dim">#{partida}</span>
                            )}
                            <span className="badge-vercel badge-vercel-neutral !text-[8px] !py-0 !px-1">
                              {esCapital ? 'Activo Capital' : 'Gasto Corriente'}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-text-dim select-text">
                          <span className="text-text-main font-medium">{item.detalle}</span>
                        </td>
                        <td className="p-3 text-center font-bold text-text-main font-mono">{item.cantidad}</td>
                        <td className="p-3 text-right text-text-dim font-mono">{formatUsd(unitario)}</td>
                        <td className="p-3 text-right font-bold text-text-main font-mono">{formatUsd(total)}</td>
                        <td className="p-3 text-right font-mono">
                          <div className="text-[10px] text-text-main font-semibold">{formatUsd(ejecutado)}</div>
                          <div className={`text-[9px] ${saldo < 0 ? 'text-error' : 'text-emerald-500'}`}>
                            Disp: {formatUsd(saldo)} ({pct.toFixed(0)}%)
                          </div>
                        </td>
                        {canEdit && (
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditItemModal(item)}
                                className="p-1 rounded hover:bg-surface-hover text-text-dim hover:text-text-main transition-colors cursor-pointer"
                                title="Editar partida"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const accepted = await confirm({
                                    title: 'Eliminar partida presupuestaria',
                                    message: `¿Deseas eliminar "${item.detalle}"? Si cuenta con comprobantes devengados deberás anularlos primero.`,
                                    confirmText: 'Eliminar partida',
                                    cancelText: 'Cancelar',
                                    variant: 'destructive'
                                  });
                                  if (accepted) await onDeleteItem(itemId);
                                }}
                                className="p-1 rounded hover:bg-error/10 text-text-dim hover:text-error transition-colors cursor-pointer"
                                title="Eliminar partida"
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
                    <td colSpan={4} className="p-3 text-right uppercase tracking-wider text-text-main">
                      Costo Total del Proyecto:
                    </td>
                    <td className="p-3 text-right text-text-main select-text text-sm">
                      {formatUsd(presupuestoTotalPlanificado)}
                    </td>
                    <td />
                    {canEdit && <td />}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-text-dim text-xs">
              No se han registrado recursos necesarios. Use el botón superior para agregar partidas planificadas.
            </div>
          )}
        </div>
      </div>

      {/* 2. FINANCIAMIENTO INSTITUCIONAL Y EXTERNO */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-text-main uppercase tracking-wider font-mono">
                2. Fuentes de Financiamiento (§4.3)
              </span>
              <span
                className={`badge-vercel !text-[9px] !py-0.2 !px-1.5 font-medium ${
                  brechaFinanciera === 0 ? 'badge-vercel-brand' : 'badge-vercel-warning'
                }`}
              >
                {brechaFinanciera === 0 ? '100% Cubierto' : `Falta financiar ${formatUsd(brechaFinanciera)}`}
              </span>
            </div>
            <p className="text-[11px] text-text-dim">
              Distribución de aportes económicos (ISTPET, empresas aliadas y fuentes autogestionadas).
            </p>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openCreateFinModal}
              disabled={actionLoading}
              className="btn-vercel-secondary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={13} />
              <span>Agregar Fuente</span>
            </button>
          )}
        </div>

        <div className="border border-border-thin rounded-xl overflow-hidden bg-surface">
          {financiamientos.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-hover/50 border-b border-border-thin text-[9px] font-bold text-text-dim uppercase tracking-wider font-mono">
                    <th className="p-3">Entidad / Fuente</th>
                    <th className="p-3">Tipo de Financiamiento</th>
                    <th className="p-3 text-right">Monto Aportado</th>
                    {canEdit && <th className="p-3 text-right w-20">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-thin/40 text-[11px]">
                  {financiamientos.map((fin) => {
                    const finId = fin.id_financiamiento || fin.idFinanciamiento || 0;
                    const esIstpet = fin.es_istpet ?? fin.esIstpet;
                    const esEmpresa = !!(fin.nombre_empresa || fin.nombreEmpresa);
                    const label = esIstpet
                      ? 'Instituto Superior Tecnológico Pichincha (ISTPET)'
                      : fin.nombre_empresa || fin.nombreEmpresa || 'Otras Fuentes Externas';
                    const monto = fin.monto || 0;

                    return (
                      <tr key={finId} className="hover:bg-surface-hover/30 transition-colors">
                        <td className="p-3 font-semibold text-text-main flex items-center gap-2">
                          {esIstpet ? (
                            <Landmark size={14} className="text-brand shrink-0" />
                          ) : (
                            <Building2 size={14} className="text-text-dim shrink-0" />
                          )}
                          <span>{label}</span>
                        </td>
                        <td className="p-3 text-text-dim">
                          <span className="badge-vercel badge-vercel-neutral !text-[9px]">
                            {esIstpet
                              ? 'Fondos Institucionales'
                              : esEmpresa
                                ? 'Contraparte Aliada'
                                : 'Fuentes Autogestionadas'}
                          </span>
                        </td>
                        <td className="p-3 text-right font-bold text-text-main font-mono">{formatUsd(monto)}</td>
                        {canEdit && (
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditFinModal(fin)}
                                className="p-1 rounded hover:bg-surface-hover text-text-dim hover:text-text-main transition-colors cursor-pointer"
                                title="Editar financiamiento"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const accepted = await confirm({
                                    title: 'Eliminar fuente de financiamiento',
                                    message: `¿Deseas eliminar el financiamiento de "${label}" por ${formatUsd(monto)}?`,
                                    confirmText: 'Eliminar',
                                    cancelText: 'Cancelar',
                                    variant: 'destructive'
                                  });
                                  if (accepted) await onDeleteFinanciamiento(finId);
                                }}
                                className="p-1 rounded hover:bg-error/10 text-text-dim hover:text-error transition-colors cursor-pointer"
                                title="Eliminar financiamiento"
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
                    <td colSpan={2} className="p-3 text-right uppercase tracking-wider text-text-main">
                      Total Financiado:
                    </td>
                    <td className="p-3 text-right text-text-main select-text text-sm">{formatUsd(totalFinanciado)}</td>
                    {canEdit && <td />}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-text-dim text-xs">
              No se han registrado fuentes de financiamiento. Use el botón superior para vincular aportes.
            </div>
          )}
        </div>
      </div>

      {/* 3. RECURSOS DISPONIBLES (INFRAESTRUCTURA Y EQUIPOS PREEXISTENTES §4.1) */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-text-main uppercase tracking-wider font-mono">
                3. Recursos Disponibles Institucionales (§4.1)
              </span>
              <span className="badge-vercel badge-vercel-neutral !text-[9px] !py-0.2 !px-1.5 font-medium">
                {recursosDisponibles.length} {recursosDisponibles.length === 1 ? 'recurso' : 'recursos'}
              </span>
            </div>
            <p className="text-[11px] text-text-dim">
              Infraestructura, laboratorios, equipos y licencias preexistentes sin costo directo de adquisición.
            </p>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openCreateDispModal}
              disabled={actionLoading}
              className="btn-vercel-secondary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={13} />
              <span>Agregar Disponible</span>
            </button>
          )}
        </div>

        <div className="border border-border-thin rounded-xl overflow-hidden bg-surface">
          {recursosDisponibles.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-hover/50 border-b border-border-thin text-[9px] font-bold text-text-dim uppercase tracking-wider font-mono">
                    <th className="p-3">Descripción del Recurso</th>
                    <th className="p-3">Fuente / Laboratorio</th>
                    <th className="p-3 text-center w-20">Cant.</th>
                    {canEdit && <th className="p-3 text-right w-20">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-thin/40 text-[11px]">
                  {recursosDisponibles.map((rec, idx) => {
                    const desc = rec.descripcion ?? rec.Descripcion ?? '';
                    const fuente = rec.fuente ?? rec.Fuente ?? 'ISTPET';
                    const cant = rec.cantidad ?? rec.Cantidad ?? '1';
                    return (
                      <tr key={`${desc}-${idx}`} className="hover:bg-surface-hover/30 transition-colors">
                        <td className="p-3 font-medium text-text-main flex items-center gap-2">
                          <Package size={13} className="text-text-dim shrink-0" />
                          <span>{desc}</span>
                        </td>
                        <td className="p-3 text-text-dim">{fuente}</td>
                        <td className="p-3 text-center font-mono font-bold text-text-main">{cant}</td>
                        {canEdit && (
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditDispModal(rec, idx)}
                                className="p-1 rounded hover:bg-surface-hover text-text-dim hover:text-text-main transition-colors cursor-pointer"
                                title="Editar recurso disponible"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDisp(idx, desc)}
                                className="p-1 rounded hover:bg-error/10 text-text-dim hover:text-error transition-colors cursor-pointer"
                                title="Eliminar recurso disponible"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5 text-center text-text-dim text-xs">
              No se han registrado recursos institucionales preexistentes para este proyecto.
            </div>
          )}
        </div>
      </div>

      {/* MODAL: AGREGAR / EDITAR RECURSO NECESARIO */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-surface border border-border-thin rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4 custom-scrollbar">
            <div className="flex items-center justify-between border-b border-border-thin pb-3">
              <h3 className="text-sm font-bold text-text-main uppercase tracking-wide font-mono">
                {editingItem ? 'Editar Recurso Necesario' : 'Nuevo Recurso Necesario (§4.2)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsItemModalOpen(false)}
                className="text-text-dim hover:text-text-main text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formErrorItem && (
              <div className="p-3 rounded-lg bg-error/10 border border-error/20 text-error text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{formErrorItem}</span>
              </div>
            )}

            <form onSubmit={handleSaveItemSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Categoría
                  </label>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                  >
                    {categorias.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="budget-resource-partida" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Cód. Partida
                  </label>
                  <input
                    id="budget-resource-partida"
                    type="text"
                    value={idPartida}
                    onChange={(e) => setIdPartida(e.target.value)}
                    placeholder="Ej: 530804"
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="budget-resource-detalle" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Detalle / Descripción del Recurso
                </label>
                <input
                  id="budget-resource-detalle"
                  type="text"
                  required
                  value={detalle}
                  onChange={(e) => setDetalle(e.target.value)}
                  placeholder="Ej: Licencias de software especializado, insumos electrónicos..."
                  className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="budget-resource-cantidad" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Cantidad
                  </label>
                  <input
                    id="budget-resource-cantidad"
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={cantidad}
                    onChange={(e) => setCantidad(Number.parseFloat(e.target.value) || 1)}
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="budget-resource-valor" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Costo Unitario (USD)
                  </label>
                  <input
                    id="budget-resource-valor"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={valorUnitario}
                    onChange={(e) => setValorUnitario(Number.parseFloat(e.target.value) || 0)}
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-3 rounded-lg border border-border-thin bg-surface-hover/30">
                <input
                  id="budget-resource-capital"
                  type="checkbox"
                  checked={esGastoCapital}
                  onChange={(e) => setEsGastoCapital(e.target.checked)}
                  className="w-4 h-4 rounded accent-brand cursor-pointer"
                />
                <label htmlFor="budget-resource-capital" className="cursor-pointer">
                  <span className="font-semibold text-text-main block">Bien de Capital / Activo Fijo Inventariable</span>
                  <span className="text-[10px] text-text-dim block">
                    Marcar si corresponde a equipamiento o bienes sujetos a Acta de Entrega-Recepción ISTPET.
                  </span>
                </label>
              </div>

              <div className="p-3 rounded-lg bg-surface-hover/50 border border-border-thin flex items-center justify-between">
                <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider">Costo Subtotal:</span>
                <span className="text-sm font-mono font-bold text-text-main">
                  {formatUsd(cantidad * valorUnitario)}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-thin">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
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
                  <span>{editingItem ? 'Guardar Cambios' : 'Crear Recurso'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AGREGAR / EDITAR FINANCIAMIENTO */}
      {isFinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-surface border border-border-thin rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border-thin pb-3">
              <h3 className="text-sm font-bold text-text-main uppercase tracking-wide font-mono">
                {editingFin ? 'Editar Fuente de Financiamiento' : 'Registrar Fuente de Financiamiento'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFinModalOpen(false)}
                className="text-text-dim hover:text-text-main text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formErrorFin && (
              <div className="p-3 rounded-lg bg-error/10 border border-error/20 text-error text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{formErrorFin}</span>
              </div>
            )}

            <form onSubmit={handleSaveFinSubmit} className="space-y-4 text-xs">
              <div>
                <label htmlFor="budget-fin-tipo" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Tipo de Fuente
                </label>
                <select
                  id="budget-fin-tipo"
                  value={tipoFuente}
                  onChange={(e) => setTipoFuente(e.target.value as TipoFuente)}
                  className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                >
                  <option value="ISTPET">Fondos Institucionales (ISTPET)</option>
                  <option value="EMPRESA">Empresa Aliada / Auspiciante</option>
                  <option value="OTRAS">Otras Fuentes Autogestionadas</option>
                </select>
              </div>

              {tipoFuente === 'EMPRESA' && (
                <div>
                  <label htmlFor="budget-fin-empresa" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Razón Social de la Empresa / Entidad
                  </label>
                  <input
                    id="budget-fin-empresa"
                    type="text"
                    required
                    value={nombreEmpresa}
                    onChange={(e) => setNombreEmpresa(e.target.value)}
                    placeholder="Ej: Cámara de Comercio, Empresa Privada S.A."
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                  />
                </div>
              )}

              <div>
                <label htmlFor="budget-fin-monto" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Monto Financiado (USD)
                </label>
                <input
                  id="budget-fin-monto"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={montoFin}
                  onChange={(e) => setMontoFin(Number.parseFloat(e.target.value) || 0)}
                  className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-thin">
                <button
                  type="button"
                  onClick={() => setIsFinModalOpen(false)}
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
                  <span>{editingFin ? 'Guardar Cambios' : 'Vincular Financiamiento'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AGREGAR / EDITAR RECURSO DISPONIBLE (§4.1) */}
      {isDispModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-surface border border-border-thin rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border-thin pb-3">
              <h3 className="text-sm font-bold text-text-main uppercase tracking-wide font-mono">
                {editingDispIndex !== null ? 'Editar Recurso Disponible' : 'Nuevo Recurso Disponible (§4.1)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsDispModalOpen(false)}
                className="text-text-dim hover:text-text-main text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formErrorDisp && (
              <div className="p-3 rounded-lg bg-error/10 border border-error/20 text-error text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{formErrorDisp}</span>
              </div>
            )}

            <form onSubmit={handleSaveDispSubmit} className="space-y-4 text-xs">
              <div>
                <label htmlFor="budget-disp-desc" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                  Descripción del Recurso Preexistente
                </label>
                <input
                  id="budget-disp-desc"
                  type="text"
                  required
                  value={dispDesc}
                  onChange={(e) => setDispDesc(e.target.value)}
                  placeholder="Ej: Laboratorio de Redes, Estaciones de trabajo..."
                  className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="budget-disp-fuente" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Fuente / Unidad
                  </label>
                  <input
                    id="budget-disp-fuente"
                    type="text"
                    value={dispFuente}
                    onChange={(e) => setDispFuente(e.target.value)}
                    placeholder="ISTPET"
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs focus:outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label htmlFor="budget-disp-cant" className="text-[10px] font-bold text-text-dim uppercase tracking-wider block mb-1">
                    Cantidad
                  </label>
                  <input
                    id="budget-disp-cant"
                    type="text"
                    value={dispCant}
                    onChange={(e) => setDispCant(e.target.value)}
                    placeholder="1"
                    className="w-full bg-surface-hover border border-border-thin rounded-lg px-3 py-2 text-text-main text-xs font-mono focus:outline-none focus:border-brand"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-thin">
                <button
                  type="button"
                  onClick={() => setIsDispModalOpen(false)}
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
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
