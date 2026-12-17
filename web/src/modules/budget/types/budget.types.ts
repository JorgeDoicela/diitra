export type SemaforoCacesType = 'VERDE' | 'AMARILLO' | 'ROJO';

export type RolAccesoPresupuesto =
  | 'ADMIN'
  | 'DIRECTOR'
  | 'CO_INVESTIGADOR'
  | 'ESTUDIANTE'
  | 'REVISOR'
  | 'LECTURA';

export interface PresupuestoItem {
  id_item?: number;
  idItem?: number;
  id_proyecto?: number;
  idProyecto?: number;
  categoria: string;
  id_partida?: string | null;
  idPartida?: string | null;
  detalle: string;
  cantidad: number;
  valor_unitario: number;
  valorUnitario?: number;
  valor_total: number;
  valorTotal?: number;
  es_gasto_capital: boolean;
  esGastoCapital?: boolean;
  total_ejecutado?: number;
  totalEjecutado?: number;
  saldo_disponible?: number;
  saldoDisponible?: number;
  porcentaje_ejecucion?: number;
  porcentajeEjecucion?: number;
  cantidad_facturas?: number;
  cantidadFacturas?: number;
}

export interface GastoDetalle {
  id_gasto?: number;
  idGasto?: number;
  uuid: string;
  id_proyecto?: number;
  idProyecto?: number;
  id_item: number;
  idItem?: number;
  categoria_item?: string;
  categoriaItem?: string;
  partida_item?: string | null;
  partidaItem?: string | null;
  detalle_item?: string;
  detalleItem?: string;
  monto: number;
  fecha_gasto: string;
  fechaGasto?: string;
  numero_factura?: string | null;
  numeroFactura?: string | null;
  ruc_proveedor?: string | null;
  rucProveedor?: string | null;
  responsable_nombre?: string | null;
  responsableNombre?: string | null;
  descripcion?: string | null;
  id_evidencia?: number | null;
  idEvidencia?: number | null;
  comprobante_url?: string | null;
  comprobanteUrl?: string | null;
}

export interface FinanciamientoItem {
  id_financiamiento?: number;
  idFinanciamiento?: number;
  id_proyecto?: number;
  idProyecto?: number;
  es_istpet?: boolean | null;
  esIstpet?: boolean | null;
  nombre_empresa?: string | null;
  nombreEmpresa?: string | null;
  otras_fuentes?: boolean | null;
  otrasFuentes?: boolean | null;
  monto?: number | null;
}

export interface RecursoDisponibleItem {
  descripcion?: string | null;
  Descripcion?: string | null;
  cantidad?: string | null;
  Cantidad?: string | null;
  fuente?: string | null;
  Fuente?: string | null;
}

export interface ParticipantePresupuesto {
  id_usuario?: number;
  idUsuario?: number;
  nombre?: string;
  Nombre?: string;
  rol_en_proyecto?: string;
  rolEnProyecto?: string;
}

export interface PresupuestoResumen {
  titulo_proyecto?: string;
  tituloProyecto?: string;
  codigo_institucional?: string | null;
  codigoInstitucional?: string | null;
  modalidad?: string;
  monto_maximo_convocatoria?: number | null;
  montoMaximoConvocatoria?: number | null;
  presupuesto_estimado_prepropuesta?: number | null;
  presupuestoEstimadoPrepropuesta?: number | null;
  rol_acceso?: RolAccesoPresupuesto;
  rolAcceso?: RolAccesoPresupuesto;
  presupuesto_total_planificado: number;
  presupuestoTotalPlanificado?: number;
  presupuesto_total_ejecutado: number;
  presupuestoTotalEjecutado?: number;
  saldo_disponible: number;
  saldoDisponible?: number;
  porcentaje_ejecucion: number;
  porcentajeEjecucion?: number;
  semaforo_caces: SemaforoCacesType;
  semaforoCaces?: SemaforoCacesType;
  total_items: number;
  totalItems?: number;
  total_gastos: number;
  totalGastos?: number;
  total_gasto_capital: number;
  totalGastoCapital?: number;
  total_gasto_corriente: number;
  totalGastoCorriente?: number;
  puede_editar_planificacion: boolean;
  puedeEditarPlanificacion?: boolean;
  puede_registrar_gastos: boolean;
  puedeRegistrarGastos?: boolean;
  estado_proyecto: string;
  estadoProyecto?: string;
  items: PresupuestoItem[];
  gastos: GastoDetalle[];
  financiamientos: FinanciamientoItem[];
  recursos_disponibles?: RecursoDisponibleItem[];
  recursosDisponibles?: RecursoDisponibleItem[];
  participantes_equipo?: ParticipantePresupuesto[];
  participantesEquipo?: ParticipantePresupuesto[];
}

