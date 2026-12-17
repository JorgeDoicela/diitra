import api from '../../../api/axios_config';
import type {
  PresupuestoResumen,
  PresupuestoItem,
  GastoDetalle,
  FinanciamientoItem,
  GuardarItemPayload,
  RegistrarGastoPayload,
  GuardarFinanciamientoPayload,
  RecursoDisponibleItem,
  LiquidacionFinanciera,
  PresupuestoGlobalResumen
} from '../types/budget.types';

export const budgetService = {
  async getPresupuesto(projectUuid: string): Promise<PresupuestoResumen> {
    const response = await api.get(`/projects/${projectUuid}/presupuesto`);
    return response.data;
  },

  async guardarItem(projectUuid: string, payload: GuardarItemPayload): Promise<PresupuestoItem> {
    const response = await api.post(`/projects/${projectUuid}/presupuesto/items`, {
      id_item: payload.id_item,
      categoria: payload.categoria,
      id_partida: payload.id_partida,
      detalle: payload.detalle,
      cantidad: payload.cantidad,
      valor_unitario: payload.valor_unitario,
      es_gasto_capital: payload.es_gasto_capital
    });
    return response.data;
  },

  async eliminarItem(projectUuid: string, itemId: number): Promise<void> {
    await api.delete(`/projects/${projectUuid}/presupuesto/items/${itemId}`);
  },

  async registrarGasto(projectUuid: string, payload: RegistrarGastoPayload): Promise<GastoDetalle> {
    const response = await api.post(`/projects/${projectUuid}/gastos/registro`, {
      id_item: payload.id_item,
      monto: payload.monto,
      fecha_gasto: payload.fecha_gasto,
      numero_factura: payload.numero_factura,
      ruc_proveedor: payload.ruc_proveedor,
      responsable_nombre: payload.responsable_nombre,
      descripcion: payload.descripcion,
      id_evidencia: payload.id_evidencia
    });
    return response.data;
  },

  async editarGasto(projectUuid: string, gastoUuid: string, payload: RegistrarGastoPayload): Promise<GastoDetalle> {
    const response = await api.put(`/projects/${projectUuid}/gastos/${gastoUuid}`, {
      id_item: payload.id_item,
      monto: payload.monto,
      fecha_gasto: payload.fecha_gasto,
      numero_factura: payload.numero_factura,
      ruc_proveedor: payload.ruc_proveedor,
      responsable_nombre: payload.responsable_nombre,
      descripcion: payload.descripcion,
      id_evidencia: payload.id_evidencia
    });
    return response.data;
  },

  async subirComprobanteGasto(projectUuid: string, gastoUuid: string, file: File): Promise<string> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/projects/${projectUuid}/gastos/${gastoUuid}/comprobante`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data?.comprobante_url ?? response.data?.comprobanteUrl ?? '';
  },

  async eliminarGasto(projectUuid: string, gastoUuid: string): Promise<void> {
    await api.delete(`/projects/${projectUuid}/gastos/${gastoUuid}`);
  },

  async guardarFinanciamiento(projectUuid: string, payload: GuardarFinanciamientoPayload): Promise<FinanciamientoItem> {
    const response = await api.post(`/projects/${projectUuid}/presupuesto/financiamientos`, {
      id_financiamiento: payload.id_financiamiento,
      es_istpet: payload.es_istpet,
      nombre_empresa: payload.nombre_empresa,
      otras_fuentes: payload.otras_fuentes,
      monto: payload.monto
    });
    return response.data;
  },

  async eliminarFinanciamiento(projectUuid: string, financiamientoId: number): Promise<void> {
    await api.delete(`/projects/${projectUuid}/presupuesto/financiamientos/${financiamientoId}`);
  },

  async guardarRecursosDisponibles(projectUuid: string, recursos: RecursoDisponibleItem[]): Promise<RecursoDisponibleItem[]> {
    const response = await api.put(`/projects/${projectUuid}/presupuesto/recursos-disponibles`, {
      recursos: recursos.map(r => ({
        descripcion: r.descripcion ?? r.Descripcion ?? '',
        cantidad: r.cantidad ?? r.Cantidad ?? '1',
        fuente: r.fuente ?? r.Fuente ?? 'ISTPET'
      }))
    });
    return response.data;
  },

  async getLiquidacion(projectUuid: string): Promise<LiquidacionFinanciera> {
    const response = await api.get(`/projects/${projectUuid}/presupuesto/liquidacion`);
    return response.data;
  },

  async getPresupuestoGlobal(params?: {
    period?: string;
    carrera?: string;
    modalidad?: string;
    estado?: string;
  }): Promise<PresupuestoGlobalResumen> {
    const response = await api.get('/reports/presupuesto-global', { params });
    return response.data;
  }
};
