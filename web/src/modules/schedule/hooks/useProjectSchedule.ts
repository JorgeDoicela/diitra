import { useState, useEffect, useCallback } from 'react';
import { useNotifications } from '../../../api/NotificationsContext';
import { scheduleService } from '../services/scheduleService';
import type {
  CronogramaResumen,
  ActualizarProgresoPayload,
  GuardarActividadPayload
} from '../types/schedule.types';

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const resp = (err as { response?: { data?: { message?: string } } }).response;
    if (resp?.data?.message) return resp.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const useProjectSchedule = (projectUuid: string | undefined) => {
  const { addToast } = useNotifications();
  const [cronograma, setCronograma] = useState<CronogramaResumen | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCronograma = useCallback(async () => {
    if (!projectUuid) return;
    try {
      setLoading(true);
      setError(null);
      const data = await scheduleService.getCronograma(projectUuid);
      setCronograma(data);
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Error al cargar el cronograma del proyecto.'));
    } finally {
      setLoading(false);
    }
  }, [projectUuid]);

  useEffect(() => {
    if (!projectUuid) return;
    let cancelled = false;
    scheduleService
      .getCronograma(projectUuid)
      .then((data) => {
        if (!cancelled) {
          setCronograma(data);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Error al cargar el cronograma del proyecto.'));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectUuid]);

  const handleActualizarProgreso = async (
    actividadId: number,
    payload: ActualizarProgresoPayload
  ): Promise<boolean> => {
    if (!projectUuid) return false;
    setActionLoading(true);
    try {
      await scheduleService.actualizarProgreso(projectUuid, actividadId, payload);
      addToast('Progreso Actualizado', `Se actualizó el avance de la actividad al ${payload.progreso}%.`, 'success');
      await fetchCronograma();
      return true;
    } catch (err: unknown) {
      addToast('Error', extractErrorMessage(err, 'No se pudo actualizar el progreso.'), 'error');
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleGuardarActividad = async (
    payload: GuardarActividadPayload
  ): Promise<boolean> => {
    if (!projectUuid) return false;
    setActionLoading(true);
    try {
      await scheduleService.guardarActividad(projectUuid, payload);
      addToast(
        payload.id_actividad ? 'Actividad Actualizada' : 'Actividad Guardada',
        payload.id_actividad
          ? 'Los cambios de la actividad se guardaron correctamente.'
          : 'La actividad fue registrada exitosamente en el cronograma.',
        'success'
      );
      await fetchCronograma();
      return true;
    } catch (err: unknown) {
      addToast('Error', extractErrorMessage(err, 'No se pudo guardar la actividad.'), 'error');
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleEliminarActividad = async (actividadId: number): Promise<boolean> => {
    if (!projectUuid) return false;
    setActionLoading(true);
    try {
      await scheduleService.eliminarActividad(projectUuid, actividadId);
      addToast('Actividad Eliminada', 'La actividad fue removida del cronograma.', 'info');
      await fetchCronograma();
      return true;
    } catch (err: unknown) {
      addToast('Error', extractErrorMessage(err, 'No se pudo eliminar la actividad.'), 'error');
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  return {
    cronograma,
    loading,
    actionLoading,
    error,
    fetchCronograma,
    handleActualizarProgreso,
    handleGuardarActividad,
    handleEliminarActividad
  };
};
