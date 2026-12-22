import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Award } from 'lucide-react';
import { scheduleService } from '../../../modules/schedule/services/scheduleService';
import type { CronogramaGlobalResumen, SemaforoPlazoType } from '../../../modules/schedule/types/schedule.types';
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

interface AnalyticsGlobalScheduleTabProps {
  period: string;
  carrera: string;
}

export const AnalyticsGlobalScheduleTab: React.FC<AnalyticsGlobalScheduleTabProps> = ({
  period,
  carrera
}) => {
  const [data, setData] = useState<CronogramaGlobalResumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalidad, setModalidad] = useState<string>('TODAS');
  const [estado, setEstado] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadGlobalSchedule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await scheduleService.getCronogramaGlobal({
        period,
        carrera,
        modalidad,
        estado
      });
      setData(res);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'No se pudo cargar el consolidado global de cronogramas.'));
    } finally {
      setLoading(false);
    }
  }, [period, carrera, modalidad, estado]);

  useEffect(() => {
    let cancelled = false;
    scheduleService
      .getCronogramaGlobal({ period, carrera, modalidad, estado })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(extractApiErrorMessage(err, 'No se pudo cargar el consolidado global de cronogramas.'));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [period, carrera, modalidad, estado]);

  const proyectos = filterAnalyticsProjects(data?.proyectos, searchQuery);

  const totalProyectos = data?.total_proyectos ?? data?.totalProyectos ?? 0;
  const alDia = data?.proyectos_al_dia ?? data?.proyectosAlDia ?? 0;
  const conRetraso = data?.proyectos_con_retraso ?? data?.proyectosConRetraso ?? 0;
  const criticos = data?.proyectos_criticos ?? data?.proyectosCriticos ?? 0;
  const totalAct = data?.total_actividades ?? data?.totalActividades ?? 0;
  const compAct = data?.actividades_completadas ?? data?.actividadesCompletadas ?? 0;
  const atrasAct = data?.actividades_atrasadas ?? data?.actividadesAtrasadas ?? 0;
  const pctGlobal = data?.porcentaje_avance_global ?? data?.porcentajeAvanceGlobal ?? 0;
  const hitosTot = data?.hitos_caces_totales ?? data?.hitosCacesTotales ?? 0;
  const hitosCump = data?.hitos_caces_cumplidos ?? data?.hitosCacesCumplidos ?? 0;
  const semaforo = (data?.semaforo_global ?? data?.semaforoGlobal ?? 'VERDE') as SemaforoPlazoType;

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
      'FechaInicio',
      'FechaFin',
      'TotalActividades',
      'Completadas',
      'EnCurso',
      'Atrasadas',
      'AvancePorcentaje',
      'HitosCacesCumplidos',
      'HitosCacesTotales',
      'SemaforoPlazos'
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
        escapeCsvCell(p.fecha_inicio ?? p.fechaInicio),
        escapeCsvCell(p.fecha_fin ?? p.fechaFin),
        p.total_actividades ?? p.totalActividades ?? 0,
        p.completadas ?? 0,
        p.en_curso ?? p.enCurso ?? 0,
        p.atrasadas ?? 0,
        (p.porcentaje_avance ?? p.porcentajeAvance ?? 0).toFixed(2),
        p.hitos_caces_cumplidos ?? p.hitosCacesCumplidos ?? 0,
        p.hitos_caces_totales ?? p.hitosCacesTotales ?? 0,
        escapeCsvCell(p.semaforo_plazos ?? p.semaforoPlazos)
      ].join(',')
    );

    downloadCsvFile(
      `Cronograma_Global_DIITRA_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <AnalyticsGlobalReportShell
      icon={Calendar}
      title="Seguimiento Global de Cronogramas e Hitos CACES"
      description="Monitoreo institucional de cumplimiento de plazos (§7), actividades retrasadas y entregables CACES en Investigación e Innovación."
      loadingMessage="Consolidando cronogramas e hitos CACES..."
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
        void loadGlobalSchedule();
      }}
      onExportCsv={handleExportCsv}
      canExport={proyectos.length > 0}
      kpis={
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bento-card static p-4 space-y-1">
            <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
              Avance Promedio
            </span>
            <span className={`text-base font-mono font-bold block ${SEMAFORO_TEXT_CLASS[semaforo]}`}>
              {pctGlobal.toFixed(1)}%
            </span>
            <span className="text-[10px] text-text-dim font-mono">{totalProyectos} proyectos</span>
          </div>

          <div className="bento-card static p-4 space-y-1">
            <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
              Proyectos Al Día
            </span>
            <span className="text-base font-mono font-bold text-emerald-500 block">{alDia}</span>
            <span className="text-[10px] text-text-dim font-mono">
              Riesgo: {conRetraso} • Críticos: {criticos}
            </span>
          </div>

          <div className="bento-card static p-4 space-y-1">
            <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
              Actividades Cumplidas
            </span>
            <span className="text-base font-mono font-bold text-text-main block">
              {compAct} <span className="text-xs font-normal text-text-dim">/ {totalAct}</span>
            </span>
            <span className="text-[10px] text-text-dim font-mono">
              {totalAct > 0 ? `${Math.round((compAct / totalAct) * 100)}% completadas` : 'Sin tareas'}
            </span>
          </div>

          <div className="bento-card static p-4 space-y-1">
            <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
              Actividades Atrasadas
            </span>
            <span className={`text-base font-mono font-bold block ${atrasAct > 0 ? 'text-error' : 'text-emerald-500'}`}>
              {atrasAct}
            </span>
            <span className="text-[10px] text-text-dim font-mono">Plazos vencidos</span>
          </div>

          <div className="bento-card static p-4 space-y-1">
            <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
              Hitos CACES
            </span>
            <span className="text-base font-mono font-bold text-amber-500 flex items-center gap-1.5">
              <Award size={14} />
              <span>
                {hitosCump} <span className="text-xs font-normal text-text-dim">/ {hitosTot}</span>
              </span>
            </span>
            <span className="text-[10px] text-text-dim font-mono">Entregables clave</span>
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
                <th className="p-3 text-center">Tareas</th>
                <th className="p-3 text-center">Atrasadas</th>
                <th className="p-3 text-center">Hitos CACES</th>
                <th className="p-3 text-right">Avance</th>
                <th className="p-3 text-right print:hidden">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-thin/40 text-[11px]">
              {proyectos.map((p) => {
                const cod = p.codigo_institucional ?? p.codigoInstitucional ?? '';
                const dir = p.director_nombre ?? p.directorNombre ?? 'Sin asignar';
                const tot = p.total_actividades ?? p.totalActividades ?? 0;
                const pct = p.porcentaje_avance ?? p.porcentajeAvance ?? 0;
                const hTot = p.hitos_caces_totales ?? p.hitosCacesTotales ?? 0;
                const hCump = p.hitos_caces_cumplidos ?? p.hitosCacesCumplidos ?? 0;
                const sem = (p.semaforo_plazos ?? p.semaforoPlazos ?? 'VERDE') as SemaforoPlazoType;
                const isInnov = (p.modalidad || '').toUpperCase().includes('INNOV');
                const schedUrl = isInnov
                  ? `/innovacion/cronograma/${p.uuid}`
                  : `/investigacion/cronograma/${p.uuid}`;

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
                    <td className="p-3 text-center font-mono text-text-main">
                      {p.completadas} / {tot}
                    </td>
                    <td className={`p-3 text-center font-mono font-bold ${p.atrasadas > 0 ? 'text-error' : 'text-emerald-500'}`}>
                      {p.atrasadas}
                    </td>
                    <td className="p-3 text-center font-mono text-amber-500 font-bold">
                      {hCump} / {hTot}
                    </td>
                    <td className={`p-3 text-right font-mono font-bold ${SEMAFORO_TEXT_CLASS[sem]}`}>
                      {pct.toFixed(1)}%
                    </td>
                    <AnalyticsProjectOpenLinkCell to={schedUrl} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-8 text-center text-xs text-text-dim">
          No se encontraron proyectos con cronograma para los filtros seleccionados.
        </div>
      )}
    </AnalyticsGlobalReportShell>
  );
};
