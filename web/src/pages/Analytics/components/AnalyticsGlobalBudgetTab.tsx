import React, { useState, useEffect, useCallback } from 'react';
import { DollarSign } from 'lucide-react';
import { budgetService } from '../../../modules/budget/services/budgetService';
import type { PresupuestoGlobalResumen, SemaforoCacesType } from '../../../modules/budget/types/budget.types';
import {
  AnalyticsGlobalReportShell,
  AnalyticsProjectIdentityCells,
  AnalyticsProjectOpenLinkCell,
  SEMAFORO_TEXT_CLASS,
  downloadCsvFile,
  escapeCsvCell,
  extractApiErrorMessage,
  filterAnalyticsProjects
} from './AnalyticsGlobalReportShell';

interface AnalyticsGlobalBudgetTabProps {
  period: string;
  carrera: string;
}

const formatUsd = (val: number) =>
  `$${Number(val || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
      setError(extractApiErrorMessage(err, 'No se pudo cargar el consolidado presupuestario global.'));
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
          setError(extractApiErrorMessage(err, 'No se pudo cargar el consolidado presupuestario global.'));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [period, carrera, modalidad, estado]);

  const proyectos = filterAnalyticsProjects(data?.proyectos, searchQuery);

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
    const rows = proyectos.map((p) =>
      [
        escapeCsvCell(p.codigo_institucional ?? p.codigoInstitucional),
        escapeCsvCell(p.titulo),
        escapeCsvCell(p.modalidad),
        escapeCsvCell(p.estado),
        escapeCsvCell(p.carrera),
        escapeCsvCell(p.periodo),
        escapeCsvCell(p.director_nombre ?? p.directorNombre),
        (p.planificado || 0).toFixed(2),
        (p.financiado || 0).toFixed(2),
        (p.ejecutado || 0).toFixed(2),
        (p.saldo || 0).toFixed(2),
        (p.porcentaje_ejecucion ?? p.porcentajeEjecucion ?? 0).toFixed(2),
        escapeCsvCell(p.semaforo_caces ?? p.semaforoCaces),
        (p.gasto_capital ?? p.gastoCapital ?? 0).toFixed(2),
        (p.gasto_corriente ?? p.gastoCorriente ?? 0).toFixed(2),
        p.total_partidas ?? p.totalPartidas ?? 0,
        p.total_comprobantes ?? p.totalComprobantes ?? 0
      ].join(',')
    );

    downloadCsvFile(
      `Presupuesto_Global_DIITRA_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <AnalyticsGlobalReportShell
      icon={DollarSign}
      title="Presupuesto Global Institucional (Investigación e Innovación)"
      description="Consolidado de planificación (§4), fuentes de financiamiento y ejecución devengada por proyecto para auditoría y reportes."
      loadingMessage="Consolidando presupuestos de investigación e innovación..."
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      modalidad={modalidad}
      onModalidadChange={setModalidad}
      estado={estado}
      onEstadoChange={setEstado}
      onRefresh={() => {
        void loadGlobalBudget();
      }}
      onExportCsv={handleExportCsv}
      canExport={proyectos.length > 0}
      kpis={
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
            <span className={`text-base font-mono font-bold block ${SEMAFORO_TEXT_CLASS[semaforo]}`}>
              {pctGlobal.toFixed(1)}% ({semaforo})
            </span>
            <div className="w-full bg-surface-hover h-1.5 rounded-full overflow-hidden mt-1">
              <div className="bg-brand h-full" style={{ width: `${Math.min(100, Math.max(0, pctGlobal))}%` }} />
            </div>
          </div>
        </div>
      }
    >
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
              {proyectos.map((p) => {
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
                    <AnalyticsProjectIdentityCells
                      codigo={cod}
                      carrera={p.carrera}
                      titulo={p.titulo}
                      director={dir}
                      isInnovacion={isInnov}
                      estado={p.estado}
                    />
                    <td className="p-3 text-right font-mono font-bold text-text-main">{formatUsd(p.planificado)}</td>
                    <td className="p-3 text-right font-mono text-text-dim">{formatUsd(p.financiado)}</td>
                    <td className="p-3 text-right font-mono font-bold text-text-main">{formatUsd(p.ejecutado)}</td>
                    <td className={`p-3 text-right font-mono font-bold ${p.saldo < 0 ? 'text-error' : 'text-emerald-500'}`}>
                      {formatUsd(p.saldo)}
                    </td>
                    <td className={`p-3 text-right font-mono font-bold ${SEMAFORO_TEXT_CLASS[sem]}`}>
                      {pct.toFixed(1)}%
                    </td>
                    <AnalyticsProjectOpenLinkCell to={budgetUrl} />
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
    </AnalyticsGlobalReportShell>
  );
};
