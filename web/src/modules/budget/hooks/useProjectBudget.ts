import { useState, useEffect, useCallback } from 'react';
import { budgetService } from '../services/budgetService';
import type {
  PresupuestoResumen,
  GuardarItemPayload,
  RegistrarGastoPayload,
  GuardarFinanciamientoPayload,
  RecursoDisponibleItem,
  LiquidacionFinanciera
} from '../types/budget.types';

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const resp = (err as { response?: { data?: { message?: string } } }).response;
    if (resp?.data?.message) return resp.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useProjectBudget(projectUuid: string | undefined) {
  const [resumen, setResumen] = useState<PresupuestoResumen | null>(null);
  const [liquidacion, setLiquidacion] = useState<LiquidacionFinanciera | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [liquidacionLoading, setLiquidacionLoading] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPresupuesto = useCallback(async () => {
    if (!projectUuid) return;
    try {
      setLoading(true);
      setError(null);
      const data = await budgetService.getPresupuesto(projectUuid);
      setResumen(data);
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al cargar el presupuesto del proyecto.'));
    } finally {
      setLoading(false);
    }
  }, [projectUuid]);

  const fetchLiquidacion = useCallback(async () => {
    if (!projectUuid) return;
    try {
      setLiquidacionLoading(true);
      const data = await budgetService.getLiquidacion(projectUuid);
      setLiquidacion(data);
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al cargar la liquidación financiera CACES.'));
    } finally {
      setLiquidacionLoading(false);
    }
  }, [projectUuid]);

  useEffect(() => {
    if (!projectUuid) return;
    let cancelled = false;
    budgetService
      .getPresupuesto(projectUuid)
      .then((data) => {
        if (!cancelled) {
          setResumen(data);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Error al cargar el presupuesto del proyecto.'));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectUuid]);

  const guardarItem = async (payload: GuardarItemPayload): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      await budgetService.guardarItem(projectUuid, payload);
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al guardar la partida presupuestaria.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const eliminarItem = async (itemId: number): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      await budgetService.eliminarItem(projectUuid, itemId);
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al eliminar la partida presupuestaria.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const registrarGasto = async (payload: RegistrarGastoPayload, file?: File | null): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      const created = await budgetService.registrarGasto(projectUuid, payload);
      if (file && created.uuid) {
        await budgetService.subirComprobanteGasto(projectUuid, created.uuid, file);
      }
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al registrar el egreso o comprobante.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const editarGasto = async (gastoUuid: string, payload: RegistrarGastoPayload, file?: File | null): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      await budgetService.editarGasto(projectUuid, gastoUuid, payload);
      if (file) {
        await budgetService.subirComprobanteGasto(projectUuid, gastoUuid, file);
      }
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al actualizar el comprobante de egreso.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const eliminarGasto = async (gastoUuid: string): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      await budgetService.eliminarGasto(projectUuid, gastoUuid);
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al anular el gasto.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const guardarFinanciamiento = async (payload: GuardarFinanciamientoPayload): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      await budgetService.guardarFinanciamiento(projectUuid, payload);
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al registrar la fuente de financiamiento.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const eliminarFinanciamiento = async (financiamientoId: number): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      await budgetService.eliminarFinanciamiento(projectUuid, financiamientoId);
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al eliminar la fuente de financiamiento.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const guardarRecursosDisponibles = async (recursos: RecursoDisponibleItem[]): Promise<boolean> => {
    if (!projectUuid) return false;
    try {
      setActionLoading(true);
      setError(null);
      await budgetService.guardarRecursosDisponibles(projectUuid, recursos);
      await fetchPresupuesto();
      return true;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al guardar los recursos disponibles institucionales.'));
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  return {
    resumen,
    liquidacion,
    loading,
    liquidacionLoading,
    actionLoading,
    error,
    clearError: () => setError(null),
    fetchPresupuesto,
    fetchLiquidacion,
    guardarItem,
    eliminarItem,
    registrarGasto,
    editarGasto,
    eliminarGasto,
    guardarFinanciamiento,
    eliminarFinanciamiento,
    guardarRecursosDisponibles
  };
}