export interface GuardarItemPayload {
  id_item?: number;
  categoria: string;
  id_partida?: string | null;
  detalle: string;
  cantidad: number;
  valor_unitario: number;
  es_gasto_capital: boolean;
}

export interface RegistrarGastoPayload {
  id_item: number;
  monto: number;
  fecha_gasto: string;
  numero_factura?: string;
  ruc_proveedor?: string;
  responsable_nombre?: string;
  descripcion: string;
  id_evidencia?: number | null;
}

export interface GuardarFinanciamientoPayload {
  id_financiamiento?: number;
  es_istpet?: boolean;
  nombre_empresa?: string | null;
  otras_fuentes?: boolean;
  monto: number;
}

export interface ActivoFijoInventariable {
  id_item?: number;
  idItem?: number;
  detalle: string;
  categoria: string;
  cantidad: number;
  valor_unitario?: number;
  valorUnitario?: number;
  valor_total?: number;
  valorTotal?: number;
  numero_factura?: string | null;
  numeroFactura?: string | null;
  ruc_proveedor?: string | null;
  rucProveedor?: string | null;
  fecha_adquisicion?: string | null;
  fechaAdquisicion?: string | null;
  estado_custodia?: string;
  estadoCustodia?: string;
}

export interface PartidaLiquidacion {
  categoria: string;
  id_partida?: string | null;
  idPartida?: string | null;
  detalle: string;
  planificado: number;
  ejecutado: number;
  saldo_remanente?: number;
  saldoRemanente?: number;
  porcentaje_cumplimiento?: number;
  porcentajeCumplimiento?: number;
}

export interface LiquidacionFinanciera {
  presupuesto_planificado?: number;
  presupuestoPlanificado?: number;
  presupuesto_ejecutado?: number;
  presupuestoEjecutado?: number;
  desviacion_monetaria?: number;
  desviacionMonetaria?: number;
  remanente_no_ejecutado?: number;
  remanenteNoEjecutado?: number;
  porcentaje_ejecucion_global?: number;
  porcentajeEjecucionGlobal?: number;
  semaforo_caces?: SemaforoCacesType;
  semaforoCaces?: SemaforoCacesType;
  criterio_auditoria?: string;
  criterioAuditoria?: string;
  activos_inventariables?: ActivoFijoInventariable[];
  activosInventariables?: ActivoFijoInventariable[];
  desglose_por_partida?: PartidaLiquidacion[];
  desglosePorPartida?: PartidaLiquidacion[];
}

export interface PresupuestoGlobalProyecto {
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
  planificado: number;
  financiado: number;
  ejecutado: number;
  saldo: number;
  porcentaje_ejecucion?: number;
  porcentajeEjecucion?: number;
  semaforo_caces?: SemaforoCacesType;
  semaforoCaces?: SemaforoCacesType;
  gasto_capital?: number;
  gastoCapital?: number;
  gasto_corriente?: number;
  gastoCorriente?: number;
  total_partidas?: number;
  totalPartidas?: number;
  total_comprobantes?: number;
  totalComprobantes?: number;
}

export interface PresupuestoGlobalResumen {
  total_planificado?: number;
  totalPlanificado?: number;
  total_financiado_istpet?: number;
  totalFinanciadoIstpet?: number;
  total_financiado_contraparte?: number;
  totalFinanciadoContraparte?: number;
  total_financiado_otras?: number;
  totalFinanciadoOtras?: number;
  total_financiado?: number;
  totalFinanciado?: number;
  total_ejecutado?: number;
  totalEjecutado?: number;
  saldo_disponible?: number;
  saldoDisponible?: number;
  porcentaje_ejecucion_global?: number;
  porcentajeEjecucionGlobal?: number;
  semaforo_caces?: SemaforoCacesType;
  semaforoCaces?: SemaforoCacesType;
  total_gasto_capital?: number;
  totalGastoCapital?: number;
  total_gasto_corriente?: number;
  totalGastoCorriente?: number;
  total_proyectos?: number;
  totalProyectos?: number;
  proyectos_en_ejecucion?: number;
  proyectosEnEjecucion?: number;
  total_comprobantes?: number;
  totalComprobantes?: number;
  proyectos: PresupuestoGlobalProyecto[];
}
