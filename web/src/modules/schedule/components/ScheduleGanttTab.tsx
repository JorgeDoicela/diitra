import React, { useState } from 'react';
import { Plus, Trash2, Edit2, Calendar, Award, AlertCircle } from 'lucide-react';
import type {
  ActividadCronogramaItem,
  GuardarActividadPayload,
  ObjetivoCronograma,
  ParticipanteCronograma
} from '../types/schedule.types';
import { GeistDatePicker } from '../../../components/Common/GeistDatePicker';
import { useConfirm } from '../../../api/ConfirmContext';

interface ScheduleGanttTabProps {
  actividades: ActividadCronogramaItem[];
  objetivos?: ObjetivoCronograma[];
  participantes?: ParticipanteCronograma[];
  canEdit: boolean;
  isInnovacion?: boolean;
  onSaveActividad: (payload: GuardarActividadPayload) => Promise<boolean>;
  onDeleteActividad: (actividadId: number) => Promise<boolean>;
  actionLoading?: boolean;
}

export const ScheduleGanttTab: React.FC<ScheduleGanttTabProps> = ({
  actividades,
  objetivos = [],
  participantes = [],
  canEdit,
  isInnovacion = false,
  onSaveActividad,
  onDeleteActividad,
  actionLoading = false
}) => {
  const { confirm } = useConfirm();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAct, setEditingAct] = useState<ActividadCronogramaItem | null>(null);

  const [idObjetivo, setIdObjetivo] = useState<number>(0);
  const [descripcion, setDescripcion] = useState('');
  const [responsable, setResponsable] = useState('');
  const [entregable, setEntregable] = useState('');
  const [recursosNecesarios, setRecursosNecesarios] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [ponderacion, setPonderacion] = useState<number>(1);
  const [esCaces, setEsCaces] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingAct(null);
    const firstObjId = objetivos[0]?.id_objetivo ?? objetivos[0]?.idObjetivo ?? 0;
    setIdObjetivo(firstObjId);
    setDescripcion('');
    setResponsable(participantes[0]?.nombre ?? participantes[0]?.Nombre ?? '');
    setEntregable('');
    setRecursosNecesarios('');
    setFechaInicio(new Date().toISOString().split('T')[0]);
    setFechaFin('');
    setPonderacion(1);
    setEsCaces(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (act: ActividadCronogramaItem) => {
    setEditingAct(act);
    setIdObjetivo(act.id_objetivo ?? act.idObjetivo ?? 0);
    setDescripcion(act.descripcion || '');
    setResponsable(act.responsable || '');
    setEntregable(act.entregable || '');
    setRecursosNecesarios(act.recursos_necesarios ?? act.recursosNecesarios ?? '');
    setFechaInicio(act.fecha_inicio_prevista ?? act.fechaInicioPrevista ?? '');
    setFechaFin(act.fecha_fin_prevista ?? act.fechaFinPrevista ?? '');
    setPonderacion(act.ponderacion ?? 1);
    setEsCaces(act.es_entregable_caces ?? act.esEntregableCaces ?? false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!descripcion.trim()) {
      setFormError('La descripción de la actividad es requerida.');
      return;
    }
    if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
      setFormError('La fecha de fin prevista no puede ser anterior a la fecha de inicio.');
      return;
    }
    if (ponderacion < 0) {
      setFormError('La ponderación debe ser un número positivo o cero.');
      return;
    }

    const payload: GuardarActividadPayload = {
      id_actividad: editingAct ? (editingAct.id_actividad ?? editingAct.idActividad) : undefined,
      id_objetivo: idObjetivo > 0 ? idObjetivo : undefined,
      numero_actividad: editingAct ? (editingAct.numero_actividad ?? editingAct.numeroActividad) : undefined,
      descripcion: descripcion.trim(),
      responsable: responsable.trim() || undefined,
      entregable: entregable.trim() || undefined,
      recursos_necesarios: recursosNecesarios.trim() || undefined,
      fecha_inicio_prevista: fechaInicio || undefined,
      fecha_fin_prevista: fechaFin || undefined,
      progreso: editingAct ? editingAct.progreso : 0,
      ponderacion,
      es_entregable_caces: esCaces
    };

    const ok = await onSaveActividad(payload);
    if (ok) {
      setIsModalOpen(false);
    }
  };

  const maxSemanas = Math.max(12, ...actividades.map(a => a.semanas?.length || 0));

  return (
    <div className="space-y-4 animate-fade-in font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-text-main uppercase tracking-wider">
            {isInnovacion
              ? 'Matriz de Semanas y Actividades Planificadas (§6 Oficial)'
              : 'Matriz de Semanas y Actividades Planificadas (§7 Oficial CACES)'}
          </h4>
          <p className="text-[11px] text-text-dim">
            Estructura cronológica para la formulación, informes de avance y entrega de productos.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            disabled={actionLoading}
            className="btn-vercel-primary text-xs flex items-center gap-1.5 py-1.5 px-3 cursor-pointer"
          >
            <Plus size={14} />
            <span>Agregar Actividad</span>
          </button>
        )}
      </div>

      {/* Tabla Gantt con scroll horizontal */}
      <div className="border border-border-thin rounded-xl overflow-hidden bg-surface/50">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="border-b border-border-thin bg-surface-hover/30 text-[10px] font-bold text-text-dim uppercase tracking-wider">
                <th className="py-2.5 px-3 w-10 text-center">N°</th>
                <th className="py-2.5 px-3 min-w-[220px]">Actividad / Objetivo</th>
                <th className="py-2.5 px-3 w-32">Responsable</th>
                <th className="py-2.5 px-3 w-28">Fechas</th>
                <th className="py-2.5 px-3 w-20 text-center">Avance</th>
                <th className="py-2.5 px-3 w-36">Entregable</th>
                <th className="py-2.5 px-3 min-w-[260px]">Gantt ({maxSemanas} Semanas)</th>
                {canEdit && <th className="py-2.5 px-3 w-20 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-thin text-xs">
              {actividades.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} className="text-center py-8 text-text-dim text-xs">
                    No hay actividades registradas en el cronograma.
                  </td>
                </tr>
              ) : (
                actividades.map((act) => {
                  const idAct = act.id_actividad ?? act.idActividad ?? 0;
                  const num = act.numero_actividad ?? act.numeroActividad ?? 1;
                  const esCacesAct = act.es_entregable_caces ?? act.esEntregableCaces;
                  const semanas = act.semanas && act.semanas.length > 0 ? act.semanas : Array(maxSemanas).fill(false);

                  return (
                    <tr key={act.uuid || idAct} className="hover:bg-surface-hover/20 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-text-dim text-[11px]">
                        {num}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-text-main text-xs">{act.descripcion}</div>
                        {(act.objetivo_descripcion || act.objetivoDescripcion) && (
                          <div className="text-[10px] text-text-dim mt-0.5">
                            {act.objetivo_descripcion || act.objetivoDescripcion}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          {esCacesAct && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-500">
                              <Award size={11} /> Entregable CACES
                            </span>
                          )}
                          {act.ponderacion > 0 && (
                            <span className="text-[9px] font-mono text-text-dim">
                              Peso: {act.ponderacion}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-text-dim">
                        {act.responsable || <span className="italic">Por asignar</span>}
                      </td>
                      <td className="py-2.5 px-3 text-[10px] font-mono text-text-dim whitespace-nowrap">
                        {act.fecha_inicio_prevista || act.fechaInicioPrevista ? (
                          <>
                            <div>{act.fecha_inicio_prevista || act.fechaInicioPrevista}</div>
                            <div className="text-[9px] text-text-dim/60">
                              a {act.fecha_fin_prevista || act.fechaFinPrevista || '...'}
                            </div>
                          </>
                        ) : (
                          <span className="italic">S/F</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                            act.progreso >= 100
                              ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30'
                              : act.progreso > 0
                                ? 'bg-blue-500/10 text-blue-600 border border-blue-500/30'
                                : 'bg-surface-hover text-text-dim'
                          }`}
                        >
                          {act.progreso}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-text-dim">
                        {act.entregable || <span className="italic text-text-dim/50">Pendiente</span>}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1 items-center">
                          {semanas.map((isPlanned: boolean, wIdx: number) => (
                            <div
                              key={wIdx}
                              title={`Semana ${wIdx + 1}: ${isPlanned ? 'Planificada' : 'Sin actividad'}`}
                              className={`w-4 h-4 rounded text-[7px] font-mono flex items-center justify-center font-bold ${
                                isPlanned
                                  ? act.progreso >= 100
                                    ? 'bg-emerald-500 text-white'
                                    : 'bg-brand text-white shadow-xs'
                                  : 'border border-border-thin/50 text-text-dim/30'
                              }`}
                            >
                              {wIdx + 1}
                            </div>
                          ))}
                        </div>
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(act)}
                              disabled={actionLoading}
                              className="p-1 text-text-dim hover:text-text-main transition-colors cursor-pointer"
                              title="Editar actividad"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!idAct) return;
                                const accepted = await confirm({
                                  title: 'Eliminar actividad del cronograma',
                                  message: `¿Deseas eliminar la actividad #${num} "${act.descripcion}"?`,
                                  confirmText: 'Eliminar actividad',
                                  cancelText: 'Cancelar',
                                  variant: 'destructive'
                                });
                                if (accepted) await onDeleteActividad(idAct);
                              }}
                              disabled={actionLoading}
                              className="p-1 text-text-dim hover:text-red-500 transition-colors cursor-pointer"
                              title="Eliminar actividad"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal para Crear / Editar Actividad */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bento-card bg-surface w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl border border-border-thin animate-scale-in custom-scrollbar">
            <div className="flex justify-between items-center border-b border-border-thin pb-3">
              <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
                <Calendar size={16} />
                <span>{editingAct ? 'Editar Actividad del Cronograma' : 'Nueva Actividad del Cronograma'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-text-dim hover:text-text-main text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {objetivos.length > 0 && (
                <div>
                  <label htmlFor="schedule-gantt-objetivo" className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                    Objetivo Específico Asociado
                  </label>
                  <select
                    id="schedule-gantt-objetivo"
                    value={idObjetivo}
                    onChange={(e) => setIdObjetivo(Number(e.target.value))}
                    className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
                  >
                    <option value={0}>General / Sin objetivo específico</option>
                    {objetivos.map((obj) => {
                      const oid = obj.id_objetivo ?? obj.idObjetivo ?? 0;
                      return (
                        <option key={oid} value={oid}>
                          Objetivo {obj.orden}: {obj.descripcion}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="schedule-gantt-descripcion" className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                  Descripción de la Actividad *
                </label>
                <input
                  id="schedule-gantt-descripcion"
                  type="text"
                  required
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Ej: Levantamiento de requerimientos y cotizaciones"
                  className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                    Fecha Inicio Prevista
                  </span>
                  <GeistDatePicker
                    value={fechaInicio}
                    valueFormat="iso"
                    size="sm"
                    onChange={setFechaInicio}
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                    Fecha Fin Prevista
                  </span>
                  <GeistDatePicker
                    value={fechaFin}
                    valueFormat="iso"
                    size="sm"
                    minDate={fechaInicio || undefined}
                    onChange={setFechaFin}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="schedule-gantt-responsable" className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                    Responsable
                  </label>
                  {participantes.length > 0 ? (
                    <div className="space-y-1.5">
                      <select
                        id="schedule-gantt-responsable"
                        value={participantes.some(p => (p.nombre ?? p.Nombre) === responsable) ? responsable : '__OTRO__'}
                        onChange={(e) => {
                          if (e.target.value !== '__OTRO__') {
                            setResponsable(e.target.value);
                          } else {
                            setResponsable('');
                          }
                        }}
                        className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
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
                      {!participantes.some(p => (p.nombre ?? p.Nombre) === responsable) && (
                        <input
                          type="text"
                          aria-label="Nombre del responsable"
                          value={responsable}
                          onChange={(e) => setResponsable(e.target.value)}
                          placeholder="Docente / Estudiante"
                          className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
                        />
                      )}
                    </div>
                  ) : (
                    <input
                      id="schedule-gantt-responsable"
                      type="text"
                      value={responsable}
                      onChange={(e) => setResponsable(e.target.value)}
                      placeholder="Docente / Estudiante"
                      className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  )}
                </div>

                <div>
                  <label htmlFor="schedule-gantt-ponderacion" className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                    Ponderación / Peso
                  </label>
                  <input
                    id="schedule-gantt-ponderacion"
                    type="number"
                    min="0"
                    step="0.5"
                    value={ponderacion}
                    onChange={(e) => setPonderacion(Number.parseFloat(e.target.value) || 0)}
                    className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs font-mono text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="schedule-gantt-entregable" className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                  Entregable Comprometido
                </label>
                <input
                  id="schedule-gantt-entregable"
                  type="text"
                  value={entregable}
                  onChange={(e) => setEntregable(e.target.value)}
                  placeholder="Documento / Prototipo / Informe técnico"
                  className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <div>
                <label htmlFor="schedule-gantt-recursos" className="block text-[11px] font-bold text-text-dim uppercase tracking-wider mb-1">
                  Recursos Necesarios Asociados (Presupuesto)
                </label>
                <input
                  id="schedule-gantt-recursos"
                  type="text"
                  value={recursosNecesarios}
                  onChange={(e) => setRecursosNecesarios(e.target.value)}
                  placeholder="Ej: Equipos de medición, reactivos, licencias"
                  className="w-full bg-surface-hover/30 border border-border-thin rounded-lg p-2 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={esCaces}
                  onChange={(e) => setEsCaces(e.target.checked)}
                  className="rounded border-border-thin text-brand focus:ring-brand"
                />
                <span className="text-[11px] text-text-main font-medium">
                  Es un Entregable Clave para Auditoría CACES
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-border-thin">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-vercel-secondary text-xs px-3 py-1.5 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="btn-vercel-primary text-xs px-4 py-1.5 cursor-pointer"
                >
                  {editingAct ? 'Guardar Cambios' : 'Guardar Actividad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
