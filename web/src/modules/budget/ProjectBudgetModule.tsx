import React, { useState } from 'react';
import {
  DollarSign,
  Receipt,
  Coins,
  Layers,
  Users,
  User,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Lock
} from 'lucide-react';
import { useProjectBudget } from './hooks/useProjectBudget';
import { BudgetResourcesTab } from './components/BudgetResourcesTab';
import { BudgetExpensesTab } from './components/BudgetExpensesTab';
import { BudgetLiquidationTab } from './components/BudgetLiquidationTab';
import { BudgetReportModal } from './components/BudgetReportModal';
import type { RolAccesoPresupuesto, SemaforoCacesType } from './types/budget.types';

export interface ProjectBudgetModuleProps {
  projectUuid: string;
  projectTitle?: string;
  modalidad?: string;
  modalidadEquipo?: 'INDIVIDUAL' | 'EQUIPO' | 'GRUPO' | string;
  grupoInvestigacion?: string | null;
  directorNombre?: string;
  defaultTab?: 'recursos' | 'egresos' | 'liquidacion';
  readOnly?: boolean;
  className?: string;
}

const ROL_LABELS: Record<RolAccesoPresupuesto, string> = {
  ADMIN: 'Supervisión DIITRA',
  DIRECTOR: 'Director/a de Proyecto',
  CO_INVESTIGADOR: 'Co-Investigador/a',
  ESTUDIANTE: 'Estudiante (Solo Lectura)',
  REVISOR: 'Par Evaluador (Auditoría)',
  LECTURA: 'Solo Lectura'
};

const SEMAFORO_COLOR: Record<SemaforoCacesType, string> = {
  VERDE: 'text-emerald-500',
  AMARILLO: 'text-amber-500',
  ROJO: 'text-error'
};

