// ═══════════════════════════════════════════════════════════════════
// DIITRA — Document Template Registry (Esquemas de Datos)
//
// RESPONSABILIDAD ÚNICA: Definir la ESTRUCTURA de cada tipo de documento.
//   - Esquema inicial de campos (schema)
//   - Listas colaborativas (lists)
//   - Secciones con sus IDs y labels
//   - Configuración de campos para AgnosticSection (config.fields)
//
// ESTE ARCHIVO NO IMPORTA COMPONENTES REACT.
// Los componentes de React para cada sección están en:
//   → DocumentComponentRegistry.ts
//
// Esto permite que este archivo se use en:
//   - Tests unitarios sin necesidad de React/DOM
//   - Generadores de scripts del backend
//   - Validadores de esquemas
//   - Documentación generada automáticamente
// ═══════════════════════════════════════════════════════════════════

export interface FieldConfig {
    name: string;
    label: string;
    type: 'text' | 'textarea' | 'select' | 'checkbox' | 'number' | 'rich-text' | 'list';
    collaborative: boolean;
    placeholder?: string;
    min?: number;
    max?: number;
    options?: string[];
}

export interface SectionSchema {
    id: string;
    label: string;
    iconName?: string;         // Nombre del ícono de Lucide (ej: 'BookOpen')
    icon_name?: string;
    componentName?: string;
    component_name?: string;
    config?: {
        referenceTemplateCode?: string;
        fields?: FieldConfig[];
        technicalSections?: Array<Record<string, unknown>>;
    };
}

export interface DocumentSchema {
    title: string;
    subtitle: string;
    schema: Record<string, any>;
    lists: string[];
    sections: SectionSchema[];
}

