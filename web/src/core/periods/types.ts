export interface AcademicPeriod {
    id_periodo: string;
    detalle: string;
    fecha_inicial?: string | null;
    fecha_final?: string | null;
    activo: boolean;
    cerrado: boolean;
    es_periodo_activo_instituto: boolean;
}

export interface FetchAcademicPeriodsOptions {
    /** Cantidad máxima de periodos a solicitar (por defecto el backend usa 3) */
    limit?: number;
    /** Si true, solicita el histórico completo de periodos del instituto */
    includeAll?: boolean;
    /** Fuerza una relectura desde el servidor ignorando la caché en memoria */
    forceRefresh?: boolean;
}