const formatUsd = (val: number) =>
  `$${Number(val || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const ProjectBudgetModule: React.FC<ProjectBudgetModuleProps> = ({
  projectUuid,
  projectTitle = '',
  modalidad = 'INVESTIGACION',
  modalidadEquipo = 'INDIVIDUAL',
  directorNombre = '',
  defaultTab = 'recursos',
  readOnly = false,
  className = ''
}) => {
  const {
    resumen,
    liquidacion,
    loading,
    liquidacionLoading,
    actionLoading,
    error,
    clearError,
    fetchLiquidacion,
    guardarItem,
    eliminarItem,
    registrarGasto,
    editarGasto,
    eliminarGasto,
    guardarFinanciamiento,
    eliminarFinanciamiento,
    guardarRecursosDisponibles
  } = useProjectBudget(projectUuid);

  const [activeTab, setActiveTab] = useState<'recursos' | 'egresos' | 'liquidacion'>(defaultTab);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  if (loading && !resumen) {
    return (
      <div className={`bento-card static p-6 flex flex-col items-center justify-center text-center ${className}`}>
        <RefreshCw size={18} className="animate-spin text-brand mb-2" />
        <span className="text-xs text-text-dim font-mono">Cargando presupuesto y recursos...</span>
      </div>
    );
  }

  const resolvedModalidad = resumen?.modalidad || modalidad || 'INVESTIGACION';
  const isInnovacion = resolvedModalidad.toUpperCase().includes('INNOV');
  const resolvedTitle = projectTitle || resumen?.titulo_proyecto || resumen?.tituloProyecto || '';
  const rolAcceso = (resumen?.rol_acceso ?? resumen?.rolAcceso ?? 'LECTURA') as RolAccesoPresupuesto;

  const items = resumen?.items || [];
  const gastos = resumen?.gastos || [];
  const financiamientos = resumen?.financiamientos || [];
  const recursosDisponibles = resumen?.recursos_disponibles ?? resumen?.recursosDisponibles ?? [];
  const participantes = resumen?.participantes_equipo ?? resumen?.participantesEquipo ?? [];

  const canEditPlan = !readOnly && (resumen?.puede_editar_planificacion ?? resumen?.puedeEditarPlanificacion ?? false);
  const canManageGastos = !readOnly && (resumen?.puede_registrar_gastos ?? resumen?.puedeRegistrarGastos ?? false);

  const planificado = resumen?.presupuesto_total_planificado ?? resumen?.presupuestoTotalPlanificado ?? 0;
  const ejecutado = resumen?.presupuesto_total_ejecutado ?? resumen?.presupuestoTotalEjecutado ?? 0;
  const saldo = resumen?.saldo_disponible ?? resumen?.saldoDisponible ?? 0;
  const porcentaje = resumen?.porcentaje_ejecucion ?? resumen?.porcentajeEjecucion ?? 0;
  const semaforo = (resumen?.semaforo_caces ?? resumen?.semaforoCaces ?? 'ROJO') as SemaforoCacesType;
  const totalCapital = resumen?.total_gasto_capital ?? resumen?.totalGastoCapital ?? 0;
  const totalCorriente = resumen?.total_gasto_corriente ?? resumen?.totalGastoCorriente ?? 0;
  const techoConv = resumen?.monto_maximo_convocatoria ?? resumen?.montoMaximoConvocatoria ?? null;

  return (
    <div className={`bento-card static p-6 flex flex-col justify-between group ${className}`}>
      {/* Cabecera Oficial DIITRA */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2.5">
            <DollarSign size={16} className="text-text-dim group-hover:text-text-main transition-colors" />
            <h3 className="text-xs font-semibold tracking-widest text-text-main uppercase opacity-90">
              Recursos, Costo y Ejecución Presupuestaria
            </h3>
            <span className="badge-vercel badge-vercel-neutral !text-[9px] !py-0.5 !px-2 font-medium">
              Sección 4 Oficial
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="badge-vercel badge-vercel-neutral !text-[9px] !py-0.5 !px-2 font-medium flex items-center gap-1">
              {(!canEditPlan && !canManageGastos) && <Lock size={10} />}
              <span>{ROL_LABELS[rolAcceso] || rolAcceso}</span>
            </span>
            <span className="badge-vercel badge-vercel-brand !text-[9px] !py-0.5 !px-2 font-medium">
              {isInnovacion ? 'Proyecto de Innovación' : 'Proyecto de Investigación'}
            </span>
            <span className="badge-vercel badge-vercel-neutral !text-[9px] !py-0.5 !px-2 font-medium flex items-center gap-1">
              {modalidadEquipo === 'INDIVIDUAL' && <User size={10} />}
              {modalidadEquipo === 'EQUIPO' && <Users size={10} />}
              {modalidadEquipo === 'GRUPO' && <Layers size={10} />}
              <span>{modalidadEquipo}</span>
            </span>
          </div>
        </div>

        <p className="text-xs text-text-dim font-normal leading-relaxed">
          {isInnovacion
            ? 'Planificación de recursos, prototipado, contrapartes y monitoreo de adquisiciones para innovación y transferencia tecnológica.'
            : 'Planificación de recursos necesarios, fuentes de financiamiento, control de egresos y liquidación CACES.'}
        </p>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mt-4 p-3 rounded-lg bg-error/10 border border-error/20 text-error text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={clearError}
            className="text-[10px] font-bold uppercase tracking-wider hover:underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Alerta de sobrepresupuesto contra techo de convocatoria */}
      {techoConv !== null && techoConv > 0 && planificado > techoConv && (
        <div className="mt-4 p-3 rounded-lg bg-error/10 border border-error/20 text-error text-xs flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0" />
          <span>
            El presupuesto planificado ({formatUsd(planificado)}) excede el monto máximo de la convocatoria ({formatUsd(techoConv)}).
          </span>
        </div>
      )}

      {/* Resumen Institucional de Alta Densidad */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3 p-3.5 rounded-xl border border-border-thin bg-surface-hover/30">
        <div className="space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Planificado (§4)
          </span>
          <span className="text-sm font-mono font-bold text-text-main select-text">
            {formatUsd(planificado)}
          </span>
          <span className="text-[9px] text-text-dim font-mono block">
            Cap: {formatUsd(totalCapital)}
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Devengado
          </span>
          <span className="text-sm font-mono font-bold text-text-main select-text">
            {formatUsd(ejecutado)}
          </span>
          <span className="text-[9px] text-text-dim font-mono block">
            Corr: {formatUsd(totalCorriente)}
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Saldo Disponible
          </span>
          <span className={`text-sm font-mono font-bold select-text ${saldo < 0 ? 'text-error' : 'text-emerald-500'}`}>
            {formatUsd(saldo)}
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            Ejecución
          </span>
          <span className={`text-sm font-mono font-bold select-text ${SEMAFORO_COLOR[semaforo]}`}>
            {porcentaje.toFixed(1)}%
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider block font-mono">
            {isInnovacion ? 'Semáforo de Ejecución' : 'Semáforo CACES'}
          </span>
          <span className={`text-xs font-mono font-bold ${SEMAFORO_COLOR[semaforo]}`}>
            {semaforo}
          </span>
          <span className="text-[9px] text-text-dim font-mono block">
            {gastos.length} {gastos.length === 1 ? 'comprobante' : 'comprobantes'}
          </span>
        </div>
      </div>

      {/* Selector de Pestañas Sobrio y Acciones */}
      <div className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap bg-surface-hover/80 p-1 rounded-lg border border-border-thin gap-1 flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setActiveTab('recursos')}
              className={`flex-1 sm:flex-initial py-1.5 px-3 rounded-md text-[11px] font-semibold tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'recursos'
                  ? 'bg-bg-deep text-text-main shadow-xs border border-border-thin font-bold'
                  : 'text-text-dim hover:text-text-main hover:bg-surface-hover'
              }`}
            >
              <Coins size={13} className={activeTab === 'recursos' ? 'text-brand' : 'opacity-70'} />
              <span>Recursos y Financiamiento (§4)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('egresos')}
              className={`flex-1 sm:flex-initial py-1.5 px-3 rounded-md text-[11px] font-semibold tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'egresos'
                  ? 'bg-bg-deep text-text-main shadow-xs border border-border-thin font-bold'
                  : 'text-text-dim hover:text-text-main hover:bg-surface-hover'
              }`}
            >
              <Receipt size={13} className={activeTab === 'egresos' ? 'text-brand' : 'opacity-70'} />
              <span>Monitoreo de Egresos ({gastos.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('liquidacion')}
              className={`flex-1 sm:flex-initial py-1.5 px-3 rounded-md text-[11px] font-semibold tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'liquidacion'
                  ? 'bg-bg-deep text-text-main shadow-xs border border-border-thin font-bold'
                  : 'text-text-dim hover:text-text-main hover:bg-surface-hover'
              }`}
            >
              <ShieldCheck size={13} className={activeTab === 'liquidacion' ? 'text-brand' : 'opacity-70'} />
              <span>{isInnovacion ? 'Liquidación Financiera' : 'Liquidación CACES'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsReportModalOpen(true)}
            className="btn-vercel-secondary !h-8 !px-3 !text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
            title="Previsualizar y copiar balance financiero formateado para el Informe Final o Informe de Avance"
          >
            <Coins size={13} className="text-brand" />
            <span>Balance para Informes</span>
          </button>
        </div>

        {/* Contenido de la Pestaña Activa */}
        <div>
          {activeTab === 'recursos' && (
            <BudgetResourcesTab
              items={items}
              financiamientos={financiamientos}
              recursosDisponibles={recursosDisponibles}
              presupuestoTotalPlanificado={planificado}
              canEdit={canEditPlan}
              modalidad={resolvedModalidad}
              onSaveItem={guardarItem}
              onDeleteItem={eliminarItem}
              onSaveFinanciamiento={guardarFinanciamiento}
              onDeleteFinanciamiento={eliminarFinanciamiento}
              onSaveRecursosDisponibles={guardarRecursosDisponibles}
              actionLoading={actionLoading}
            />
          )}

          {activeTab === 'egresos' && (
            <BudgetExpensesTab
              items={items}
              gastos={gastos}
              participantes={participantes}
              canManageExpenses={canManageGastos}
              directorNombre={directorNombre}
              onRegisterGasto={registrarGasto}
              onEditGasto={editarGasto}
              onDeleteGasto={eliminarGasto}
              actionLoading={actionLoading}
            />
          )}

          {activeTab === 'liquidacion' && (
            <BudgetLiquidationTab
              liquidacion={liquidacion}
              loading={liquidacionLoading}
              onRefresh={fetchLiquidacion}
            />
          )}
        </div>
      </div>

      {/* Modal de Balance para Informes */}
      {isReportModalOpen && resumen && (
        <BudgetReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          resumen={resumen}
          projectTitle={resolvedTitle}
        />
      )}
    </div>
  );
};
export default ProjectBudgetModule;
