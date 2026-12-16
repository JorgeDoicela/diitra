import {
    Activity,
    Settings2,
    BarChart3,
    Bell,
    ShieldCheck,
    Award,
    Calendar,
    Inbox,
    MessageSquareWarning,
    Lightbulb,
    BadgeCheck,
    Trash2
} from 'lucide-react';
import type { HelpConfig, MockupProps } from '../types';
import {
    WfZone,
    WfSearchBar,
    WfSelect,
    WfTabs,
    WfButton,
    WfStatusBadge,
    WfListRow,
    WfMiniCard,
    WfDonutChart,
    WfBarChart,
    WfQrGlyph,
    WfCheckBadge,
    WfCalendarGrid,
    WfStepperRail,
    WfThreadBubbles
} from '../WireframePrimitives';

export const DEFAULT_CONFIG: HelpConfig = {
    icon: <Settings2 size={20} className="text-[#0070f3]" />,
    title: 'Módulo General del Sistema',
    summary: 'Consola unificada de acceso y administración del sistema de investigación e innovación DIITRA.',
    description: 'Centraliza la navegación entre los módulos de investigación, innovación, evaluación por pares y administración, junto con la paleta de comandos y la guía contextual.',
    steps: [
        {
            title: 'Navegación general y jerarquía lateral',
            description: 'Usa el panel lateral izquierdo para desplazarte entre los módulos habilitados según tu rol institucional (Docente Investigador, Estudiante, Revisor Externo o Administrador). Puedes contraer o expandir la barra lateral para ganar espacio de trabajo.',
            highlight: 'sidebar'
        },
        {
            title: 'Barra superior, rol activo y guía en vivo',
            description: 'En la barra superior verificas tu sesión, accedes a tus notificaciones y puedes abrir esta guía contextual en cualquier pantalla. La guía detecta automáticamente la ruta actual y tu perfil.',
            highlight: 'topbar'
        }
    ],
    compliance: 'Cumple con los estándares de accesibilidad digital y trazabilidad institucional exigidos en los modelos de evaluación externa y acreditación del CACES.',
    tips: [
        'Presiona Alt + K en cualquier pantalla para abrir la paleta de comandos y saltar rápidamente entre módulos.',
        'Si cuentas con múltiples atribuciones académicas, verifica tu rol activo antes de iniciar postulaciones o evaluaciones.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                {(['blue', 'emerald', 'amber'] as const).map((tone, idx) => (
                    <div key={idx} className="flex-1 rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1.5 space-y-1">
                        <WfStatusBadge tone={tone} barWidth="w-8" />
                        <span className="block w-1/2 h-2 rounded-full bg-slate-300 dark:bg-zinc-600" />
                    </div>
                ))}
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="blue" titleWidth="w-24" metaWidth="w-14" actionTone="blue" />
                <WfListRow dotTone="amber" titleWidth="w-20" metaWidth="w-12" actionTone="amber" />
                <WfListRow dotTone="emerald" titleWidth="w-24" metaWidth="w-16" actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const DASHBOARD_CONFIG: HelpConfig = {
    icon: <Activity size={20} className="text-[#0070f3]" />,
    title: 'Panel de Control de Investigación',
    summary: 'Tablero principal adaptado a tu rol institucional para gestionar y supervisar el ciclo de vida de proyectos I+D+i.',
    description: 'Centraliza el seguimiento de proyectos, tu carga horaria semanal de investigación asignada desde el distributivo académico, los próximos eventos del calendario y los accesos directos del periodo.',
    roleOverrides: {
        docente: {
            title: 'Panel del Investigador',
            summary: 'Resumen operativo de tus proyectos de investigación e innovación, carga horaria y entregas del periodo.',
            description: 'Visualiza el estado de tus propuestas (En Ejecución, En Revisión, Borradores), tus horas semanales de dedicación investigativa y la actividad reciente de tus equipos.'
        },
        estudiante: {
            title: 'Panel de Estudiante Investigador',
            summary: 'Seguimiento de los proyectos formativos y actividades de aprendizaje práctico (APE) en los que participas.',
            description: 'Consulta los proyectos asignados, tus próximos hitos del calendario y el historial de participaciones certificables.'
        },
        revisor: {
            title: 'Panel de Revisión por Pares',
            summary: 'Acceso directo a tus evaluaciones asignadas y seguimiento de plazos de dictamen.',
            description: 'Visualiza las propuestas pendientes de calificación, los eventos programados y el acceso inmediato a la consola de evaluación anónima.'
        },
        admin: {
            title: 'Panel de Administración DIITRA',
            summary: 'Vista ejecutiva integral del departamento, convocatorias vigentes, proyectos institucionales y cumplimiento CACES.',
            description: 'Supervisa la cartera global de proyectos I+D+i, el presupuesto departamental, las revisiones por pares en curso y las alertas operativas.'
        }
    },
    steps: [
        {
            title: 'Seguimiento de proyectos y filtros por estado',
            description: 'Consulta tus proyectos filtrando por estado (Todos, En Ejecución, En Revisión o Borradores) o inicia una nueva postulación directa cuando haya una convocatoria abierta.',
            highlight: 'content-top'
        },
        {
            title: 'Resumen del periodo, carga horaria y actividad',
            description: 'En la columna derecha revisas tus próximos eventos, métricas del periodo (proyectos activos, productos validados, horas de investigación, informes pendientes) y tu dedicación semanal según el distributivo.',
            highlight: 'content-bottom'
        },
        {
            title: 'Identificación institucional y accesos rápidos',
            description: 'Verifica en la barra superior la institución y en el pie del menú lateral tu rol activo. Usa los botones superiores para saltar directo a Mis Investigaciones o Mis Innovaciones.',
            highlight: 'topbar'
        }
    ],
    compliance: 'Mapea directamente los indicadores del Criterio de Investigación e Innovación del CACES, certificando la dedicación horaria docente y la producción científica institucional.',
    tips: [
        {
            text: 'Si tus horas semanales de investigación no coinciden con tu distributivo, solicita al administrador validar la sincronización institucional.',
            roles: ['docente', 'admin']
        },
        'Usa el atajo Alt + K en el buscador superior para localizar cualquier proyecto o módulo por nombre.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <div className="space-y-1">
                    <span className="block w-24 h-2 rounded-full bg-slate-700 dark:bg-zinc-200" />
                    <span className="block w-32 h-1 rounded-full bg-slate-200 dark:bg-zinc-700" />
                </div>
                <div className="flex items-center gap-1">
                    <WfButton tone="neutral" widthClass="w-12" heightClass="h-3.5" />
                    <WfButton tone="blue" widthClass="w-12" heightClass="h-3.5" />
                </div>
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfZone className={`flex-[1.35] justify-between ${highlightBottomClass}`}>
                    <div className="space-y-1">
                        <WfTabs count={4} activeIndex={0} />
                        <WfListRow dotTone="blue" titleWidth="w-24" metaWidth="w-14" actionTone="blue" />
                        <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                    </div>
                    <WfBarChart />
                </WfZone>
                <WfZone className={`flex-1 justify-between ${highlightBottomClass}`}>
                    <div className="space-y-1.5">
                        <WfStatusBadge tone="blue" barWidth="w-12" />
                        <div className="space-y-1 pt-0.5">
                            <WfListRow dotTone="emerald" titleWidth="w-12" metaWidth="w-8" />
                            <WfListRow dotTone="amber" titleWidth="w-14" metaWidth="w-10" />
                        </div>
                    </div>
                    <div className="rounded border border-slate-200 dark:border-zinc-800 p-1.5 space-y-1">
                        <WfStatusBadge tone="blue" barWidth="w-10" />
                        <span className="block w-full h-1 rounded-full bg-slate-200 dark:bg-zinc-700" />
                    </div>
                </WfZone>
            </div>
        </>
    )
};

