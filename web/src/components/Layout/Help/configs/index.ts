import type { HelpConfig } from '../types';
import {
    DEFAULT_CONFIG,
    DASHBOARD_CONFIG,
    SETTINGS_CONFIG,
    ANALYTICS_CONFIG,
    NOTIFICATIONS_CONFIG,
    VERIFY_CONFIG,
    CONVOCATORIAS_CONFIG,
    CALENDARIO_CONFIG,
    SOLICITUDES_CONFIG,
    INCIDENCIAS_CONFIG,
    INNOVACION_CONFIG,
    CERTIFICADOS_CONFIG,
    PAPELERA_CONFIG,
    ARCO_CONFIG,
    LOPDP_ADMIN_CONFIG
} from './general';
import {
    INVESTIGACION_CONFIG,
    MIS_PROYECTOS_CONFIG,
    WORKSPACE_CONFIG,
    PRESUPUESTO_CONFIG,
    EQUIPO_CONFIG,
    ADOPCION_CONFIG,
    CRONOGRAMA_CONFIG,
    INFORMES_AVANCE_CONFIG,
    REVISION_TECNICA_CONFIG,
    REVISION_INFORME_FINAL_CONFIG
} from './investigacion';
import {
    REVISIONES_CONFIG,
    EVALUACION_CONFIG,
    ARBITRAJE_CONFIG,
    ARBITRAJE_PROYECTO_CONFIG
} from './revisiones';
import {
    USUARIOS_CONFIG,
    AUDITORIA_CONFIG,
    CONFIGURACION_CONFIG,
    GRUPOS_CONFIG,
    EMAILS_CONFIG,
    PLANTILLAS_CONFIG,
    ALMACENAMIENTO_CONFIG
} from './admin';

export const HELP_MAP: Record<string, HelpConfig> = {
    '/dashboard': DASHBOARD_CONFIG,
    '/calendario': CALENDARIO_CONFIG,
    '/configuracion': SETTINGS_CONFIG,
    '/configuracion?tab=parametros': CONFIGURACION_CONFIG,
    '/parametros-normativos': CONFIGURACION_CONFIG,
    '/derechos-arco': ARCO_CONFIG,
    '/lopdp': LOPDP_ADMIN_CONFIG,
    '/analiticas': ANALYTICS_CONFIG,
    '/notificaciones': NOTIFICATIONS_CONFIG,
    '/verificacion': VERIFY_CONFIG,
    '/convocatorias': CONVOCATORIAS_CONFIG,
    '/solicitudes': SOLICITUDES_CONFIG,
    '/incidencias': INCIDENCIAS_CONFIG,
    '/innovacion': INNOVACION_CONFIG,
    '/mis-certificados': CERTIFICADOS_CONFIG,
    '/papelera': PAPELERA_CONFIG,

    '/investigacion': INVESTIGACION_CONFIG,
    '/investigacion/mis-proyectos': MIS_PROYECTOS_CONFIG,
    '/investigacion/workspace': WORKSPACE_CONFIG,
    '/investigacion/presupuesto': PRESUPUESTO_CONFIG,
    '/investigacion/equipo': EQUIPO_CONFIG,
    '/investigacion/adopcion': ADOPCION_CONFIG,
    '/investigacion/cronograma': CRONOGRAMA_CONFIG,
    '/investigacion/informes-avance': INFORMES_AVANCE_CONFIG,
    '/investigacion/revision-tecnica': REVISION_TECNICA_CONFIG,
    '/investigacion/revision-informe-final': REVISION_INFORME_FINAL_CONFIG,

    '/revisiones': REVISIONES_CONFIG,
    '/revisiones/evaluacion': EVALUACION_CONFIG,
    '/evaluacion-pares': ARBITRAJE_CONFIG,
    '/evaluacion-pares/proyecto': ARBITRAJE_PROYECTO_CONFIG,

    '/usuarios': USUARIOS_CONFIG,
    '/auditoria': AUDITORIA_CONFIG,
    '/grupos': GRUPOS_CONFIG,
    '/emails': EMAILS_CONFIG,
    '/plantillas': PLANTILLAS_CONFIG,
    '/admin/documentos': ALMACENAMIENTO_CONFIG
};

export { DEFAULT_CONFIG };

