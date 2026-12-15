import type { AcademicPeriod } from '../../../core/periods';

export interface Catalogo {
    id: number;
    nombre: string;
    descripcion?: string;
}

export interface Convocatoria {
    id_convocatoria?: number;
    uuid: string;
    codigo_convocatoria: string;
    titulo: string;
    id_periodo: string;
    periodo_nombre?: string;
    anio: string;
    id_tipo_convocatoria?: number;
    tipos_convocatoria_ids?: number[];
    tiposConvocatoriaIds?: number[];
    tipos_convocatoria?: Catalogo[];
    tiposConvocatoria?: Catalogo[];
    fecha_apertura: string;
    fecha_cierre: string;
    estado: 'Borrador' | 'Abierta' | 'Cerrada' | 'Anulada';
    proyectos?: { uuid: string; titulo: string; codigo_institucional?: string; estado: string }[];
}

export type Periodo = AcademicPeriod;

export const resolveConvocatoriaTipoIds = (
    conv?: Partial<Pick<Convocatoria, 'id_tipo_convocatoria' | 'tipos_convocatoria_ids' | 'tiposConvocatoriaIds' | 'tipos_convocatoria' | 'tiposConvocatoria'>> | null
): number[] => {
    if (!conv) return [];
    const rawIds = conv.tipos_convocatoria_ids ?? conv.tiposConvocatoriaIds;
    if (Array.isArray(rawIds) && rawIds.length > 0) {
        return Array.from(new Set(rawIds.map(Number).filter(n => Number.isFinite(n) && n > 0)));
    }
    const rawObjs = conv.tipos_convocatoria ?? conv.tiposConvocatoria;
    if (Array.isArray(rawObjs) && rawObjs.length > 0) {
        return Array.from(new Set(rawObjs.map(t => Number(t.id)).filter(n => Number.isFinite(n) && n > 0)));
    }
    if (conv.id_tipo_convocatoria && Number(conv.id_tipo_convocatoria) > 0) {
        return [Number(conv.id_tipo_convocatoria)];
    }
    return [];
};

export const resolveConvocatoriaTipoNombres = (
    conv: Partial<Convocatoria> | null | undefined,
    tiposConv: Catalogo[],
    fallback = 'Estándar'
): string[] => {
    if (!conv) return [fallback];
    const ids = resolveConvocatoriaTipoIds(conv);
    const embedded = conv.tipos_convocatoria ?? conv.tiposConvocatoria ?? [];

    const names = ids
        .map(id => tiposConv.find(t => t.id === id)?.nombre ?? embedded.find(t => t.id === id)?.nombre)
        .filter((n): n is string => Boolean(n && n.trim()));

    return names.length > 0 ? names : [fallback];
};
