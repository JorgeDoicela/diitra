import React from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Printer,
  RefreshCw,
  AlertCircle,
  Search,
  ExternalLink
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type SemaforoLevel = 'VERDE' | 'AMARILLO' | 'ROJO';

export const SEMAFORO_TEXT_CLASS: Record<SemaforoLevel, string> = {
  VERDE: 'text-emerald-500',
  AMARILLO: 'text-amber-500',
  ROJO: 'text-error'
};

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  const msg =
    err && typeof err === 'object' && 'response' in err
      ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
      : undefined;
  return msg || fallback;
}

export function escapeCsvCell(val: string | number | null | undefined): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function downloadCsvFile(filename: string, headers: string[], rows: string[]): void {
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export interface AnalyticsProjectSearchable {
  titulo: string;
  codigo_institucional?: string | null;
  codigoInstitucional?: string | null;
  director_nombre?: string | null;
  directorNombre?: string | null;
}

export function filterAnalyticsProjects<T extends AnalyticsProjectSearchable>(
  proyectos: T[] | undefined,
  searchQuery: string
): T[] {
  const q = searchQuery.trim().toLowerCase();
  if (!proyectos?.length) return [];
  if (!q) return proyectos;
  return proyectos.filter((p) => {
    const cod = (p.codigo_institucional ?? p.codigoInstitucional ?? '').toLowerCase();
    const dir = (p.director_nombre ?? p.directorNombre ?? '').toLowerCase();
    return p.titulo.toLowerCase().includes(q) || cod.includes(q) || dir.includes(q);
  });
}

interface AnalyticsProjectIdentityCellsProps {
  codigo: string;
  carrera?: string | null;
  titulo: string;
  director: string;
  isInnovacion: boolean;
  estado: string;
}

export const AnalyticsProjectIdentityCells: React.FC<AnalyticsProjectIdentityCellsProps> = ({
  codigo,
  carrera,
  titulo,
  director,
  isInnovacion,
  estado
}) => (
  <>
    <td className="p-3 max-w-xs">
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[10px] font-bold text-brand">{codigo}</span>
        {carrera && <span className="text-[10px] text-text-dim">• {carrera}</span>}
      </div>
      <div className="font-semibold text-text-main mt-0.5">{titulo}</div>
      <div className="text-[10px] text-text-dim">Dir: {director}</div>
    </td>
    <td className="p-3 whitespace-nowrap">
      <div className="font-semibold text-text-main text-[10px]">
        {isInnovacion ? 'Innovación' : 'Investigación'}
      </div>
      <span className="badge-vercel badge-vercel-neutral !text-[9px] mt-0.5">{estado}</span>
    </td>
  </>
);

export const AnalyticsProjectOpenLinkCell: React.FC<{ to: string }> = ({ to }) => (
  <td className="p-3 text-right print:hidden">
    <Link
      to={to}
      className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand hover:underline no-underline"
    >
      <span>Abrir</span>
      <ExternalLink size={11} />
    </Link>
  </td>
);

interface AnalyticsGlobalReportShellProps {
  icon: LucideIcon;
  title: string;
  description: string;
  loadingMessage: string;
  loading: boolean;
  hasData: boolean;
  error: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  modalidad: string;
  onModalidadChange: (val: string) => void;
  estado: string;
  onEstadoChange: (val: string) => void;
  onRefresh: () => void;
  onExportCsv: () => void;
  canExport: boolean;
  kpis: React.ReactNode;
  children: React.ReactNode;
}

export const AnalyticsGlobalReportShell: React.FC<AnalyticsGlobalReportShellProps> = ({
  icon: Icon,
  title,
  description,
  loadingMessage,
  loading,
  hasData,
  error,
  searchQuery,
  onSearchChange,
  modalidad,
  onModalidadChange,
  estado,
  onEstadoChange,
  onRefresh,
  onExportCsv,
  canExport,
  kpis,
  children
}) => {
  if (loading && !hasData) {
    return (
      <div className="bento-card static p-10 text-center space-y-2">
        <RefreshCw size={20} className="animate-spin text-brand mx-auto" />
        <p className="text-xs text-text-dim font-mono">{loadingMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bento-card static p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Icon size={16} className="text-brand" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-text-main">
                {title}
              </h3>
            </div>
            <p className="text-xs text-text-dim mt-0.5">{description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="btn-vercel-secondary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              disabled={!canExport}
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
              aria-label="Buscar por código, título o director"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar por código, título o director..."
              className="w-full bg-surface-hover border border-border-thin rounded-lg pl-8 pr-3 py-1.5 text-xs text-text-main focus:outline-none focus:border-brand"
            />
          </div>
          <select
            aria-label="Filtrar por modalidad"
            value={modalidad}
            onChange={(e) => onModalidadChange(e.target.value)}
            className="bg-surface-hover border border-border-thin rounded-lg px-3 py-1.5 text-xs text-text-main focus:outline-none focus:border-brand"
          >
            <option value="TODAS">Todas las modalidades</option>
            <option value="INVESTIGACION">Investigación</option>
            <option value="INNOVACION">Innovación</option>
          </select>
          <select
            aria-label="Filtrar por estado"
            value={estado}
            onChange={(e) => onEstadoChange(e.target.value)}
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

      {kpis}

      <div className="bento-card static overflow-hidden">{children}</div>
    </div>
  );
};
