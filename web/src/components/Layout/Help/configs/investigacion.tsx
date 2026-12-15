import {
    PenTool,
    BookOpen,
    Award,
    Calendar,
    Activity,
    FileEdit,
    Wallet,
    Users,
    ClipboardCheck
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
    WfCalendarGrid,
    WfStepperRail,
    WfDocSheet,
    WfWorkspaceMockup
} from '../WireframePrimitives';

export const INVESTIGACION_CONFIG: HelpConfig = {
    icon: <PenTool size={20} className="text-[#0070f3]" />,
    title: 'Proyectos de Investigación',
    summary: 'Consola central para la formulación, seguimiento, contratación y cierre de proyectos I+D.',
    description: 'Proporciona un entorno estructurado para administrar propuestas científicas y tecnológicas del instituto, supervisar su estado, generar documentos oficiales y recopilar evidencias.',
    steps: [
        {
            title: 'Creación y filtrado de propuestas de investigación',
            description: 'Usa el botón de nueva postulación o filtra la cartera de proyectos por estado, periodo académico y carrera para acceder rápidamente a cada expediente.',
            highlight: 'content-top'
        },
        {
            title: 'Buzón de expedientes y contratos firmados',
            description: 'Consulta los documentos oficiales generados por el sistema, incluidos contratos de asignación, resoluciones del comité y actas con firma electrónica válida.',
            highlight: 'content-bottom'
        },
        {
            title: 'Cierre técnico e Informe Final de Resultados',
            description: 'Al completar el cronograma, compila el Informe Final vinculando entregables aprobados, informes de avance y evidencias de productos científicos.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Alineado con el Criterio de Investigación del CACES, garantizando la trazabilidad integral de proyectos, fondos y productos científicos.',
    tips: [
        'Verifica que las partidas presupuestarias respeten los topes establecidos en la convocatoria antes de enviar a revisión.',
        'Descarga una copia de tu contrato firmado una vez que el proyecto pase a ejecución.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfSelect widthClass="w-14" />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <WfZone className={`flex-1 justify-between ${highlightBottomClass}`}>
                <div className="grid grid-cols-2 gap-1.5">
                    <WfMiniCard dotTone="blue" progress={70} actionTone="blue" />
                    <WfMiniCard dotTone="emerald" progress={100} actionTone="neutral" />
                </div>
                <div className="border-t border-slate-100 dark:border-zinc-800 pt-1">
                    <WfListRow dotTone="emerald" titleWidth="w-28" metaWidth="w-14" actionTone="neutral" />
                </div>
            </WfZone>
        </>
    )
};

export const MIS_PROYECTOS_CONFIG: HelpConfig = {
    icon: <BookOpen size={20} className="text-[#0070f3]" />,
    title: 'Mis Proyectos de Investigación',
    summary: 'Gestión centralizada, edición de protocolos y seguimiento del ciclo de vida de tus proyectos.',
    description: 'Tablero principal para administrar tus propuestas enviadas y proyectos activos. Muestra el avance presupuestario, estado de revisión por pares, TRL y acceso al espacio de trabajo.',
    steps: [
        {
            title: 'Listado de proyectos y estado de dictamen',
            description: 'Identifica el estado de cada propuesta (Borrador, En Revisión, En Corrección, Aprobado o En Ejecución) y prioriza aquellas que requieren subsanación.',
            highlight: 'content-top'
        },
        {
            title: 'Acceso al espacio de trabajo colaborativo',
            description: 'Ingresa a cualquier proyecto para editar su protocolo en tiempo real, revisar el cronograma de entregables y validar la participación del equipo.',
            highlight: 'content-bottom'
        },
        {
            title: 'Seguimiento presupuestario y madurez TRL',
            description: 'Monitorea la barra de ejecución financiera y el nivel TRL estimado para asegurar el cumplimiento de metas dentro del plazo.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Respalda el cumplimiento de las metas anuales de producción científica conforme a la normativa institucional y los estándares CACES.',
    tips: [
        'Revisa periódicamente la pestaña En Corrección para responder a tiempo a las observaciones de los revisores.',
        'Puedes exportar el protocolo completo en formato PDF oficial desde el espacio de trabajo.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone className={`shrink-0 ${highlightTopClass}`}>
                <div className="flex items-center justify-between gap-2">
                    <WfSearchBar />
                    <WfSelect widthClass="w-14" />
                    <WfButton tone="blue" widthClass="w-14" />
                </div>
            </WfZone>
            <WfZone layout="grid2" className={`flex-1 ${highlightBottomClass}`}>
                <WfMiniCard dotTone="blue" progress={71} actionTone="blue" />
                <WfMiniCard dotTone="emerald" progress={67} actionTone="neutral" />
            </WfZone>
        </>
    )
};

export const WORKSPACE_CONFIG: HelpConfig = {
    icon: <FileEdit size={20} className="text-[#0070f3]" />,
    title: 'Espacio de Trabajo del Proyecto',
    summary: 'Editor colaborativo en tiempo real para redactar protocolos, informes y anexos normativos.',
    description: 'Entorno de redacción colaborativa con sincronización en vivo por secciones, control de bloqueos por estado de revisión, seguimiento de requisitos CACES y exportación oficial.',
    steps: [
        {
            title: 'Navegación por secciones del documento',
            description: 'Utiliza las pestañas o el índice lateral para desplazarte entre identificación, equipo humano, especificación técnica, presupuesto, cronograma y bibliografía.',
            highlight: 'content-top'
        },
        {
            title: 'Edición colaborativa en tiempo real',
            description: 'Redacta simultáneamente con tu equipo. Cada sección muestra indicadores de presencia y candados automáticos cuando entra en revisión o aprobación.',
            highlight: 'content-bottom'
        },
        {
            title: 'Envío a revisión y exportación oficial',
            description: 'Al completar las secciones obligatorias, envía el documento al flujo de evaluación o exporta la vista previa oficial en PDF.',
            highlight: 'topbar'
        }
    ],
    compliance: 'Preserva la estructura oficial de los formatos institucionales ISTPET y la trazabilidad de cambios por sección.',
    tips: [
        'Haz clic derecho sobre cualquier sección para copiar su contenido estructurado o revisar sus requisitos normativos.',
        'Los cambios se guardan automáticamente mientras editas.'
    ],
    videos: [],
    Mockup: WfWorkspaceMockup
};

export const PRESUPUESTO_CONFIG: HelpConfig = {
    icon: <Wallet size={20} className="text-[#0070f3]" />,
    title: 'Presupuesto del Proyecto',
    summary: 'Planificación, distribución por partidas y seguimiento de ejecución financiera.',
    description: 'Permite detallar rubros, fuentes de financiamiento (institucional o contraparte), montos ejecutados y respaldos de gasto del proyecto.',
    steps: [
        {
            title: 'Resumen financiero y techos presupuestarios',
            description: 'Consulta el total asignado, el porcentaje ejecutado y el saldo disponible según las bases de la convocatoria.',
            highlight: 'content-top'
        },
        {
            title: 'Registro y control de partidas',
            description: 'Administra cada ítem por categoría de gasto, justificando su vinculación con los objetivos del proyecto.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Asegura la transparencia financiera y la correspondencia entre recursos asignados y entregables científicos.',
    tips: [
        'Verifica que la suma de partidas no exceda el tope máximo definido en la convocatoria.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="blue" barWidth="w-16" />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="blue" titleWidth="w-24" progress={75} actionTone="neutral" />
                <WfListRow dotTone="emerald" titleWidth="w-20" progress={50} actionTone="neutral" />
                <WfListRow dotTone="amber" titleWidth="w-24" progress={30} actionTone="blue" />
            </WfZone>
        </>
    )
};

export const EQUIPO_CONFIG: HelpConfig = {
    icon: <Users size={20} className="text-[#0070f3]" />,
    title: 'Equipo de Investigación',
    summary: 'Conformación de investigadores principales, coinvestigadores y estudiantes colaboradores.',
    description: 'Gestiona los integrantes del proyecto, su rol dentro del equipo, las horas semanales dedicadas y las solicitudes de incorporación o reemplazo.',
    steps: [
        {
            title: 'Listado de integrantes y roles asignados',
            description: 'Visualiza al director del proyecto, coinvestigadores y estudiantes con su carga horaria y estado de vinculación.',
            highlight: 'content-top'
        },
        {
            title: 'Gestión de cambios e incorporaciones',
            description: 'Registra altas, bajas o ajustes de dedicación sujetas a validación de coordinación cuando el proyecto está en ejecución.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Documenta la participación formal de docentes y estudiantes para efectos de distributivo y acreditación CACES.',
    tips: [
        'Asegúrate de que cada integrante cuente con horas disponibles en su distributivo antes de incorporarlo.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow avatar dotTone="blue" titleWidth="w-24" metaWidth="w-14" actionTone="neutral" />
                <WfListRow avatar dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                <WfListRow avatar dotTone="amber" titleWidth="w-24" metaWidth="w-16" actionTone="blue" />
            </WfZone>
        </>
    )
};

export const ADOPCION_CONFIG: HelpConfig = {
    icon: <Award size={20} className="text-[#0070f3]" />,
    title: 'Adopción y Rescate de Proyectos',
    summary: 'Bandeja institucional de proyectos inconclusos disponibles para reasignación y continuidad.',
    description: 'Permite postularse para asumir la dirección de proyectos suspendidos o abandonados, preservando el trabajo previo y evitando la pérdida de recursos institucionales.',
    steps: [
        {
            title: 'Exploración de proyectos disponibles',
            description: 'Consulta el historial, grado de avance y motivo de vacancia de cada proyecto abierto para adopción.',
            highlight: 'content-top'
        },
        {
            title: 'Postulación formal de rescate',
            description: 'Presenta tu plan de culminación y cronograma ajustado para continuar el proyecto con respaldo institucional.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Protege la inversión institucional y la tasa de culminación efectiva de proyectos científicos.',
    tips: [
        'Revisa los productos previos ya cargados antes de estructurar el cronograma de cierre.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfSearchBar />
                <WfSelect widthClass="w-16" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="amber" titleWidth="w-24" progress={60} actionTone="blue" />
                <WfListRow dotTone="amber" titleWidth="w-20" progress={40} actionTone="blue" />
            </WfZone>
        </>
    )
};

export const CRONOGRAMA_CONFIG: HelpConfig = {
    icon: <Calendar size={20} className="text-[#0070f3]" />,
    title: 'Cronograma de Entregables (Gantt)',
    summary: 'Planificación temporal de actividades, hitos, responsables y fechas de entrega.',
    description: 'Visualiza la línea de tiempo de ejecución del proyecto para controlar el avance real frente a lo planificado.',
    steps: [
        {
            title: 'Línea temporal de fases e hitos',
            description: 'Revisa las barras de duración por actividad, los hitos críticos y los estados de cumplimiento.',
            highlight: 'content-top'
        },
        {
            title: 'Seguimiento de avances por actividad',
            description: 'Actualiza el porcentaje de cumplimiento y asocia evidencias conforme se completan las tareas.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Respalda el control de ejecución física del proyecto conforme a los plazos aprobados.',
    tips: [
        'Mantén actualizados los avances antes de generar cada informe semestral.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfTabs count={2} activeIndex={0} />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <WfZone className={`flex-1 ${highlightBottomClass}`}>
                <WfCalendarGrid highlightedDays={[1, 4, 8, 12]} />
            </WfZone>
        </>
    )
};

export const INFORMES_AVANCE_CONFIG: HelpConfig = {
    icon: <Activity size={20} className="text-[#0070f3]" />,
    title: 'Informes de Avance y Seguimiento',
    summary: 'Registro periódico de actividades ejecutadas, cumplimiento porcentual y evidencias.',
    description: 'Consola para presentar los reportes de avance técnico del proyecto, adjuntar medios de verificación y firmar la entrega para revisión.',
    steps: [
        {
            title: 'Historial de periodos reportados',
            description: 'Consulta el estado de cada informe semestral o mensual (Borrador, Enviado, Aprobado o Con Observaciones).',
            highlight: 'content-top'
        },
        {
            title: 'Carga de evidencias y firma electrónica',
            description: 'Adjunta respaldos verificables de cada actividad ejecutada y firma el informe antes de remitirlo.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Sustenta el monitoreo continuo y la verificación de cumplimiento exigida por el CACES.',
    tips: [
        'Adjunta documentos legibles en formato PDF como respaldo de cada hito reportado.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="blue" barWidth="w-16" />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="emerald" titleWidth="w-24" progress={100} actionTone="neutral" />
                <WfListRow dotTone="blue" titleWidth="w-20" progress={65} actionTone="blue" />
            </WfZone>
        </>
    )
};

export const REVISION_TECNICA_CONFIG: HelpConfig = {
    icon: <ClipboardCheck size={20} className="text-[#0070f3]" />,
    title: 'Revisión Técnica de Propuesta',
    summary: 'Verificación metodológica, normativa y de cumplimiento previa a la evaluación por pares.',
    description: 'Permite al comité o administrador revisar sección por sección una propuesta enviada, registrar observaciones puntuales y emitir el aval técnico.',
    steps: [
        {
            title: 'Inspección por secciones del protocolo',
            description: 'Recorre cada apartado de la propuesta y verifica la coherencia metodológica y presupuestaria.',
            highlight: 'content-top'
        },
        {
            title: 'Registro de observaciones y dictamen técnico',
            description: 'Emite comentarios específicos por sección o aprueba el paso a evaluación por pares.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Asegura el filtro de calidad metodológica previo al arbitraje externo.',
    tips: [
        'Usa las observaciones por sección para que el investigador identifique exactamente qué apartado ajustar.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="amber" barWidth="w-14" />
                <div className="flex items-center gap-1">
                    <WfButton tone="amber" widthClass="w-10" />
                    <WfButton tone="emerald" widthClass="w-10" />
                </div>
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfDocSheet stamped />
                <WfZone className={`w-[38%] justify-center ${highlightBottomClass}`}>
                    <WfStepperRail />
                </WfZone>
            </div>
        </>
    )
};

export const REVISION_INFORME_FINAL_CONFIG: HelpConfig = {
    icon: <ClipboardCheck size={20} className="text-[#0070f3]" />,
    title: 'Revisión de Informe Final',
    summary: 'Validación técnica de cierre, productos científicos comprometidos e impactos alcanzados.',
    description: 'Consola para verificar que el informe final incluye todas las evidencias comprometidas antes de emitir el cierre formal del proyecto.',
    steps: [
        {
            title: 'Verificación de entregables y productos',
            description: 'Contrasta los productos científicos alcanzados contra los compromisos registrados en el protocolo inicial.',
            highlight: 'content-top'
        },
        {
            title: 'Aprobación de cierre o solicitud de ajustes',
            description: 'Emite la conformidad final o devuelve con observaciones puntuales para completar evidencias.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Certifica la culminación formal de los proyectos de investigación ante el CACES.',
    tips: [
        'Comprueba que los enlaces o certificados de publicaciones e impactos estén vigentes.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="emerald" barWidth="w-16" />
                <WfButton tone="emerald" widthClass="w-14" />
            </WfZone>
            <WfZone className={`flex-1 divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                <WfListRow dotTone="emerald" titleWidth="w-24" metaWidth="w-14" actionTone="neutral" />
                <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                <WfListRow dotTone="blue" titleWidth="w-24" metaWidth="w-16" actionTone="blue" />
            </WfZone>
        </>
    )
};