export const DocumentTemplateRegistry: Record<string, DocumentSchema> = {
    PROTOCOLO_INVESTIGACION: {
        title: "Proyecto de Investigación",
        subtitle: "Formulación del Proyecto de Investigación - ISTPET",
        schema: {
            // Sección 1: Identificación
            Titulo: '',
            IdCarrera: 0,
            IdConvocatoria: 0,
            Periodo: '',
            TiempoEjecucion: '',
            Programa: '',
            GrupoInvestigacionTipo: 'NO',       // 'NO' | 'SI'
            GrupoInvestigacionNombre: '',
            Dominio: '',
            LineaInvestigacion: '',
            SublineaInvestigacion: '',
            TipoInvestigacion: 'APLICADA',       // 'BÁSICA PURA' | 'BÁSICA ORIENTADA' | 'APLICADA' | 'DESARROLLO EXPERIMENTAL'
            CampoAmplio: '',
            CampoEspecifico: '',
            CampoDetallado: '',
            VinculacionSociedad: '',
            VinculacionProyectos: [],
            DirectorProyecto: '',
            FechaPresentacion: '',
            FechaInicio: '',
            FechaFin: '',

            // Sección 2: Investigadores / Responsables y Participantes
            Investigadores: [],

            // Sección 3: Descripción / Especificación del Proyecto
            DescripcionProyecto: '',
            Problematica: '',
            Antecedentes: '',
            Justificacion: '',
            ObjetivoGeneral: '',
            ObjetivosEspecificos: '',
            ObjetivosDesarrolloSostenible: '',
            HipotesisSupuesto: '',
            Variables: '',
            MarcoTeorico: '',
            Metodologia: '',
            Evaluacion: '',
            ResultadosEsperados: '',

            // Sección 4: Recursos, Presupuesto y Financiamiento
            RecursosDisponibles: [],
            RecursosNecesarios: [],
            CostoTotal: 0,
            FinanciamientoIstpet: false,
            FinanciamientoOtrasFuentes: false,
            NombresOtrasFuentes: '',

            // Sección 5: Productos Esperados
            ProductosEsperados: [],

            // Sección 6: Alcance e Impacto
            AlcanceProyecto: '',
            Impacto: { social: '', cientifico: '', economico: '', politico: '', ambiental: '', otro: '' },

            // Sección 7: Cronograma
            Cronograma: [],

            // Sección 8: Bibliografía
            Bibliografia: '',

            // Sección 9: Firmas de Responsabilidad
            FirmasResponsabilidad: {
                DirectorNombre: '',
                DirectorCargo: 'Director del Proyecto',
                DirectorFecha: '',
                CoordinadorNombre: '',
                CoordinadorCargo: 'Coordinador de Carrera',
                RevisadoNombre: '',
                RevisadoCargo: 'Unidad de Investigación, Desarrollo e Innovación',
                RevisadoFecha: '',
                AprobadoNombre: '',
                AprobadoCargo: 'Vicerrectorado',
                AprobadoFecha: ''
            },

            // Sección 10: Anexos
            Anexos: ''
        },
        lists: ['Investigadores', 'VinculacionProyectos', 'RecursosDisponibles', 'RecursosNecesarios', 'Cronograma', 'ProductosEsperados'],
        sections: [
            { id: 'identificacion', label: 'Identificación', iconName: 'FileText', componentName: 'ProjectGeneralSection' },
            { id: 'especificacion', label: 'Descripción del Proyecto', iconName: 'Layers', componentName: 'ProjectTechnicalSection' },
            { id: 'investigadores', label: 'Responsables y Participantes', iconName: 'Users', componentName: 'ResearchersSection' },
            { id: 'recursos', label: 'Presupuesto y Financiamiento', iconName: 'DollarSign', componentName: 'ProjectBudgetSection' },
            { id: 'productos', label: 'Productos Esperados', iconName: 'Package', componentName: 'ExpectedProductsSection' },
            { id: 'impactos', label: 'Alcance e Impacto', iconName: 'TrendingUp', componentName: 'ImpactsSection' },
            { id: 'cronograma', label: 'Cronograma (Gantt)', iconName: 'Calendar', componentName: 'GanttSection' },
            { id: 'bibliografia', label: 'Bibliografía', iconName: 'BookOpen', componentName: 'AgnosticSection' },
            { id: 'firmas', label: 'Firmas de Responsabilidad', iconName: 'PenTool', componentName: 'SignaturesSection' },
            {
                id: 'anexos',
                label: 'Anexos',
                iconName: 'FileText',
                componentName: 'AgnosticSection',
                config: {
                    fields: [
                        {
                            name: 'Anexos',
                            label: 'Anexos (Proformas y respaldos)',
                            type: 'rich-text',
                            collaborative: true,
                            placeholder: '[Colocar las proformas]'
                        }
                    ]
                }
            }
        ]
    },

    PROTOCOLO_INNOVACION: {
        title: "Proyecto de Innovación",
        subtitle: "Formulación del Proyecto de Innovación y Transferencia - ISTPET",
        schema: {
            // Sección 1: Identificación
            Titulo: '',
            CodigoInstitucional: '',
            IdCarrera: 0,
            Carrera: '',
            IdConvocatoria: 0,
            PeriodoConvocatoria: '',
            TiempoEjecucion: '',
            Programa: '',
            GrupoInvestigacionTipo: 'NO',       // 'NO' | 'SI'
            GrupoInvestigacionNombre: '',
            TipoInnovacion: 'PRODUCTO',          // 'PRODUCTO' | 'PROCESO' | 'ORGANIZATIVA' | 'COMERCIAL'
            LineaInvestigacion: '',
            SublineaInvestigacion: '',
            CampoAmplio: '',
            CampoEspecifico: '',
            CampoDetallado: '',
            Alcance: 'INSTITUCIONAL',            // 'INSTITUCIONAL' | 'LOCAL' | 'COMUNITARIO' | 'REGIONAL'
            DirectorProyecto: '',
            FechaPresentacion: '',
            FechaInicioPrevista: '',
            FechaFinPrevista: '',

            // Sección 2: Investigadores
            Investigadores: [],

            // Sección 3: Descripción del Proyecto
            ResumenProyecto: '',
            ObjetivoGeneral: '',
            ObjetivosEspecificos: '',
            Antecedentes: '',
            JustificacionInnovacion: '',
            DescripcionInnovacion: '',
            VinculacionSociedad: '',
            ConvenioAsociado: '',
            EstadoArteConceptual: '',
            MetodologiaAplicacion: '',
            MetodologiaEvaluacion: '',
            Beneficiarios: '',
            ResultadosEsperados: [],
            ProductosEsperados: [],
            Viabilidad: '',
            TransferenciaConocimiento: '',

            // Sección 4: Recursos, Costo y Financiamiento
            RecursosDisponibles: [],
            RecursosNecesarios: [],
            CostoTotal: 0,
            FinanciamientoIstpet: false,
            FinanciamientoOtrasFuentes: false,
            NombresOtrasFuentes: '',

            // Sección 5: Impacto del Proyecto (6 impactos oficiales 2025)
            Impacto: { social: '', cientifico: '', economico: '', politico: '', ambiental: '', otro: '' },

            // Sección 6: Cronograma de Actividades (Horizontal / Gantt 12 meses)
            Cronograma: [],

            // Sección 7: Referencias Bibliográficas (mínimo 8, máximo 12)
            Bibliografia: '',

            // Sección 8: Firmas de Responsabilidad (Oficial 2025)
            FirmasResponsabilidad: {
                DirectorNombre: '',
                DirectorCargo: 'Director del Proyecto',
                CoordinadorNombre: '',
                CoordinadorCargo: 'Coordinador de Carrera'
            }
        },
        lists: ['Investigadores', 'RecursosDisponibles', 'RecursosNecesarios', 'ResultadosEsperados', 'ProductosEsperados', 'Cronograma'],
        sections: [
            { id: 'identificacion', label: '1. Identificación', iconName: 'FileText', componentName: 'GeneralSection' },
            { id: 'equipo', label: '2. Investigadores', iconName: 'Users', componentName: 'TeamSection' },
            {
                id: 'tecnico',
                label: '3. Descripción del Proyecto',
                iconName: 'Layers',
                componentName: 'TechnicalSection',
                config: {
                    technicalSections: [
                        { id: 'sec_resumen', fieldKey: 'ResumenProyecto', numberPrefix: '3.1', title: 'RESUMEN DEL PROYECTO', placeholder: 'Síntesis general del proyecto (problema, objetivo general, metodología y resultados esperados)...', requirementText: 'EXTENSIÓN SUGERIDA: 150–200 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_banner_objetivos', fieldKey: 'BannerObjetivos', numberPrefix: '3.2', title: 'OBJETIVOS', placeholder: '', requirementText: '', enabled: true, hasContent: false, isGroupHeader: true },
                        { id: 'sec_objetivo_general', fieldKey: 'ObjetivoGeneral', numberPrefix: '', title: 'GENERAL', placeholder: 'Propósito principal del proyecto...', requirementText: 'EXTENSIÓN SUGERIDA: 20–30 PALABRAS', enabled: true, hasContent: true, parentId: 'sec_banner_objetivos' },
                        { id: 'sec_objetivos_especificos', fieldKey: 'ObjetivosEspecificos', numberPrefix: '', title: 'ESPECÍFICOS', placeholder: 'De 3 a 5 objetivos específicos, claros y medibles...', requirementText: '3 A 5 OBJETIVOS, 15–25 PALABRAS C/U', enabled: true, hasContent: true, parentId: 'sec_banner_objetivos' },
                        { id: 'sec_antecedentes', fieldKey: 'Antecedentes', numberPrefix: '3.3', title: 'ANTECEDENTES', placeholder: 'Contexto previo del problema, estudios y experiencias institucionales...', requirementText: 'EXTENSIÓN SUGERIDA: 200–300 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_justificacion', fieldKey: 'JustificacionInnovacion', numberPrefix: '3.4', title: 'JUSTIFICACIÓN DE LA INNOVACIÓN', placeholder: 'Por qué es necesario desarrollarlo, qué aporta de nuevo y a quién beneficia...', requirementText: 'EXTENSIÓN SUGERIDA: 200–300 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_descripcion_innovacion', fieldKey: 'DescripcionInnovacion', numberPrefix: '3.5', title: 'DESCRIPCIÓN DE LA INNOVACIÓN', placeholder: 'Qué se va a mejorar o transformar (antes vs. después), tipo de innovación e implementación...', requirementText: 'EXTENSIÓN SUGERIDA: 200–300 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_vinculacion', fieldKey: 'VinculacionSociedad', numberPrefix: '3.6', title: 'VINCULACIÓN CON LA SOCIEDAD', placeholder: 'Cómo el proyecto aporta a la sociedad o a un sector específico...', requirementText: 'EXTENSIÓN SUGERIDA: 150–250 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_convenio', fieldKey: 'ConvenioAsociado', numberPrefix: '3.7', title: 'CONVENIO ASOCIADO', placeholder: 'Nombre del convenio o entidad externa asociada (o No aplica)...', requirementText: 'CONVENIO O ENTIDAD ASOCIADA', enabled: true, hasContent: true },
                        { id: 'sec_estado_arte', fieldKey: 'EstadoArteConceptual', numberPrefix: '3.8', title: 'ESTADO DEL ARTE Y/O CONCEPTUAL', placeholder: 'Marco teórico, conceptos clave y antecedentes investigativos...', requirementText: 'EXTENSIÓN SUGERIDA: 3 PÁGINAS', enabled: true, hasContent: true },
                        { id: 'sec_metodologia_aplicacion', fieldKey: 'MetodologiaAplicacion', numberPrefix: '3.9', title: 'METODOLOGÍA DE APLICACIÓN', placeholder: 'Fases, actividades, responsables, técnicas e instrumentos...', requirementText: 'EXTENSIÓN SUGERIDA: 200–300 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_metodologia_evaluacion', fieldKey: 'MetodologiaEvaluacion', numberPrefix: '3.10', title: 'METODOLOGÍA DE EVALUACIÓN DE RESULTADOS', placeholder: 'Criterios de evaluación, indicadores, instrumentos y momentos...', requirementText: 'EXTENSIÓN SUGERIDA: 150–250 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_beneficiarios', fieldKey: 'Beneficiarios', numberPrefix: '3.11', title: 'BENEFICIARIOS', placeholder: 'Beneficiarios directos e indirectos (área/carrera/rol y estimación)...', requirementText: 'DIRECTOS E INDIRECTOS', enabled: true, hasContent: true },
                        { id: 'sec_viabilidad', fieldKey: 'Viabilidad', numberPrefix: '3.12', title: 'VIABILIDAD (TÉCNICA, OPERATIVA, ECONÓMICA, LEGAL/ÉTICA)', placeholder: 'Factibilidad técnica, operativa, económica, humana, legal y temporal...', requirementText: 'EXTENSIÓN SUGERIDA: 150–200 PALABRAS', enabled: true, hasContent: true },
                        { id: 'sec_transferencia', fieldKey: 'TransferenciaConocimiento', numberPrefix: '3.13', title: 'TRANSFERENCIA DE CONOCIMIENTO', placeholder: 'Capacitaciones, talleres, publicaciones o socialización de resultados...', requirementText: 'EXTENSIÓN SUGERIDA: 150–200 PALABRAS', enabled: true, hasContent: true }
                    ]
                }
            },
            { id: 'productos_esperados', label: 'Resultados Esperados', iconName: 'Package', componentName: 'ExpectedProductsSection' },
            { id: 'recursos', label: '4. Recursos y Financiamiento', iconName: 'DollarSign', componentName: 'BudgetSection' },
            { id: 'impactos', label: '5. Impacto del Proyecto', iconName: 'TrendingUp', componentName: 'ImpactSection' },
            { id: 'cronograma', label: '6. Cronograma (Gantt)', iconName: 'Calendar', componentName: 'TimelineSection' },
            { id: 'bibliografia', label: '7. Referencias Bibliográficas', iconName: 'BookOpen', componentName: 'BibliographySection' }
        ]
    },

    RUBRICA_EVALUACION: {
        title: "Rúbrica de Evaluación por Pares",
        subtitle: "Evaluación anónima (Fase 2) — Normativa CACES",
        schema: {
            criterios_evaluados: [],
            ComentariosGenerales: '',
            RecomendacionFinal: ''
        },
        lists: ['criterios_evaluados'],
        sections: []
    },

    INFORME_AVANCE: {
        title: "Informe de Avance de Proyecto",
        subtitle: "Ejecución y Monitoreo (Fase 3)",
        schema: {
            // Sección 1: Bitácora Científica & Actividades Ejecutadas
            ConclusionesParciales: '',
            ActividadesEjecutadas: [],
            ActividadesNoPrevistas: [],
            Obstaculos: [],
            
            // Sección 2: Estado de Ejecución
            EstadoEjecucion: 'EN AVANCE',
            DescripcionFaseActual: '',
            
            // Sección 3: Observaciones y Roles
            ObservacionesDirector: '',
            ObservacionesCoordinador: '',
            
            // Legacy / Compatibilidad
            HitosCompletados: [],
            Evidencias: [],
            PresupuestoEjecutado: [],
        },
        lists: ['ActividadesEjecutadas', 'ActividadesNoPrevistas', 'Obstaculos', 'HitosCompletados', 'Evidencias', 'PresupuestoEjecutado'],
        sections: [
            { id: 'avance_bitacora', label: 'Bitácora Científica', iconName: 'FileText', componentName: 'ProgressLogSection' },
            { id: 'avance_estado', label: 'Estado de Ejecución', iconName: 'CheckCircle', componentName: 'ProgressStateSection' },
            { id: 'avance_observaciones', label: 'Observaciones y Firmas', iconName: 'PenTool', componentName: 'ProgressObservationsSection' }
        ]
    },

    INFORME_FINAL_INVESTIGACION: {
        title: "Informe Final de Investigación",
        subtitle: "Cierre y entrega de resultados - ISTPET",
        schema: {
            Indice: '',
            Resumen: '',
            Introduccion: '',
            Objetivos: '',
            Fundamentos: '',
            Metodos: '',
            Resultados: '',
            Productos: '',
            Impactos: '',
            Transferencia: '',
            InformeFinanciero: '',
            Conclusiones: '',
            Recomendaciones: '',
            Bibliografia: '',
            Anexos: ''
        },
        lists: [],
        sections: [
            { id: 'sec_indice', label: 'Índice y Estructura', iconName: 'List', componentName: 'AgnosticSection' },
            { id: 'sec_resumen', label: 'Resumen Ejecutivo', iconName: 'FileText', componentName: 'AgnosticSection' },
            { id: 'sec_introduccion', label: 'Introducción', iconName: 'BookOpen', componentName: 'AgnosticSection' },
            { id: 'sec_objetivos', label: 'Objetivos y Cumplimiento', iconName: 'Target', componentName: 'AgnosticSection' },
            { id: 'sec_fundamentos', label: 'Fundamentos Teóricos', iconName: 'Layers', componentName: 'AgnosticSection' },
            { id: 'sec_metodos', label: 'Métodos Aplicados', iconName: 'Sliders', componentName: 'AgnosticSection' },
            { id: 'sec_resultados', label: 'Resultados Obtenidos', iconName: 'Activity', componentName: 'AgnosticSection' },
            { id: 'sec_productos', label: 'Productos Alcanzados', iconName: 'Package', componentName: 'AgnosticSection' },
            { id: 'sec_impactos', label: 'Impactos Finales', iconName: 'TrendingUp', componentName: 'AgnosticSection' },
            { id: 'sec_transferencia', label: 'Transferencia', iconName: 'Share2', componentName: 'AgnosticSection' },
            { id: 'sec_informe_financiero', label: 'Informe Financiero', iconName: 'DollarSign', componentName: 'AgnosticSection' },
            { id: 'sec_conclusiones', label: 'Conclusiones', iconName: 'CheckSquare', componentName: 'AgnosticSection' },
            { id: 'sec_recomendaciones', label: 'Recomendaciones', iconName: 'Award', componentName: 'AgnosticSection' },
            { id: 'sec_bibliografia', label: 'Bibliografía Final', iconName: 'Book', componentName: 'AgnosticSection' },
            { id: 'sec_anexos', label: 'Anexos', iconName: 'Paperclip', componentName: 'AgnosticSection' }
        ]
    },

    OFICIO_APROBACION: {
        title: "Formato Oficio de Aprobación de Proyecto",
        subtitle: "Oficio formal emitido por la Coordinación de Investigación para aprobación legal previa a ejecución",
        schema: {
            oficio_numero: "",
            oficio_fecha: "",
            director_titulo: "Tecnólogo/a",
            director_nombre: "",
            director_carrera: "",
            coordinador_nombre: "Ing. Estefani Sánchez Mgtr."
        },
        lists: [],
        sections: [
            {
                id: 'oficio_aprobacion',
                label: 'Oficio de Aprobación',
                iconName: 'FileText',
                config: {
                    fields: [
                        { name: 'oficio_numero', label: 'Número de Oficio', type: 'text', collaborative: false, placeholder: '01-ISTPET-INV-2026' },
                        { name: 'oficio_fecha', label: 'Fecha de Emisión', type: 'text', collaborative: false, placeholder: 'Ej: 27 de marzo de 2026' },
                        { name: 'director_nombre', label: 'Director del Proyecto (Destinatario)', type: 'text', collaborative: false, placeholder: 'Nombre del docente director' },
                        { name: 'director_carrera', label: 'Carrera del Director', type: 'text', collaborative: false, placeholder: 'Tecnología Superior en...' },
                        { name: 'coordinador_nombre', label: 'Coordinador/a de Investigación (Firmante)', type: 'text', collaborative: false, placeholder: 'Ing. Estefani Sánchez Mgtr.' }
                    ]
                }
            }
        ]
    },

    PLAN_APRENDIZAJE: {
        title: "Plan de Aprendizaje del Estudiante",
        subtitle: "Articulación de la Investigación con la Docencia y Prácticas Formativas (APE) — ISTPET",
        schema: {
            // 1. Identificación del Proyecto
            NombreProyecto: '',
            CodigoProyecto: '',
            PeriodoAcademico: '',
            LineaInvestigacion: '',
            SublineaInvestigacion: '',
            TipoInvestigacion: '',
            FechaAprobacion: '',
            FechaTerminacion: '',
            DirectorProyecto: '',
            ParticipantesProyecto: '',
            NumeroEstudiantes: 1,

            // 2. Datos del Estudiante Participante
            EstudianteActivoId: '',
            NombreEstudiante: '',
            Carrera: '',
            NivelSemestre: '',
            Paralelo: '',
            CorreoInstitucional: '',
            RolEstudiante: 'Estudiante participante',
            FechaIncorporacion: '',
            ResponsableAcompanamiento: '',
            ModalidadParticipacion: 'Presencial',

            // 3. Prerrequisitos y Actividades por Estudiante
            EstudiantesEvaluaciones: [],

            // 4. Resultados de Aprendizaje a Lograr
            ResultadoProcedimental: '',
            ResultadoCognitivo: '',

            // 5. Relación con el Perfil de Egreso
            PerfilCompetencias: '',
            PerfilConocimientos: '',
            PerfilHabilidades: '',
            PerfilAporteFormativo: '',

            // 6. Firmas de Responsabilidad (Aceptación + Elaborado + Revisado + Aprobado)
            FirmasResponsabilidad: {
                EstudianteNombre: '',
                EstudianteCargo: 'Estudiante',
                EstudianteFecha: '',
                DirectorNombre: '',
                DirectorCargo: 'Director del Proyecto',
                DirectorFecha: '',
                RevisadoNombre: '',
                RevisadoCargo: 'Unidad de Investigación, Desarrollo e Innovación',
                RevisadoFecha: '',
                AprobadoNombre: '',
                AprobadoCargo: 'Vicerrectorado',
                AprobadoFecha: ''
            }
        },
        lists: ['EstudiantesEvaluaciones'],
        sections: [
            { id: 'learning_plan_header_section', label: '1. Identificación y Estudiante', iconName: 'BookOpen', componentName: 'LearningPlanSection' },
            { id: 'learning_plan_prerequisites_section', label: '2. Prerrequisitos, Resultados y Perfil', iconName: 'CheckSquare', componentName: 'LearningPlanSection' },
            { id: 'learning_plan_activities_section', label: '3. Plan de Aprendizaje (APE)', iconName: 'Calendar', componentName: 'LearningPlanSection' }
        ]
    },

    EVALUACION_PLAN_APRENDIZAJE: {
        title: "Instrumento de Evaluación del Plan de Aprendizaje",
        subtitle: "Evaluación Cualitativa de Articulación con la Docencia (APE) — Coordinación de Investigación ISTPET",
        schema: {
            // 1. Identificación del Proyecto
            NombreProyecto: '',
            LineaInvestigacion: '',
            SublineaInvestigacion: '',
            Carrera: '',
            DirectorProyecto: '',
            NumeroEstudiantes: 1,
            FechaAprobacion: '',
            FechaTerminacion: '',
            PeriodoAcademico: '',

            // Estudiante activo seleccionado
            EstudianteActivoId: '',

            // 2. Fichas de Evaluación por Estudiante
            EstudiantesEvaluaciones: [],

            // 6. Firmas de Responsabilidad
            FirmasResponsabilidad: {
                DirectorNombre: '',
                DirectorCargo: 'Director del Proyecto',
                CoordinadorNombre: 'MSc. Christian Castro',
                CoordinadorCargo: 'Coordinador de la Unidad de Investigación'
            }
        },
        lists: ['EstudiantesEvaluaciones'],
        sections: [
            { id: 'learning_plan_header_section', label: '1. Identificación del Proyecto & Estudiante', iconName: 'BookOpen', componentName: 'LearningPlanSection' },
            { id: 'learning_plan_eval_parameters_section', label: '2. Parámetros de Evaluación', iconName: 'BarChart', componentName: 'LearningPlanSection' },
            { id: 'learning_plan_prerequisites_section', label: '3. Evaluación de Prerrequisitos', iconName: 'CheckSquare', componentName: 'LearningPlanSection' },
            { id: 'learning_plan_activities_section', label: '4. Evaluación del Plan de Aprendizaje', iconName: 'Target', componentName: 'LearningPlanSection' },
            { id: 'learning_plan_evaluation_table', label: '5. Dictamen y Resultados', iconName: 'Award', componentName: 'LearningPlanSection' }
        ]
    }
};