const ROUTE_ALIASES: Record<string, string> = {
    '/settings': '/configuracion',
    '/admin/configuracion': '/configuracion',
    '/formatos': '/plantillas',
    '/formatos-oficiales': '/plantillas',
    '/admin/plantillas': '/plantillas',
    '/templates': '/plantillas',
    '/solicitud': '/solicitudes',
    '/feedback': '/incidencias',
    '/sugerencias': '/incidencias',
    '/admin/incidencias': '/incidencias',
    '/admin/feedback': '/incidencias',
    '/admin/sugerencias': '/incidencias',
    '/admin': '/usuarios',
    '/admin/auditoria': '/auditoria',
    '/admin/audit': '/auditoria',
    '/admin/lopdp': '/lopdp',
    '/lopdp/admin': '/lopdp',
    '/admin/emails': '/emails',
    '/verificar-firma': '/verificacion',
    '/verify': '/verificacion',
    '/verificar-certificado': '/verificacion',
    '/arbitraje': '/evaluacion-pares',
    '/investigacion/arbitraje': '/evaluacion-pares',
    '/planificador-caces': '/analiticas',
    '/investigacion/planificador': '/analiticas'
};

export const normalizePathname = (path: string): string => {
    let rawPath = path.split('?')[0].split('#')[0] || '/';
    while (rawPath.length > 1 && rawPath.endsWith('/')) {
        rawPath = rawPath.slice(0, -1);
    }
    const cleanPath = rawPath || '/';

    if (ROUTE_ALIASES[cleanPath]) {
        return ROUTE_ALIASES[cleanPath];
    }

    const segments = cleanPath.split('/').filter(Boolean);

    if (
        segments[0] === 'verificacion' ||
        segments[0] === 'verificar-firma' ||
        segments[0] === 'verify' ||
        segments[0] === 'verificar-certificado'
    ) {
        return '/verificacion';
    }
    if (segments[0] === 'innovacion' && segments[1] === 'workspace') {
        return '/investigacion/workspace';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'workspace') {
        return '/investigacion/workspace';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'mis-proyectos' && segments[2] === 'workspace') {
        return '/investigacion/workspace';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'presupuesto') {
        return '/investigacion/presupuesto';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'mis-proyectos' && segments[2] === 'presupuesto') {
        return '/investigacion/presupuesto';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'equipo') {
        return '/investigacion/equipo';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'mis-proyectos' && segments[2] === 'equipo') {
        return '/investigacion/equipo';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'cronograma') {
        return '/investigacion/cronograma';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'mis-proyectos' && segments[2] === 'cronograma') {
        return '/investigacion/cronograma';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'informes-avance') {
        return '/investigacion/informes-avance';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'mis-proyectos' && segments[2] === 'informes-avance') {
        return '/investigacion/informes-avance';
    }
    if (segments[0] === 'investigacion' && segments[1] === 'revision-tecnica') {
        return '/investigacion/revision-tecnica';
    }
    if (
        (segments[0] === 'investigacion' && segments[1] === 'revision-informe-final') ||
        (segments[0] === 'investigacion' && segments[1] === 'mis-proyectos' && segments[2] === 'revision-informe-final')
    ) {
        return '/investigacion/revision-informe-final';
    }
    if (segments[0] === 'revisiones' && segments.length > 1) {
        return '/revisiones/evaluacion';
    }
    if (
        (segments[0] === 'evaluacion-pares' || segments[0] === 'arbitraje') &&
        segments[1] === 'proyecto' &&
        segments.length > 2
    ) {
        return '/evaluacion-pares/proyecto';
    }

    return cleanPath;
};

/**
 * Resuelve la configuración de ayuda con prioridad:
 * 1) contextKey explícito (submódulos, pestañas o secciones),
 * 2) ruta + query exacta si existe registrada,
 * 3) ruta normalizada en HELP_MAP,
 * 4) DEFAULT_CONFIG.
 */
export const resolveHelpConfig = (
    pathname: string,
    search = '',
    contextKey?: string
): HelpConfig => {
    if (contextKey && HELP_MAP[contextKey]) {
        return HELP_MAP[contextKey];
    }

    const cleanSearch = search.trim();
    if (cleanSearch) {
        const keyWithSearch = `${normalizePathname(pathname)}${cleanSearch.startsWith('?') ? cleanSearch : `?${cleanSearch}`}`;
        if (HELP_MAP[keyWithSearch]) {
            return HELP_MAP[keyWithSearch];
        }
    }

    const normalized = normalizePathname(pathname);
    return HELP_MAP[normalized] || DEFAULT_CONFIG;
};
