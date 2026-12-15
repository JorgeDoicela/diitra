import { Scale } from 'lucide-react';
import type { HelpConfig, MockupProps } from '../types';
import {
    WfZone,
    WfButton,
    WfStatusBadge,
    WfListRow,
    WfDocSheet,
    WfStepperRail,
    WfBarChart
} from '../WireframePrimitives';

export const REVISIONES_CONFIG: HelpConfig = {
    icon: <Scale size={20} className="text-[#0070f3]" />,
    title: 'Consola de Revisores Pares',
    summary: 'Entorno de evaluación ciega para revisores pares internos y externos de propuestas científicas.',
    description: 'Plataforma para revisores pares académicos. Permite evaluar propuestas de investigación sin conocer la identidad de los autores, con rúbrica estructurada y herramientas para registrar retroalimentación.',
    steps: [
        {
            title: 'Proyectos asignados para evaluación anónima',
            description: 'Revisa la lista de propuestas asignadas a tu perfil de revisor. Al abrir cualquier propuesta accederás a la documentación anonimizada (resumen, metodología y presupuesto).',
            highlight: 'content-bottom'
        },
        {
            title: 'Evaluación paramétrica por rúbrica CACES',
            description: 'Califica de manera individual cada criterio obligatorio de la rúbrica oficial (relevancia científica, coherencia metodológica, viabilidad presupuestaria y pertinencia social).',
            highlight: 'content-bottom'
        },
        {
            title: 'Dictamen final y retroalimentación en audio',
            description: 'Establece tu dictamen final (Aprobado, Devuelto con Observaciones o Rechazado) y opcionalmente adjunta comentarios de voz para el investigador.',
            highlight: 'content-top'
        }
    ],
    compliance: 'Garantiza la aplicación del estándar CACES sobre evaluación anónima por pares externos, documentando la idoneidad del tribunal evaluador.',
    tips: [
        'El sistema guarda borradores parciales de tu evaluación para que puedas retomarla en cualquier momento.',
        'Tus audios de retroalimentación protegen tu identidad para mantener el arbitraje doble ciego.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="amber" barWidth="w-16" />
                <div className="flex items-center gap-1">
                    <WfButton tone="neutral" widthClass="w-10" />
                    <WfButton tone="emerald" widthClass="w-12" />
                </div>
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfZone className={`flex-[1.6] divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                    <WfListRow dotTone="amber" titleWidth="w-24" metaWidth="w-14" actionTone="blue" />
                    <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                </WfZone>
                <WfZone className={`flex-1 justify-between ${highlightBottomClass}`}>
                    <WfStatusBadge tone="blue" barWidth="w-10" />
                    <WfBarChart />
                </WfZone>
            </div>
        </>
    )
};

export const EVALUACION_CONFIG: HelpConfig = {
    ...REVISIONES_CONFIG,
    title: 'Rúbrica de Evaluación',
    summary: 'Interfaz estructurada para calificación paramétrica, justificación de puntajes y dictamen.',
    description: 'Formulario de evaluación anónima donde el revisor califica cada criterio de la propuesta, registra observaciones y emite un veredicto formal.',
    steps: [
        {
            title: 'Calificación de criterios y ponderaciones',
            description: 'Evalúa la pertinencia, justificación, metodología y presupuesto de la propuesta seleccionando los puntajes de las escalas descriptivas.',
            highlight: 'content-bottom'
        },
        {
            title: 'Justificaciones cualitativas por criterio',
            description: 'Registra una justificación analítica para cada puntuación asignada, brindando sustento técnico al proponente.',
            highlight: 'content-bottom'
        },
        {
            title: 'Dictamen final y firma electrónica',
            description: 'Selecciona el veredicto definitivo y firma el reporte digitalmente para integrarlo al expediente del proyecto.',
            highlight: 'content-top'
        }
    ],
    compliance: 'Cumple con los estándares internacionales de arbitraje científico y las exigencias de transparencia metodológica del CACES.',
    tips: [
        'Mantén valoraciones objetivas y constructivas; el autor recibirá tus comentarios de forma anónima.',
        'Tus avances se guardan automáticamente mientras evalúas.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="emerald" barWidth="w-16" />
                <WfButton tone="blue" widthClass="w-12" />
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfDocSheet />
                <WfZone className={`flex-1 justify-between ${highlightBottomClass}`}>
                    <div className="space-y-1.5">
                        <WfListRow dotTone="blue" titleWidth="w-16" progress={88} />
                        <WfListRow dotTone="blue" titleWidth="w-14" progress={80} />
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 dark:border-zinc-800 pt-1">
                        <WfStatusBadge tone="emerald" barWidth="w-10" />
                        <WfButton tone="blue" widthClass="w-10" />
                    </div>
                </WfZone>
            </div>
        </>
    )
};

export const ARBITRAJE_CONFIG: HelpConfig = {
    icon: <Scale size={20} className="text-[#0070f3]" />,
    title: 'Módulo de Evaluación por Pares',
    summary: 'Consola de asignación de evaluadores pares y resolución de dictámenes discordantes.',
    description: 'Permite al comité o administrador asignar revisores internos y externos a las propuestas, monitorear el avance de evaluación y dirimir resultados divergentes.',
    steps: [
        {
            title: 'Asignación de pares internos y externos',
            description: 'Designa evaluadores especialistas según el área del conocimiento y controla los plazos de entrega de dictámenes.',
            highlight: 'content-top'
        },
        {
            title: 'Comparación de dictámenes discrepantes',
            description: 'Examina en paralelo las calificaciones, observaciones y audios de los revisores para emitir una resolución definitiva.',
            highlight: 'content-bottom'
        },
        {
            title: 'Resolución del comité y notificación',
            description: 'Registra el acta de resolución y firma el dictamen para actualizar el expediente del proyecto en tiempo real.',
            highlight: 'content-bottom'
        }
    ],
    compliance: 'Asegura el debido proceso y la transparencia institucional en la dictaminación científica y asignación de recursos.',
    tips: [
        'Puedes designar un tercer revisor para desempatar cuando existan dictámenes contrapuestos.',
        'Todas las resoluciones quedan registradas con fecha y hora en auditoría.'
    ],
    videos: [],
    Mockup: ({ highlightTopClass, highlightBottomClass }: MockupProps) => (
        <>
            <WfZone layout="row" className={`shrink-0 ${highlightTopClass}`}>
                <WfStatusBadge tone="blue" barWidth="w-16" />
                <WfButton tone="blue" widthClass="w-14" />
            </WfZone>
            <div className="flex-1 flex gap-1.5 min-h-0">
                <WfZone className={`flex-[1.5] divide-y divide-slate-100 dark:divide-zinc-800 justify-center ${highlightBottomClass}`}>
                    <WfListRow dotTone="amber" titleWidth="w-24" metaWidth="w-14" actionTone="blue" />
                    <WfListRow dotTone="emerald" titleWidth="w-20" metaWidth="w-12" actionTone="neutral" />
                </WfZone>
                <WfZone className={`flex-1 justify-center ${highlightBottomClass}`}>
                    <WfStepperRail />
                </WfZone>
            </div>
        </>
    )
};

export const ARBITRAJE_PROYECTO_CONFIG: HelpConfig = {
    ...ARBITRAJE_CONFIG,
    title: 'Resolución de Evaluación del Proyecto',
    summary: 'Comparativa detallada de dictámenes por criterio y emisión de veredicto definitivo.',
    description: 'Vista de detalle por proyecto para contrastar las evaluaciones recibidas, asignar nuevos revisores o consolidar el dictamen institucional.',
    steps: [
        {
            title: 'Contraste de puntajes y observaciones',
            description: 'Revisa las calificaciones de cada par evaluador junto con sus comentarios escritos y de audio.',
            highlight: 'content-bottom'
        },
        {
            title: 'Emisión de dictamen consolidado',
            description: 'Registra la decisión final del comité científico y adjunta el acta de respaldo.',
            highlight: 'content-top'
        }
    ],
    videos: []
};
