import {
    Shield,
    History,
    Settings2,
    Mail,
    Award,
    LayoutTemplate,
    HardDrive
} from 'lucide-react';
import type { HelpConfig, MockupProps } from '../types';
import { FEATURES } from '../../../../core/config/features';
import {
    WfZone,
    WfSearchBar,
    WfSelect,
    WfTabs,
    WfButton,
    WfStatusBadge,
    WfListRow,
    WfMiniCard,
    WfDiffPanel,
    WfDocSheet
} from '../WireframePrimitives';

export const USUARIOS_CONFIG: HelpConfig = {
    icon: <Shield size={20} className="text-[#0070f3]" />,
    title: 'Consola de Gestión de Usuarios y Roles',
    summary: 'Control administrativo de identidades, perfiles académicos y asignación de roles en DIITRA.',
    description: 'Sección para gestionar accesos y permisos de usuarios. Permite asignar roles institucionales, verificar firmas electrónicas y registrar evaluadores externos.',
    steps: [
        {
            title: 'Asignación dinámica de roles y capacidades',
            description: 'Activa o revoca roles directamente en la lista de usuarios (Administrador DIITRA, Docente Investigador, Estudiante o Revisor Externo) sincronizados con el sistema institucional.',
            highlight: 'content-bottom'
        },
        {
            title: 'Registro formal de evaluadores externos',
            description: 'Registra profesionales evaluadores de otras instituciones detallando su identificación, afiliación, especialidad y perfil ORCID.',
            highlight: 'content-top'
        },
        {
            title: 'Auditoría de firmas y perfiles académicos',
            description: 'Consulta el estado de firma electrónica de cada usuario, su filiación académica y los accesos recientes registrados.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Respalda la transparencia en la conformación del tribunal evaluador externo y el control de accesos exigido por el CACES y la LOPDP.',
    tips: [
        'Al registrar un evaluador externo, el sistema envía sus credenciales seguras de acceso.',
        'Usa los filtros de rol para localizar rápidamente a los revisores disponibles.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone className={`shrink-0 ${highlightTopClass}`}>
                <div className="flex items-center justify-between gap-2">
                    <WfTabs count={3} activeIndex={0} />
                    <WfButton tone="blue" widthClass="w-14" />
                </div>
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow avatar dotTone="emerald" titleWidth="w-24" metaWidth="w-16" actionTone="blue" />
                <WfListRow avatar dotTone="blue" titleWidth="w-20" metaWidth="w-14" actionTone="neutral" />
                <WfListRow avatar dotTone="amber" titleWidth="w-24" metaWidth="w-12" actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const AUDITORIA_CONFIG: HelpConfig = {
    icon: <History size={20} className="text-[#0070f3]" />,
    title: 'Registro de Auditoría del Sistema',
    summary: 'Bitácora inmutable de acciones, cambios de datos y trazabilidad de seguridad.',
    description: 'Módulo de seguridad que registra cronológicamente cada operación crítica en DIITRA: usuario, módulo, acción, fecha, dirección IP y valores modificados.',
    steps: [
        {
            title: 'Filtros de búsqueda y consulta de registros',
            description: 'Filtra las transacciones por módulo, tipo de acción, rango de fechas o usuario operante.',
            highlight: 'content-top'
        },
        {
            title: 'Inspección de diferencias estructuradas (Diff)',
            description: 'Selecciona cualquier evento de la bitácora para comparar los valores anteriores y nuevos de cada campo modificado.',
            highlight: 'content-bottom'
        },
        {
            title: 'Exportación certificada de reportes',
            description: 'Genera un reporte consolidado en Excel con código de verificación para respaldar auditorías internas o externas.',
            highlight: 'content-top'
        }
    ],
    compliance: 'Garantiza el cumplimiento de los estándares de integridad y trazabilidad exigidos en procesos de acreditación CACES y auditoría LOPDP.',
    tips: [
        'Copia el detalle de cambios desde el visor lateral para documentar incidencias o revisiones técnicas.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <div className="flex items-center gap-1.5">
                    <WfSelect widthClass="w-16" active />
                    <WfSelect widthClass="w-14" />
                </div>
                <WfButton tone="neutral" widthClass="w-14" />
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfZone className={`flex-[1.3] divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                    <WfListRow dotTone="amber" titleWidth="w-20" metaWidth="w-12" />
                    <WfListRow dotTone="emerald" titleWidth="w-16" metaWidth="w-10" />
                </WfZone>
                <WfDiffPanel />
            </div>
        </>
    )
};

export const CONFIGURACION_CONFIG: HelpConfig = {
    icon: <Settings2 size={20} className="text-[#0070f3]" />,
    title: 'Parámetros Normativos y Catálogos',
    summary: FEATURES.SHOW_ACADEMIC_DOMAINS
        ? 'Administración de líneas de investigación, periodos, rúbricas, dominios y métricas CACES.'
        : 'Administración de líneas de investigación, periodos, rúbricas y métricas CACES.',
    description: 'Consola de parametrización institucional donde se definen las líneas y sublíneas de investigación, periodos lectivos, tipos de producto y criterios de evaluación.',
    steps: [
        {
            title: 'Gestión de catálogos académicos',
            description: FEATURES.SHOW_ACADEMIC_DOMAINS
                ? 'Navega por las pestañas para configurar periodos, líneas de investigación, tipos de producto, dominios e indicadores CACES.'
                : 'Navega por las pestañas para configurar periodos, líneas de investigación, tipos de producto e indicadores CACES.',
            highlight: 'content-top'
        },
        {
            title: 'Edición y vigencia de parámetros',
            description: 'Crea, edita o desactiva registros normativos manteniendo la integridad de los proyectos históricos.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Alinea la operación de la plataforma con las políticas vigentes de investigación del ISTPET y los criterios CACES.',
    tips: [
        'Desactiva parámetros obsoletos en lugar de eliminarlos para conservar la trazabilidad de proyectos anteriores.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfTabs count={4} activeIndex={0} />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="blue" titleWidth="w-24" metaWidth="w-14" actionTone="neutral" />
                <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                <WfListRow dotTone="blue" titleWidth="w-24" metaWidth="w-16" actionTone="blue" />
            </WfZone>
        </>
    )
};

export const EMAILS_CONFIG: HelpConfig = {
    icon: <Mail size={20} className="text-[#0070f3]" />,
    title: 'Motor de Correos Institucionales',
    summary: 'Envío de comunicados masivos, selección de destinatarios por rol y registro de historial.',
    description: 'Herramienta para redactar comunicaciones oficiales dirigidas a investigadores, evaluadores o grupos específicos, con seguimiento de envíos realizados.',
    steps: [
        {
            title: 'Selección de destinatarios y redacción',
            description: 'Elige grupos por rol o usuarios puntuales, define el asunto y redacta el comunicado institucional.',
            highlight: 'content-top'
        },
        {
            title: 'Historial de envíos y verificación',
            description: 'Consulta los correos despachados, destinatarios alcanzados y estado de entrega.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Centraliza las comunicaciones oficiales del departamento con respaldo auditable.',
    tips: [
        'Verifica los destinatarios seleccionados antes de despachar notificaciones de cierre de convocatoria.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSelect widthClass="w-20" active />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfDocSheet />
                <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                    <WfListRow dotTone="emerald" titleWidth="w-16" metaWidth="w-10" />
                    <WfListRow dotTone="blue" titleWidth="w-14" metaWidth="w-10" />
                </WfZone>
            </div>
        </>
    )
};

export const GRUPOS_CONFIG: HelpConfig = {
    icon: <Award size={20} className="text-[#0070f3]" />,
    title: 'Grupos y Semilleros de Investigación',
    summary: 'Gestión de grupos de investigación, líneas asociadas, integrantes y proyección pública.',
    description: 'Permite crear y administrar grupos y semilleros institucionales, vincular docentes y estudiantes, y publicar su ficha informativa en el portal público.',
    steps: [
        {
            title: 'Catálogo de grupos y semilleros',
            description: 'Consulta los grupos activos por área del conocimiento o crea un nuevo grupo con su coordinador y líneas de trabajo.',
            highlight: 'content-top'
        },
        {
            title: 'Detalle de integrantes y producción',
            description: 'Administra los miembros del grupo, proyectos vinculados y visibilidad en el catálogo público institucional.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Respalda la estructura organizativa de grupos de investigación y semilleros estudiantiles evaluada por el CACES.',
    tips: [
        'Mantén actualizada la descripción y líneas del grupo para su correcta difusión institucional.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <WfZone layout="grid2" className={`flex-1 ${highlightBottomClass}`}>
                <WfMiniCard dotTone="blue" progress={85} actionTone="blue" />
                <WfMiniCard dotTone="emerald" progress={70} actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const PLANTILLAS_CONFIG: HelpConfig = {
    icon: <LayoutTemplate size={20} className="text-[#0070f3]" />,
    title: 'Formatos Oficiales y Plantillas',
    summary: 'Diseñador visual de moldes institucionales y repositorio de formatos oficiales V1.',
    description: 'Permite a los investigadores consultar y descargar formatos oficiales vigentes y, a los administradores, diseñar los bloques estructurales de protocolos e informes.',
    roleOverrides: {
        docente: {
            title: 'Formatos Oficiales DIITRA',
            summary: 'Consulta de formatos institucionales vigentes para protocolos, informes de avance, cierre y APE.',
            description: 'Explora la estructura de los formatos normativos oficiales utilizados en el sistema para preparar tus postulaciones y entregables.'
        }
    },
    steps: [
        {
            title: 'Selección de formato institucional',
            description: 'Elige entre los formatos oficiales registrados (Protocolo de Investigación, Informe de Avance, Informe Final o Plan APE).',
            highlight: 'content-top'
        },
        {
            title: 'Lienzo interactivo y propiedades del bloque',
            description: 'Configura encabezados, colores institucionales, secciones y campos sin alterar los proyectos ya instanciados.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Estandariza la presentación formal de documentos académicos y científicos del ISTPET.',
    tips: [
        'Los cambios en una plantilla maestra aplican únicamente a nuevas instancias creadas a partir de ese momento.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSelect widthClass="w-20" active />
                <div className="flex items-center gap-1">
                    <WfButton tone="neutral" widthClass="w-10" />
                    <WfButton tone="blue" widthClass="w-12" />
                </div>
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfDocSheet stamped />
                <WfZone className={`w-[36%] justify-between ${highlightBottomClass}`}>
                    <WfStatusBadge tone="blue" barWidth="w-10" />
                    <div className="space-y-1.5">
                        <span className="block w-full h-3 rounded border border-slate-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900" />
                        <span className="block w-full h-3 rounded border border-slate-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900" />
                    </div>
                    <WfButton tone="blue" widthClass="w-full" />
                </WfZone>
            </div>
        </>
    )
};

export const ALMACENAMIENTO_CONFIG: HelpConfig = {
    icon: <HardDrive size={20} className="text-[#0070f3]" />,
    title: 'Mantenimiento Documental',
    summary: 'Consola administrativa de archivos, snapshots documentales y control de almacenamiento.',
    description: 'Supervisa los documentos generados, respaldos de instancias y limpieza controlada de archivos temporales del repositorio.',
    steps: [
        {
            title: 'Exploración de documentos almacenados',
            description: 'Consulta el inventario de documentos emitidos y su estado de integridad.',
            highlight: 'content-top'
        },
        {
            title: 'Depuración y respaldo controlado',
            description: 'Ejecuta tareas de mantenimiento sobre archivos temporales preservando los documentos oficiales firmados.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Mantiene la disponibilidad e integridad del archivo documental institucional.',
    tips: [
        'Verifica siempre el estado de firma antes de depurar borradores antiguos.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfButton tone="neutral" widthClass="w-14" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="emerald" titleWidth="w-24" metaWidth="w-14" actionTone="neutral" />
                <WfListRow dotTone="blue" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                <WfListRow dotTone="amber" titleWidth="w-24" metaWidth="w-16" actionTone="rose" />
            </WfZone>
        </>
    )
};
