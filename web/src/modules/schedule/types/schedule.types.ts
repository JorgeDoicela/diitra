export type SemaforoPlazoType = 'VERDE' | 'AMARILLO' | 'ROJO';
export type EstadoActividadType = 'PENDIENTE' | 'EN_CURSO' | 'COMPLETADA' | 'ATRASADA';
export type RolAccesoCronograma =
  | 'ADMIN'
  | 'DIRECTOR'
  | 'CO_INVESTIGADOR'
  | 'ESTUDIANTE'
  | 'REVISOR'
  | 'LECTURA';

export interface ObjetivoCronograma {
  id_objetivo?: number;
  idObjetivo?: number;
  orden: number;
  descripcion: string;
}

export interface ParticipanteCronograma {
  id_usuario?: number;
  idUsuario?: number;
  nombre?: string;
  Nombre?: string;
  rol_en_proyecto?: string;
  rolEnProyecto?: string;
}

export interface ActividadCronogramaItem {
  id_actividad?: number;
  idActividad?: number;
  uuid: string;
  id_proyecto?: number;
  idProyecto?: number;
  id_objetivo?: number;
  idObjetivo?: number;
  objetivo_descripcion?: string | null;
  objetivoDescripcion?: string | null;
  numero_actividad: number;
  numeroActividad?: number;
  descripcion: string;
  recursos_necesarios?: string | null;
  recursosNecesarios?: string | null;
  responsable?: string | null;
  entregable?: string | null;
  fecha_inicio_prevista?: string | null;
  fechaInicioPrevista?: string | null;
  fecha_fin_prevista?: string | null;
  fechaFinPrevista?: string | null;
  progreso: number; // 0 - 100
  ponderacion: number;
  es_entregable_caces: boolean;
  esEntregableCaces?: boolean;
  color_hex?: string;
  colorHex?: string;
  estado: EstadoActividadType;
  semanas?: boolean[];
}

export interface CronogramaResumen {
  titulo_proyecto?: string;
  tituloProyecto?: string;
  codigo_institucional?: string | null;
  codigoInstitucional?: string | null;
  modalidad?: string;
  fecha_inicio_proyecto?: string | null;
  fechaInicioProyecto?: string | null;
  fecha_fin_proyecto?: string | null;
  fechaFinProyecto?: string | null;
  rol_acceso?: RolAccesoCronograma;
  rolAcceso?: RolAccesoCronograma;
  total_actividades: number;
  totalActividades?: number;
  actividades_completadas: number;
  actividadesCompletadas?: number;
  actividades_en_curso: number;
  actividadesEnCurso?: number;
  actividades_atrasadas: number;
  actividadesAtrasadas?: number;
  porcentaje_avance_global: number;
  porcentajeAvanceGlobal?: number;
  semaforo_plazos: SemaforoPlazoType;
  semaforoPlazos?: SemaforoPlazoType;
  hitos_caces_totales: number;
  hitosCacesTotales?: number;
  hitos_caces_cumplidos: number;
  hitosCacesCumplidos?: number;
  puede_editar: boolean;
  puedeEditar?: boolean;
  estado_proyecto: string;
  estadoProyecto?: string;
  actividades: ActividadCronogramaItem[];
  objetivos_especificos?: ObjetivoCronograma[];
  objetivosEspecificos?: ObjetivoCronograma[];
  participantes_equipo?: ParticipanteCronograma[];
  participantesEquipo?: ParticipanteCronograma[];
}

export interface ActualizarProgresoPayload {
  progreso: number;
  entregable?: string;
  observaciones?: string;
}

export interface GuardarActividadPayload {
  id_actividad?: number;
  id_objetivo?: number;
  numero_actividad?: number;
  descripcion: string;
  recursos_necesarios?: string;
  responsable?: string;
  entregable?: string;
  fecha_inicio_prevista?: string;
  fecha_fin_prevista?: string;
  progreso?: number;
  ponderacion?: number;
  es_entregable_caces: boolean;
  color_hex?: string;
}

export interface CronogramaGlobalProyecto {
  uuid: string;
  codigo_institucional?: string;
  codigoInstitucional?: string;
  titulo: string;
  modalidad: string;
  estado: string;
  carrera?: string | null;
  periodo?: string | null;
  director_nombre?: string | null;
  directorNombre?: string | null;
  fecha_inicio?: string | null;
  fechaInicio?: string | null;
  fecha_fin?: string | null;
  fechaFin?: string | null;
  total_actividades?: number;
  totalActividades?: number;
  completadas: number;
  en_curso?: number;
  enCurso?: number;
  atrasadas: number;
  porcentaje_avance?: number;
  porcentajeAvance?: number;
  hitos_caces_totales?: number;
  hitosCacesTotales?: number;
  hitos_caces_cumplidos?: number;
  hitosCacesCumplidos?: number;
  semaforo_plazos?: SemaforoPlazoType;
  semaforoPlazos?: SemaforoPlazoType;
}

export interface CronogramaGlobalResumen {
  total_proyectos?: number;
  totalProyectos?: number;
  proyectos_al_dia?: number;
  proyectosAlDia?: number;
  proyectos_con_retraso?: number;
  proyectosConRetraso?: number;
  proyectos_criticos?: number;
  proyectosCriticos?: number;
  total_actividades?: number;
  totalActividades?: number;
  actividades_completadas?: number;
  actividadesCompletadas?: number;
  actividades_atrasadas?: number;
  actividadesAtrasadas?: number;
  porcentaje_avance_global?: number;
  porcentajeAvanceGlobal?: number;
  hitos_caces_totales?: number;
  hitosCacesTotales?: number;
  hitos_caces_cumplidos?: number;
  hitosCacesCumplidos?: number;
  semaforo_global?: SemaforoPlazoType;
  semaforoGlobal?: SemaforoPlazoType;
  proyectos: CronogramaGlobalProyecto[];
}
