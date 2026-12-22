import api from '../../../api/axios_config';
import type {
  CronogramaResumen,
  ActividadCronogramaItem,
  ActualizarProgresoPayload,
  GuardarActividadPayload,
  CronogramaGlobalResumen
} from '../types/schedule.types';

export const scheduleService = {
  async getCronograma(projectUuid: string): Promise<CronogramaResumen> {
    const response = await api.get(`/projects/${projectUuid}/cronograma`);
    return response.data;
  },

  async actualizarProgreso(
    projectUuid: string,
    actividadId: number,
    payload: ActualizarProgresoPayload
  ): Promise<ActividadCronogramaItem> {
    const response = await api.put(
      `/projects/${projectUuid}/cronograma/actividades/${actividadId}/progreso`,
      {
        progreso: payload.progreso,
        entregable: payload.entregable,
        observaciones: payload.observaciones
      }
    );
    return response.data;
  },

  async guardarActividad(
    projectUuid: string,
    payload: GuardarActividadPayload
  ): Promise<ActividadCronogramaItem> {
    const response = await api.post(
      `/projects/${projectUuid}/cronograma/actividades`,
      {
        id_actividad: payload.id_actividad,
        id_objetivo: payload.id_objetivo,
        numero_actividad: payload.numero_actividad ?? 0,
        descripcion: payload.descripcion,
        recursos_necesarios: payload.recursos_necesarios,
        responsable: payload.responsable,
        entregable: payload.entregable,
        fecha_inicio_prevista: payload.fecha_inicio_prevista,
        fecha_fin_prevista: payload.fecha_fin_prevista,
        progreso: payload.progreso,
        ponderacion: payload.ponderacion,
        es_entregable_caces: payload.es_entregable_caces,
        color_hex: payload.color_hex
      }
    );
    return response.data;
  },

  async eliminarActividad(projectUuid: string, actividadId: number): Promise<boolean> {
    const response = await api.delete(
      `/projects/${projectUuid}/cronograma/actividades/${actividadId}`
    );
    return response.data?.success ?? true;
  },

  async getCronogramaGlobal(params?: {
    period?: string;
    carrera?: string;
    modalidad?: string;
    estado?: string;
  }): Promise<CronogramaGlobalResumen> {
    const response = await api.get('/reports/cronograma-global', { params });
    return response.data;
  }
};