export const SETTINGS_CONFIG: HelpConfig = {
    icon: <Settings2 size={20} className="text-[#0070f3]" />,
    title: 'Mi Cuenta y Parámetros',
    summary: 'Consola de configuración personal, perfiles académicos, firma electrónica y parámetros normativos.',
    description: 'Espacio para administrar tus datos de contacto, identificadores académicos (ORCID, Google Scholar), certificado de firma electrónica y, para administradores, los parámetros normativos del sistema.',
    steps: [
        {
            title: 'Perfil académico y filiación institucional',
            description: 'Actualiza tus enlaces ORCID, Scopus o Google Scholar y verifica tu departamento académico para que los documentos generados incluyan metadatos exactos.',
            highlight: 'content-top'
        },
        {
            title: 'Certificado de firma electrónica (.p12 / .pfx)',
            description: 'Configura y valida tu firma electrónica institucional para suscribir protocolos, contratos, informes de avance y dictámenes con validez normativa.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Alineado con la Ley de Comercio Electrónico, Firmas Electrónicas y Mensajes de Datos y los requerimientos de autenticidad documental del CACES.',
    tips: [
        'Comprueba la fecha de vigencia de tu certificado .p12 antes del cierre de convocatorias o emisión de actas.',
        'Mantén tu identificador ORCID enlazado para sincronizar automáticamente tu producción científica.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone className={`shrink-0 ${highlightTopClass}`}>
                <WfTabs count={3} activeIndex={0} />
                <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#0070f3]/15 border border-[#0070f3]/40 shrink-0" />
                        <div className="space-y-1">
                            <span className="block w-24 h-1.5 rounded-full bg-slate-300 dark:bg-zinc-600" />
                            <span className="block w-16 h-1 rounded-full bg-slate-200 dark:bg-zinc-700" />
                        </div>
                    </div>
                    <WfButton tone="blue" widthClass="w-12" />
                </div>
            </WfZone>
            <WfZone className={`flex-1 justify-between ${highlightBottomClass}`}>
                <div className="grid grid-cols-2 gap-1.5">
                    <div className="rounded border border-slate-200 dark:border-zinc-800 p-1.5 space-y-1">
                        <span className="block w-12 h-1 rounded-full bg-slate-300 dark:bg-zinc-600" />
                        <span className="block w-full h-2.5 rounded border border-slate-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900" />
                    </div>
                    <div className="rounded border border-slate-200 dark:border-zinc-800 p-1.5 space-y-1">
                        <span className="block w-14 h-1 rounded-full bg-slate-300 dark:bg-zinc-600" />
                        <span className="block w-full h-2.5 rounded border border-slate-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900" />
                    </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 dark:border-zinc-800 pt-1.5">
                    <WfStatusBadge tone="emerald" barWidth="w-20" />
                    <WfButton tone="neutral" widthClass="w-12" />
                </div>
            </WfZone>
        </>
    )
};

export const ANALYTICS_CONFIG: HelpConfig = {
    icon: <BarChart3 size={20} className="text-[#0070f3]" />,
    title: 'Analíticas e Indicadores CACES',
    summary: 'Tablero estadístico de producción científica, presupuesto ejecutado y cumplimiento de estándares CACES.',
    description: 'Consola de inteligencia institucional para evaluar el desempeño de los proyectos I+D+i por carrera, periodo lectivo, líneas de investigación y cumplimiento de indicadores de acreditación.',
    steps: [
        {
            title: 'Filtros multidimensionales y planificador CACES',
            description: 'Segmenta los indicadores por periodo académico, carrera o línea de investigación, o cambia a la pestaña de Planificador CACES para proyectar el cumplimiento de metas.',
            highlight: 'content-top'
        },
        {
            title: 'Gráficas comparativas y exportación ejecutiva',
            description: 'Analiza la distribución de proyectos y producción científica en los gráficos comparativos y genera reportes consolidados en PDF o Excel para comités de evaluación.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Calcula directamente los indicadores del modelo de evaluación institucional CACES para investigación, desarrollo tecnológico e innovación.',
    tips: [
        'Cambia a la pestaña de Cumplimiento CACES para identificar brechas por carrera antes del cierre del periodo.',
        'Exporta el reporte consolidado tras validar los productos científicos del semestre.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <div className="flex items-center gap-1.5">
                    <WfSelect widthClass="w-16" active />
                    <WfSelect widthClass="w-14" />
                </div>
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <div className={`flex-1 flex gap-1.5 min-h-0 rounded-lg border p-2 transition-all duration-300 ${highlightBottomClass}`}>
                <WfDonutChart />
                <WfBarChart />
            </div>
        </>
    )
};

export const NOTIFICATIONS_CONFIG: HelpConfig = {
    icon: <Bell size={20} className="text-[#0070f3]" />,
    title: 'Centro de Notificaciones',
    summary: 'Bandeja de alertas en tiempo real sobre convocatorias, dictámenes, plazos y aprobaciones.',
    description: 'Reúne los avisos generados por el sistema sobre cambios de estado en tus proyectos, asignaciones de revisión por pares, observaciones y vencimientos próximos.',
    steps: [
        {
            title: 'Filtrado de alertas y estado de lectura',
            description: 'Alterna entre todas las notificaciones y las no leídas, o márcalas como revisadas con un clic para mantener limpia tu bandeja operativa.',
            highlight: 'content-top'
        },
        {
            title: 'Acceso directo al expediente asociado',
            description: 'Haz clic en cualquier notificación para navegar directamente al proyecto, revisión o solicitud vinculada.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Respalda el registro oportuno de notificaciones administrativas y académicas dentro de los flujos formales del sistema.',
    tips: [
        'Las notificaciones críticas también se reflejan en la campana superior sin necesidad de recargar la página.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfTabs count={2} activeIndex={0} />
                <WfButton tone="neutral" widthClass="w-14" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="blue" titleWidth="w-28" metaWidth="w-16" actionTone="blue" />
                <WfListRow dotTone="amber" titleWidth="w-24" metaWidth="w-14" actionTone="neutral" />
                <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const VERIFY_CONFIG: HelpConfig = {
    icon: <ShieldCheck size={20} className="text-[#0070f3]" />,
    title: 'Verificación Pública de Documentos',
    summary: 'Portal de comprobación de autenticidad de documentos y certificados emitidos por DIITRA.',
    description: 'Permite validar la integridad de actas, contratos, protocolos y certificados mediante el código institucional o escaneo del código QR impreso en el documento.',
    steps: [
        {
            title: 'Ingreso o escaneo del código de verificación',
            description: 'Introduce el código alfanumérico o abre la URL del QR del documento para consultar su registro oficial en el sistema.',
            highlight: 'content-top'
        },
        {
            title: 'Validación criptográfica y metadatos de emisión',
            description: 'Comprueba los firmantes, la fecha de emisión, el hash de integridad y el estado vigente del documento emitido.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Garantiza la trazabilidad y no repudio de documentos académicos oficiales frente a auditorías internas y externas.',
    tips: [
        'Si un documento fue anulado o reemplazado por una versión posterior, el verificador mostrará su estado actualizado.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <WfZone layout="row" className={`flex-1 items-center ${highlightBottomClass}`}>
                <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-1.5">
                        <WfCheckBadge />
                        <span className="w-24 h-2 rounded-full bg-emerald-500/70" />
                    </div>
                    <WfListRow dotTone="emerald" titleWidth="w-24" metaWidth="w-16" />
                    <WfListRow dotTone="blue" titleWidth="w-20" metaWidth="w-12" />
                </div>
                <WfQrGlyph />
            </WfZone>
        </>
    )
};

export const CONVOCATORIAS_CONFIG: HelpConfig = {
    icon: <Award size={20} className="text-[#0070f3]" />,
    title: 'Convocatorias de Investigación',
    summary: 'Gestión y postulación a convocatorias institucionales de investigación, desarrollo e innovación.',
    description: 'Muestra los llamados vigentes con sus fechas de apertura y cierre, bases técnicas, montos máximos financiables y acceso directo para postular nuevas propuestas.',
    roleOverrides: {
        admin: {
            title: 'Administración de Convocatorias',
            summary: 'Creación, apertura, cronograma y cierre de convocatorias institucionales I+D+i.',
            description: 'Configura convocatorias anuales o extraordinarias, define sus bases, topes presupuestarios, fechas límite y supervisa las postulaciones recibidas.'
        }
    },
    steps: [
        {
            title: 'Exploración de convocatorias y plazos vigentes',
            description: 'Revisa el estado de cada convocatoria (Abierta, Próxima o Cerrada), el periodo académico asociado y la fecha límite de recepción de propuestas.',
            highlight: 'content-top'
        },
        {
            title: 'Inicio de postulación o administración de bases',
            description: 'Como investigador, selecciona una convocatoria abierta para iniciar tu postulación. Como administrador, gestiona las bases y habilita o cierra convocatorias.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Documenta la transparencia y publicidad de los llamados concursables de investigación conforme a la normativa institucional y criterios CACES.',
    tips: [
        'Verifica la fecha y hora de cierre antes de enviar tu protocolo definitivo para evitar bloqueos de último minuto.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfSelect widthClass="w-14" />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <WfZone layout="grid2" className={`flex-1 ${highlightBottomClass}`}>
                <WfMiniCard dotTone="emerald" progress={80} actionTone="blue" />
                <WfMiniCard dotTone="amber" progress={45} actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const CALENDARIO_CONFIG: HelpConfig = {
    icon: <Calendar size={20} className="text-[#0070f3]" />,
    title: 'Calendario de Investigación y Kanban',
    summary: 'Agenda unificada de hitos académicos, entregas de informes, defensas y tablero personal de tareas.',
    description: 'Integra las fechas clave de convocatorias, vencimientos de informes de avance y notas rápidas organizadas en calendario mensual y tablero Kanban.',
    steps: [
        {
            title: 'Vista mensual de hitos y eventos institucionales',
            description: 'Visualiza los plazos de entregas, reuniones de equipo y cierres de convocatoria en la grilla mensual con códigos de color.',
            highlight: 'content-top'
        },
        {
            title: 'Tablero de notas rápidas y seguimiento operativo',
            description: 'Organiza recordatorios personales en columnas de estado para no perder ningún entregable o revisión pendiente.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Facilita el cumplimiento oportuno de los cronogramas de ejecución de proyectos aprobados.',
    tips: [
        'Puedes arrastrar o actualizar tus notas rápidas desde el tablero sin afectar los hitos oficiales del proyecto.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfTabs count={2} activeIndex={0} />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <WfZone className={`flex-1 ${highlightBottomClass}`}>
                <WfCalendarGrid highlightedDays={[2, 6, 10, 12]} />
            </WfZone>
        </>
    )
};

export const SOLICITUDES_CONFIG: HelpConfig = {
    icon: <Inbox size={20} className="text-[#0070f3]" />,
    title: 'Solicitudes y Trámites',
    summary: 'Ventanilla de gestión de solicitudes académicas, prórrogas, cambios de equipo y avales.',
    description: 'Permite registrar y dar seguimiento a solicitudes formales asociadas a proyectos de investigación, con trazabilidad de estado y resolución administrativa.',
    steps: [
        {
            title: 'Registro y filtrado de solicitudes',
            description: 'Filtra por estado (Pendientes, Aprobadas, Rechazadas) o crea una nueva solicitud adjuntando el sustento correspondiente.',
            highlight: 'content-top'
        },
        {
            title: 'Trazabilidad y respuesta de coordinación',
            description: 'Consulta el historial de revisión y la resolución emitida sobre cada trámite ingresado.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Registra formalmente las modificaciones aprobadas durante la ejecución de proyectos para auditoría académica.',
    tips: [
        'Detalla el código del proyecto y la justificación técnica al enviar solicitudes de prórroga o cambio de integrantes.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfSelect widthClass="w-14" />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="amber" titleWidth="w-24" metaWidth="w-16" actionTone="blue" />
                <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-14" actionTone="neutral" />
                <WfListRow dotTone="rose" titleWidth="w-24" metaWidth="w-12" actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const INCIDENCIAS_CONFIG: HelpConfig = {
    icon: <MessageSquareWarning size={20} className="text-[#0070f3]" />,
    title: 'Buzón de Incidencias y Soporte',
    summary: 'Canal directo para reportar fallos técnicos, observaciones de plataforma o mejoras operativas.',
    description: 'Permite enviar reportes con contexto de pantalla y dar seguimiento a la atención brindada por el equipo administrador del sistema.',
    steps: [
        {
            title: 'Registro de incidencia o sugerencia',
            description: 'Describe el inconveniente encontrado, la pantalla afectada y envía el reporte para su atención.',
            highlight: 'content-top'
        },
        {
            title: 'Seguimiento e hilo de respuesta',
            description: 'Revisa el estado de tus tickets y las respuestas enviadas por el administrador.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Contribuye a la mejora continua y disponibilidad operativa de la plataforma institucional.',
    tips: [
        'Incluye pasos breves para reproducir el problema y agilizar la solución técnica.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <div className={`flex-1 flex gap-1.5 min-h-0 rounded-lg border p-2 transition-all duration-300 ${highlightBottomClass}`}>
                <div className="flex-1 space-y-1 divide-y divide-slate-100 dark:divide-zinc-800">
                    <WfListRow dotTone="amber" titleWidth="w-16" metaWidth="w-10" />
                    <WfListRow dotTone="emerald" titleWidth="w-14" metaWidth="w-10" />
                </div>
                <WfThreadBubbles />
            </div>
        </>
    )
};

export const INNOVACION_CONFIG: HelpConfig = {
    icon: <Lightbulb size={20} className="text-[#0070f3]" />,
    title: 'Proyectos de Innovación Tecnológica',
    summary: 'Espacio dedicado a iniciativas de desarrollo tecnológico, prototipos, transferencia y vinculación productiva.',
    description: 'Centraliza los proyectos de innovación institucional, su nivel de madurez tecnológica (TRL), equipo participante y acceso al espacio de trabajo documental.',
    steps: [
        {
            title: 'Cartera de proyectos de innovación',
            description: 'Filtra y consulta los proyectos de innovación tecnológica registrados en el periodo vigente.',
            highlight: 'content-top'
        },
        {
            title: 'Espacio colaborativo y seguimiento TRL',
            description: 'Abre cualquier iniciativa para redactar su ficha técnica, evidenciar avances de prototipo y gestionar entregables.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Respalda los indicadores de innovación, transferencia tecnológica y vinculación con el entorno evaluados por el CACES.',
    tips: [
        'Actualiza periódicamente las evidencias de validación de prototipo para reflejar el avance real del TRL.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfSelect widthClass="w-14" active />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <WfZone layout="grid2" className={`flex-1 ${highlightBottomClass}`}>
                <WfMiniCard dotTone="blue" progress={75} actionTone="blue" />
                <WfMiniCard dotTone="emerald" progress={90} actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const CERTIFICADOS_CONFIG: HelpConfig = {
    icon: <BadgeCheck size={20} className="text-[#0070f3]" />,
    title: 'Mis Certificados',
    summary: 'Repositorio personal de certificados oficiales de participación, dirección y producción científica.',
    description: 'Permite consultar y descargar los certificados emitidos por DIITRA con código QR de verificación pública.',
    steps: [
        {
            title: 'Búsqueda de certificados emitidos',
            description: 'Localiza tus certificados por periodo, proyecto o rol desempeñado.',
            highlight: 'content-top'
        },
        {
            title: 'Descarga y validación mediante código QR',
            description: 'Descarga el documento oficial en PDF o abre su enlace de verificación pública.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Asegura la autenticidad e integridad de las certificaciones académicas emitidas por el departamento.',
    tips: [
        'Comparte el enlace de verificación o el PDF original para trámites de recategorización o evaluación docente.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfSelect widthClass="w-14" />
            </WfZone>
            <WfZone layout="row" className={`flex-1 items-center ${highlightBottomClass}`}>
                <div className="flex-1 divide-y divide-slate-100 dark:divide-zinc-800">
                    <WfListRow dotTone="emerald" titleWidth="w-24" metaWidth="w-14" actionTone="blue" />
                    <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                </div>
                <WfQrGlyph />
            </WfZone>
        </>
    )
};

export const PAPELERA_CONFIG: HelpConfig = {
    icon: <Trash2 size={20} className="text-[#0070f3]" />,
    title: 'Papelera de Reciclaje',
    summary: 'Recuperación segura de borradores y elementos eliminados recientemente.',
    description: 'Mantiene temporalmente los registros enviados a la papelera para permitir su restauración antes de una depuración definitiva.',
    steps: [
        {
            title: 'Listado de elementos eliminados',
            description: 'Identifica el borrador o registro que deseas recuperar junto con su fecha de eliminación.',
            highlight: 'content-top'
        },
        {
            title: 'Restauración al flujo activo',
            description: 'Restaura el elemento para devolverlo a su bandeja original sin pérdida de información.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Previene la pérdida accidental de información académica durante la formulación de propuestas.',
    tips: [
        'Verifica que no exista un duplicado activo antes de restaurar un borrador.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfButton tone="neutral" widthClass="w-12" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="amber" titleWidth="w-24" metaWidth="w-14" actionTone="blue" />
                <WfListRow dotTone="neutral" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const ARCO_CONFIG: HelpConfig = {
    icon: <ShieldCheck size={20} className="text-[#0070f3]" />,
    title: 'Derechos ARCO y Privacidad (LOPDP)',
    summary: 'Ejercicio de derechos de acceso, rectificación, cancelación y oposición sobre datos personales.',
    description: 'Portal de transparencia para consultar el tratamiento de tus datos personales en DIITRA y gestionar solicitudes amparadas en la LOPDP.',
    steps: [
        {
            title: 'Registro y consulta de solicitudes ARCO',
            description: 'Selecciona el tipo de derecho que deseas ejercer y registra tu solicitud con el respaldo correspondiente.',
            highlight: 'content-top'
        },
        {
            title: 'Seguimiento de respuesta institucional',
            description: 'Monitorea el estado de atención dentro de los plazos legales establecidos.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Da cumplimiento directo a la Ley Orgánica de Protección de Datos Personales (LOPDP) del Ecuador.',
    tips: [
        'Describe con claridad el dato específico sobre el cual solicitas actualización o aclaración.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="emerald" barWidth="w-16" />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <WfZone className={`flex-1 justify-center ${highlightBottomClass}`}>
                <WfStepperRail />
            </WfZone>
        </>
    )
};

export const LOPDP_ADMIN_CONFIG: HelpConfig = {
    icon: <ShieldCheck size={20} className="text-[#0070f3]" />,
    title: 'Administración LOPDP y Consentimientos',
    summary: 'Consola de gobernanza de privacidad, consentimientos informados y atención de solicitudes ARCO.',
    description: 'Permite al administrador auditar la aceptación de políticas de privacidad, gestionar versiones de consentimiento y atender requerimientos de titulares.',
    steps: [
        {
            title: 'Monitoreo de consentimientos activos',
            description: 'Verifica el estado de aceptación de las políticas vigentes entre los usuarios registrados.',
            highlight: 'content-top'
        },
        {
            title: 'Gestión de solicitudes ARCO recibidas',
            description: 'Revisa, atiende y documenta la resolución de solicitudes dentro de los plazos normativos.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Asegura la trazabilidad de consentimientos y el cumplimiento auditable de la LOPDP.',
    tips: [
        'Conserva el historial de resoluciones para eventuales auditorías de protección de datos.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfTabs count={2} activeIndex={0} />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="emerald" titleWidth="w-24" metaWidth="w-14" actionTone="neutral" />
                <WfListRow dotTone="blue" titleWidth="w-20" metaWidth="w-12" actionTone="blue" />
                <WfListRow dotTone="amber" titleWidth="w-24" metaWidth="w-16" actionTone="neutral" />
            </WfZone>
        </>
    )
};
