import React, { useEffect } from 'react';
import { ShieldCheck, AlertTriangle, AlertCircle, PackageCheck, RefreshCw } from 'lucide-react';
import type { LiquidacionFinanciera, SemaforoCacesType } from '../types/budget.types';

interface BudgetLiquidationTabProps {
  liquidacion: LiquidacionFinanciera | null;
  loading: boolean;
  onRefresh: () => void;
}

const formatUsd = (val: number) =>
  `$${Number(val || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const SEMAFORO_META: Record<SemaforoCacesType, { label: string; badgeClass: string; icon: React.ReactNode }> = {
  VERDE: {
    label: 'VERDE (>= 70%)',
    badgeClass: 'badge-vercel-brand',
    icon: <ShieldCheck size={16} className="text-emerald-500 shrink-0" />
  },
  AMARILLO: {
    label: 'AMARILLO (40% - 69%)',
    badgeClass: 'badge-vercel-warning',
    icon: <AlertTriangle size={16} className="text-amber-500 shrink-0" />
  },
  ROJO: {
    label: 'ROJO (< 40%)',
    badgeClass: 'badge-vercel-neutral',
    icon: <AlertCircle size={16} className="text-error shrink-0" />
  }
};

export const BudgetLiquidationTab: React.FC<BudgetLiquidationTabProps> = ({
  liquidacion,
  loading,
  onRefresh
}) => {
  useEffect(() => {
    if (!liquidacion && !loading) {
      onRefresh();
    }
  }, [liquidacion, loading, onRefresh]);

  if (loading && !liquidacion) {
    return (
      <div className="p-8 text-center text-xs text-text-dim font-mono flex flex-col items-center gap-2">
        <RefreshCw size={18} className="animate-spin text-brand" />
        <span>Calculando liquidación financiera y activos inventariables...</span>
      </div>
    );
  }

  if (!liquidacion) {
    return (
      <div className="p-8 text-center space-y-3 border border-border-thin rounded-xl bg-surface">
        <p className="text-xs text-text-dim">No se pudo cargar la liquidación financiera del proyecto.</p>
        <button type="button" onClick={onRefresh} className="btn-vercel-secondary !h-8 !px-3 !text-xs cursor-pointer">
          Reintentar
        </button>
      </div>
    );
  }

  const planificado = liquidacion.presupuesto_planificado ?? liquidacion.presupuestoPlanificado ?? 0;
  const ejecutado = liquidacion.presupuesto_ejecutado ?? liquidacion.presupuestoEjecutado ?? 0;
  const desviacion = liquidacion.desviacion_monetaria ?? liquidacion.desviacionMonetaria ?? 0;
  const remanente = liquidacion.remanente_no_ejecutado ?? liquidacion.remanenteNoEjecutado ?? 0;
  const pct = liquidacion.porcentaje_ejecucion_global ?? liquidacion.porcentajeEjecucionGlobal ?? 0;
  const semaforo = (liquidacion.semaforo_caces ?? liquidacion.semaforoCaces ?? 'ROJO') as SemaforoCacesType;
  const criterio = liquidacion.criterio_auditoria ?? liquidacion.criterioAuditoria ?? '';
  const desglose = liquidacion.desglose_por_partida ?? liquidacion.desglosePorPartida ?? [];
  const activos = liquidacion.activos_inventariables ?? liquidacion.activosInventariables ?? [];

  const semMeta = SEMAFORO_META[semaforo] || SEMAFORO_META.ROJO;

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Criterio de Auditoría CACES */}
      <div className="p-4 rounded-xl border border-border-thin bg-surface-hover/30 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 max-w-3xl">
          {semMeta.icon}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider font-mono text-text-main">
                Dictamen Técnico de Ejecución (CACES)
              </span>
              <span className={`badge-vercel ${semMeta.badgeClass} !text-[9px]`}>
                {semMeta.label}
              </span>
            </div>
            <p className="text-xs text-text-dim leading-relaxed">{criterio}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="btn-vercel-secondary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* KPIs de Liquidación */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-border-thin bg-surface space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Planificado
          </span>
          <span className="text-sm font-mono font-bold text-text-main">{formatUsd(planificado)}</span>
        </div>
        <div className="p-3.5 rounded-xl border border-border-thin bg-surface space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Ejecutado Real
          </span>
          <span className="text-sm font-mono font-bold text-text-main">{formatUsd(ejecutado)}</span>
        </div>
        <div className="p-3.5 rounded-xl border border-border-thin bg-surface space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Remanente / Saldo
          </span>
          <span className="text-sm font-mono font-bold text-emerald-500">{formatUsd(remanente)}</span>
        </div>
        <div className="p-3.5 rounded-xl border border-border-thin bg-surface space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Desviación / Cumplimiento
          </span>
          <span className="text-sm font-mono font-bold text-text-main">
            {formatUsd(desviacion)} <span className="text-xs text-text-dim">({pct.toFixed(1)}%)</span>
          </span>
        </div>
      </div>

      {/* Desglose de Liquidación por Partida */}
      <div className="space-y-2.5">
        <span className="text-[11px] font-bold text-text-main uppercase tracking-wider font-mono block">
          1. Desglose de Cumplimiento por Partida
        </span>
        <div className="border border-border-thin rounded-xl overflow-hidden bg-surface">
          {desglose.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-hover/50 border-b border-border-thin text-[9px] font-bold text-text-dim uppercase tracking-wider font-mono">
                    <th className="p-3">Categoría / Partida</th>
                    <th className="p-3">Detalle</th>
                    <th className="p-3 text-right">Planificado</th>
                    <th className="p-3 text-right">Ejecutado</th>
                    <th className="p-3 text-right">Remanente</th>
                    <th className="p-3 text-right">Cumplimiento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-thin/40 text-[11px]">
                  {desglose.map((row, idx) => {
                    const partida = row.id_partida ?? row.idPartida;
                    const rem = row.saldo_remanente ?? row.saldoRemanente ?? 0;
                    const cump = row.porcentaje_cumplimiento ?? row.porcentajeCumplimiento ?? 0;
                    return (
                      <tr key={`${row.detalle}-${idx}`} className="hover:bg-surface-hover/30 transition-colors">
                        <td className="p-3 font-semibold text-text-main">
                          <div>{row.categoria}</div>
                          {partida && <span className="text-[9px] font-mono text-text-dim">Partida: {partida}</span>}
                        </td>
                        <td className="p-3 text-text-main">{row.detalle}</td>
                        <td className="p-3 text-right font-mono text-text-dim">{formatUsd(row.planificado)}</td>
                        <td className="p-3 text-right font-mono font-bold text-text-main">{formatUsd(row.ejecutado)}</td>
                        <td className={`p-3 text-right font-mono font-bold ${rem < 0 ? 'text-error' : 'text-emerald-500'}`}>
                          {formatUsd(rem)}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-text-main">{cump.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-text-dim">
              No existen partidas presupuestarias registradas para liquidar.
            </div>
          )}
        </div>
      </div>

      {/* Activos Fijos Inventariables */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <PackageCheck size={14} className="text-brand" />
          <span className="text-[11px] font-bold text-text-main uppercase tracking-wider font-mono">
            2. Bienes y Activos Fijos Inventariables (Acta Entrega-Recepción ISTPET)
          </span>
          <span className="badge-vercel badge-vercel-neutral !text-[9px]">
            {activos.length} {activos.length === 1 ? 'bien' : 'bienes'}
          </span>
        </div>
        <div className="border border-border-thin rounded-xl overflow-hidden bg-surface">
          {activos.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-hover/50 border-b border-border-thin text-[9px] font-bold text-text-dim uppercase tracking-wider font-mono">
                    <th className="p-3">Bien / Equipo</th>
                    <th className="p-3 text-center">Cant.</th>
                    <th className="p-3 text-right">Valor Total</th>
                    <th className="p-3">Factura / RUC</th>
                    <th className="p-3">Fecha Adq.</th>
                    <th className="p-3">Estado Custodia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-thin/40 text-[11px]">
                  {activos.map((act, idx) => {
                    const idItem = act.id_item ?? act.idItem ?? idx;
                    const total = act.valor_total ?? act.valorTotal ?? 0;
                    const factura = act.numero_factura ?? act.numeroFactura ?? 'Pendiente';
                    const ruc = act.ruc_proveedor ?? act.rucProveedor;
                    const fecha = act.fecha_adquisicion ?? act.fechaAdquisicion ?? '-';
                    const custodia = act.estado_custodia ?? act.estadoCustodia ?? 'Entregado a ISTPET';
                    return (
                      <tr key={idItem} className="hover:bg-surface-hover/30 transition-colors">
                        <td className="p-3">
                          <div className="font-semibold text-text-main">{act.detalle}</div>
                          <div className="text-[10px] text-text-dim">{act.categoria}</div>
                        </td>
                        <td className="p-3 text-center font-mono font-bold text-text-main">{act.cantidad}</td>
                        <td className="p-3 text-right font-mono font-bold text-text-main">{formatUsd(total)}</td>
                        <td className="p-3 font-mono text-[10px] text-text-dim">
                          <div>{factura}</div>
                          {ruc && <div>RUC: {ruc}</div>}
                        </td>
                        <td className="p-3 font-mono text-text-dim whitespace-nowrap">{fecha}</td>
                        <td className="p-3 text-text-dim text-[10px]">{custodia}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-text-dim">
              No se han marcado partidas como Bienes de Capital / Activos Fijos Inventariables.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
