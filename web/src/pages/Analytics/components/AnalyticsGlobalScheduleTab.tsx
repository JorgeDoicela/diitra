import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Download,
  Printer,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  Search,
  Award
} from 'lucide-react';
import { scheduleService } from '../../../modules/schedule/services/scheduleService';
import type { CronogramaGlobalResumen, SemaforoPlazoType } from '../../../modules/schedule/types/schedule.types';

interface AnalyticsGlobalScheduleTabProps {
  period: string;
  carrera: string;
}

const SEMAFORO_TEXT: Record<SemaforoPlazoType, string> = {
  VERDE: 'text-emerald-500',
  AMARILLO: 'text-amber-500',
  ROJO: 'text-error'
};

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
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      setError(msg || 'No se pudo cargar el consolidado global de cronogramas.');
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
          const msg =
            err && typeof err === 'object' && 'response' in err
              ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
              : undefined;
          setError(msg || 'No se pudo cargar el consolidado global de cronogramas.');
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
    const escapeCsv = (val: string | number | null | undefined) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = proyectos.map(p => [
      escapeCsv(p.codigo_institucional ?? p.codigoInstitucional),
      escapeCsv(p.titulo),
      escapeCsv(p.modalidad),
      escapeCsv(p.estado),
      escapeCsv(p.carrera),
      escapeCsv(p.periodo),
      escapeCsv(p.director_nombre ?? p.directorNombre),
      escapeCsv(p.fecha_inicio ?? p.fechaInicio),
      escapeCsv(p.fecha_fin ?? p.fechaFin),
      p.total_actividades ?? p.totalActividades ?? 0,
      p.completadas ?? 0,
      p.en_curso ?? p.enCurso ?? 0,
      p.atrasadas ?? 0,
      (p.porcentaje_avance ?? p.porcentajeAvance ?? 0).toFixed(2),
      p.hitos_caces_cumplidos ?? p.hitosCacesCumplidos ?? 0,
      p.hitos_caces_totales ?? p.hitosCacesTotales ?? 0,
      escapeCsv(p.semaforo_plazos ?? p.semaforoPlazos)
    ].join(','));

    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Cronograma_Global_DIITRA_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="bento-card static p-10 text-center space-y-2">
        <RefreshCw size={20} className="animate-spin text-brand mx-auto" />
        <p className="text-xs text-text-dim font-mono">Consolidando cronogramas e hitos CACES...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bento-card static p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-brand" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-text-main">
                Seguimiento Global de Cronogramas e Hitos CACES
              </h3>
            </div>
            <p className="text-xs text-text-dim mt-0.5">
              Monitoreo institucional de cumplimiento de plazos (§7), actividades retrasadas y entregables CACES en Investigación e Innovación.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={loadGlobalSchedule}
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
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bento-card static p-4 space-y-1">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider font-mono block">
            Avance Promedio
          </span>
          <span className={`text-base font-mono font-bold block ${SEMAFORO_TEXT[semaforo]}`}>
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

      {/* Tabla Consolidada por Proyecto */}
      <div className="bento-card static overflow-hidden">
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
                {proyectos.map(p => {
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
                      <td className="p-3 text-center font-mono text-text-main">
                        {p.completadas} / {tot}
                      </td>
                      <td className={`p-3 text-center font-mono font-bold ${p.atrasadas > 0 ? 'text-error' : 'text-emerald-500'}`}>
                        {p.atrasadas}
                      </td>
                      <td className="p-3 text-center font-mono text-amber-500 font-bold">
                        {hCump} / {hTot}
                      </td>
                      <td className={`p-3 text-right font-mono font-bold ${SEMAFORO_TEXT[sem]}`}>
                        {pct.toFixed(1)}%
                      </td>
                      <td className="p-3 text-right print:hidden">
                        <Link
                          to={schedUrl}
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
            No se encontraron proyectos con cronograma para los filtros seleccionados.
          </div>
        )}
      </div>
    </div>
  );
};
