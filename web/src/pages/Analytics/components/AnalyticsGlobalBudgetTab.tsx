import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  DollarSign,
  Download,
  Printer,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  Search
} from 'lucide-react';
import { budgetService } from '../../../modules/budget/services/budgetService';
import type { PresupuestoGlobalResumen, SemaforoCacesType } from '../../../modules/budget/types/budget.types';

interface AnalyticsGlobalBudgetTabProps {
  period: string;
  carrera: string;
}

const formatUsd = (val: number) =>
  `$${Number(val || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const SEMAFORO_TEXT: Record<SemaforoCacesType, string> = {
  VERDE: 'text-emerald-500',
  AMARILLO: 'text-amber-500',
  ROJO: 'text-error'
};

export const AnalyticsGlobalBudgetTab: React.FC<AnalyticsGlobalBudgetTabProps> = ({
  period,
  carrera
}) => {
  const [data, setData] = useState<PresupuestoGlobalResumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalidad, setModalidad] = useState<string>('TODAS');
  const [estado, setEstado] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadGlobalBudget = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await budgetService.getPresupuestoGlobal({
        period,
        carrera,
        modalidad,
        estado
      });
      setData(res);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      setError(msg || 'No se pudo cargar el consolidado presupuestario global.');
    } finally {
      setLoading(false);
    }
  }, [period, carrera, modalidad, estado]);

  useEffect(() => {
    let cancelled = false;
    budgetService
      .getPresupuestoGlobal({ period, carrera, modalidad, estado })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg =
            err && typeof err === 'object' && 'response' in err
              ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
              : undefined;
          setError(msg || 'No se pudo cargar el consolidado presupuestario global.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [period, carrera, modalidad, estado]);

  const proyectos = (data?.proyectos || []).filter(p => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const cod = (p.codigo_institucional ?? p.codigoInstitucional ?? '').toLowerCase();
    const dir = (p.director_nombre ?? p.directorNombre ?? '').toLowerCase();
    return p.titulo.toLowerCase().includes(q) || cod.includes(q) || dir.includes(q);
  });

  const totalPlanificado = data?.total_planificado ?? data?.totalPlanificado ?? 0;
  const totalFinIstpet = data?.total_financiado_istpet ?? data?.totalFinanciadoIstpet ?? 0;
  const totalFinContraparte = data?.total_financiado_contraparte ?? data?.totalFinanciadoContraparte ?? 0;
  const totalFinOtras = data?.total_financiado_otras ?? data?.totalFinanciadoOtras ?? 0;
  const totalFinanciado = data?.total_financiado ?? data?.totalFinanciado ?? 0;
  const totalEjecutado = data?.total_ejecutado ?? data?.totalEjecutado ?? 0;
  const saldoDisponible = data?.saldo_disponible ?? data?.saldoDisponible ?? 0;
  const pctGlobal = data?.porcentaje_ejecucion_global ?? data?.porcentajeEjecucionGlobal ?? 0;
  const semaforo = (data?.semaforo_caces ?? data?.semaforoCaces ?? 'ROJO') as SemaforoCacesType;
  const totalCapital = data?.total_gasto_capital ?? data?.totalGastoCapital ?? 0;
  const totalCorriente = data?.total_gasto_corriente ?? data?.totalGastoCorriente ?? 0;
  const totalProyectos = data?.total_proyectos ?? data?.totalProyectos ?? 0;
  const totalComprobantes = data?.total_comprobantes ?? data?.totalComprobantes ?? 0;

  const handleExportCsv = () => {
    if (!proyectos.length) return;
    const headers = [
      'Codigo',
      'Titulo',
      'Modalidad',
      'Estado',
      'Carrera',
      'Periodo',
      'Director',
      'Planificado',
      'Financiado',
      'Ejecutado',
      'Saldo',
      'PorcentajeEjecucion',
      'SemaforoCACES',
      'GastoCapital',
      'GastoCorriente',
      'Partidas',
      'Comprobantes'
    ];
    const escapeCsv = (val: string | number | null | undefined) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };
    const rows = proyectos.map(p => [
      escapeCsv(p.codigo_institucional ?? p.codigoInstitucional),
      escapeCsv(p.titulo),
      escapeCsv(p.modalidad),
      escapeCsv(p.estado),
      escapeCsv(p.carrera),
      escapeCsv(p.periodo),
      escapeCsv(p.director_nombre ?? p.directorNombre),
      (p.planificado || 0).toFixed(2),
      (p.financiado || 0).toFixed(2),
      (p.ejecutado || 0).toFixed(2),
      (p.saldo || 0).toFixed(2),
      (p.porcentaje_ejecucion ?? p.porcentajeEjecucion ?? 0).toFixed(2),
      escapeCsv(p.semaforo_caces ?? p.semaforoCaces),
      (p.gasto_capital ?? p.gastoCapital ?? 0).toFixed(2),
      (p.gasto_corriente ?? p.gastoCorriente ?? 0).toFixed(2),
      p.total_partidas ?? p.totalPartidas ?? 0,
      p.total_comprobantes ?? p.totalComprobantes ?? 0
    ].join(','));

    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Presupuesto_Global_DIITRA_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="bento-card static p-10 text-center space-y-2">
        <RefreshCw size={20} className="animate-spin text-brand mx-auto" />
        <p className="text-xs text-text-dim font-mono">Consolidando presupuestos de investigación e innovación...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabecera y Controles */}
      <div className="bento-card static p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <DollarSign size={16} className="text-brand" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-text-main">
                Presupuesto Global Institucional (Investigación e Innovación)
              </h3>
            </div>
            <p className="text-xs text-text-dim mt-0.5">
              Consolidado de planificación (§4), fuentes de financiamiento y ejecución devengada por proyecto para auditoría y reportes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={loadGlobalBudget}
              disabled={loading}
              className="btn-vercel-secondary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!proyectos.length}
              className="btn-vercel-secondary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={12} />
              <span>Exportar CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-vercel-primary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={12} />
              <span>Imprimir Reporte</span>
            </button>
          </div>
        </div>

        {/* Filtros adicionales */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border-thin print:hidden">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por código, título o director..."
              className="w-full bg-surface-hover border border-border-thin rounded-lg pl-8 pr-3 py-1.5 text-xs text-text-main focus:outline-none focus:border-brand"
            />
          </div>
          <select
            value={modalidad}
            onChange={(e) => setModalidad(e.target.value)}
            className="bg-surface-hover border border-border-thin rounded-lg px-3 py-1.5 text-xs text-text-main focus:outline-none focus:border-brand"
          >
            <option value="TODAS">Todas las modalidades</option>
            <option value="INVESTIGACION">Investigación</option>
            <option value="INNOVACION">Innovación</option>
          </select>
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
            className="bg-surface-hover border border-border-thin rounded-lg px-3 py-1.5 text-xs text-text-main focus:outline-none focus:border-brand"
          >
            <option value="TODOS">Todos los estados</option>
            <option value="En Ejecución">En Ejecución</option>
            <option value="Aprobado">Aprobado</option>
            <option value="Finalizado">Finalizado</option>
            <option value="Enviado">Enviado</option>
            <option value="En Revisión">En Revisión</option>
            <option value="Borrador">Borrador</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-xs flex items-center gap-2">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPIs Consolidados */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bento-card static p-4 space-y-1">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
            Planificado Global
          </span>
          <span className="text-base font-mono font-bold text-text-main block">{formatUsd(totalPlanificado)}</span>
          <span className="text-[10px] text-text-dim font-mono">{totalProyectos} proyectos</span>
        </div>

        <div className="bento-card static p-4 space-y-1">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
            Financiado Total
          </span>
          <span className="text-base font-mono font-bold text-text-main block">{formatUsd(totalFinanciado)}</span>
          <span className="text-[10px] text-text-dim font-mono">
            ISTPET: {formatUsd(totalFinIstpet)}
          </span>
        </div>

        <div className="bento-card static p-4 space-y-1">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
            Contraparte / Otras
          </span>
          <span className="text-base font-mono font-bold text-text-main block">
            {formatUsd(totalFinContraparte + totalFinOtras)}
          </span>
          <span className="text-[10px] text-text-dim font-mono">
            Emp: {formatUsd(totalFinContraparte)}
          </span>
        </div>

        <div className="bento-card static p-4 space-y-1">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
            Ejecutado Devengado
          </span>
          <span className="text-base font-mono font-bold text-text-main block">{formatUsd(totalEjecutado)}</span>
          <span className="text-[10px] text-text-dim font-mono">{totalComprobantes} comprobantes</span>
        </div>

        <div className="bento-card static p-4 space-y-1">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
            Saldo Remanente
          </span>
          <span className={`text-base font-mono font-bold block ${saldoDisponible < 0 ? 'text-error' : 'text-emerald-500'}`}>
            {formatUsd(saldoDisponible)}
          </span>
          <span className="text-[10px] text-text-dim font-mono">
            Cap: {formatUsd(totalCapital)} / Corr: {formatUsd(totalCorriente)}
          </span>
        </div>

        <div className="bento-card static p-4 space-y-1">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
            Ejecución CACES
          </span>
          <span className={`text-base font-mono font-bold block ${SEMAFORO_TEXT[semaforo]}`}>
            {pctGlobal.toFixed(1)}% ({semaforo})
          </span>
          <div className="w-full bg-surface-hover h-1.5 rounded-full overflow-hidden mt-1">
            <div className="bg-brand h-full" style={{ width: `${Math.min(100, Math.max(0, pctGlobal))}%` }} />
          </div>
        </div>
      </div>

      {/* Tabla Detallada por Proyecto */}
      <div className="bento-card static overflow-hidden">
        {proyectos.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-hover/50 border-b border-border-thin text-[9px] font-bold text-text-dim uppercase tracking-wider font-mono">
                  <th className="p-3">Proyecto / Director</th>
                  <th className="p-3">Modalidad / Estado</th>
                  <th className="p-3 text-right">Planificado</th>
                  <th className="p-3 text-right">Financiado</th>
                  <th className="p-3 text-right">Ejecutado</th>
                  <th className="p-3 text-right">Saldo</th>
                  <th className="p-3 text-right">Ejecución</th>
                  <th className="p-3 text-right print:hidden">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-thin/40 text-[11px]">
                {proyectos.map(p => {
                  const cod = p.codigo_institucional ?? p.codigoInstitucional ?? '';
                  const dir = p.director_nombre ?? p.directorNombre ?? 'Sin asignar';
                  const pct = p.porcentaje_ejecucion ?? p.porcentajeEjecucion ?? 0;
                  const sem = (p.semaforo_caces ?? p.semaforoCaces ?? 'ROJO') as SemaforoCacesType;
                  const isInnov = (p.modalidad || '').toUpperCase().includes('INNOV');
                  const budgetUrl = isInnov
                    ? `/innovacion/presupuesto/${p.uuid}`
                    : `/investigacion/presupuesto/${p.uuid}`;

                  return (
                    <tr key={p.uuid} className="hover:bg-surface-hover/30 transition-colors">
                      <td className="p-3 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-brand">{cod}</span>
                          {p.carrera && <span className="text-[10px] text-text-dim">• {p.carrera}</span>}
                        </div>
                        <div className="font-semibold text-text-main mt-0.5">{p.titulo}</div>
                        <div className="text-[10px] text-text-dim">Dir: {dir}</div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-semibold text-text-main text-[10px]">
                          {isInnov ? 'Innovación' : 'Investigación'}
                        </div>
                        <span className="badge-vercel badge-vercel-neutral !text-[9px] mt-0.5">{p.estado}</span>
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-text-main">{formatUsd(p.planificado)}</td>
                      <td className="p-3 text-right font-mono text-text-dim">{formatUsd(p.financiado)}</td>
                      <td className="p-3 text-right font-mono font-bold text-text-main">{formatUsd(p.ejecutado)}</td>
                      <td className={`p-3 text-right font-mono font-bold ${p.saldo < 0 ? 'text-error' : 'text-emerald-500'}`}>
                        {formatUsd(p.saldo)}
                      </td>
                      <td className={`p-3 text-right font-mono font-bold ${SEMAFORO_TEXT[sem]}`}>
                        {pct.toFixed(1)}%
                      </td>
                      <td className="p-3 text-right print:hidden">
                        <Link
                          to={budgetUrl}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand hover:underline no-underline"
                        >
                          <span>Abrir</span>
                          <ExternalLink size={11} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-text-dim">
            No se encontraron proyectos con presupuesto para los filtros seleccionados.
          </div>
        )}
      </div>
    </div>
  );
};
