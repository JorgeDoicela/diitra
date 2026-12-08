export type ToolbarMode = 'none' | 'apa_full' | 'standard' | 'compact';
export type SignaturesMode = 'team_dynamic' | 'institutional_chain' | 'custom_manual';

export interface DocumentTemplateDto {
    id: number;
    code: string;
    regulatoryCode?: string | null;
    regulatory_code?: string | null;
    name: string;
    description: string | null;
    category: number;
    version: number;
    isActive: boolean;
    requiresLopdpClause: boolean;
    supportsBlindMode: boolean;
    requiresElectronicSignature: boolean;
    signatureType: string;
    collaborativeFieldsJson: string | null;
    updatedAt: string;
    updatedBy: string | null;
    htmlContent?: string;
    customCss?: string | null;
    themeConfigJson?: string | null;
}

export interface TableRow {
    cells: string[];
}

export interface BentoGridItem {
    id: string;
    key: string;
    label: string;
    type: 'core' | 'custom';
    colSpan: 1 | 2 | 3;
    enabled: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tipos de bloque soportados por el constructor visual
// ─────────────────────────────────────────────────────────────────────────────
export type BlockType =
    | 'cover'
    | 'title'
    | 'rich_text'
    | 'advanced_table'
    | 'multi_section_table'
    | 'two_column'
    | 'page_break'
    | 'gantt'
    | 'researchers_table'
    | 'rubric_table'
    | 'signatures'
    | 'project_general_section'
    | 'project_technical_section'
    | 'project_progress_report'
    | 'resources'
    | 'expected_products'
    | 'impacts'
    | 'project_approval_notice'
    | 'progress_header_section'
    | 'progress_activity_section'
    | 'progress_status_section'
    | 'final_report_header_section'
    | 'final_report_writing_section'
    | 'arbitration_dictamen_section'
    | 'certificate_header'
    | 'certificate_recipient_badge'
    | 'certificate_body'
    | 'learning_plan_header_section'
    | 'learning_plan_eval_parameters_section'
    | 'learning_plan_prerequisites_section'
    | 'learning_plan_activities_section'
    | 'learning_plan_evaluation_table'
    | 'regulatory_code'
    | 'project_budget_section';

export interface BlockMetaInfo {
    label: string;
    defaultTitle: string;
    category: string;
}

export const BLOCK_METADATA: Record<BlockType, BlockMetaInfo> = {
    cover: { label: 'Portada Institucional', defaultTitle: 'Portada Institucional', category: 'Estructural' },
    title: { label: 'Título de Sección', defaultTitle: 'Título de Sección', category: 'Estructural' },
    rich_text: { label: 'Párrafo Enriquecido', defaultTitle: 'Párrafo Enriquecido', category: 'Contenido' },
    advanced_table: { label: 'Tabla Avanzada', defaultTitle: 'Tabla de Datos', category: 'Tablas' },
    multi_section_table: { label: 'Tabla Multi-Sección', defaultTitle: 'Tabla Multi-Sección', category: 'Tablas' },
    two_column: { label: 'Dos Columnas', defaultTitle: 'Dos Columnas', category: 'Estructural' },
    regulatory_code: { label: 'Código Normativo Oficial', defaultTitle: 'Código Normativo', category: 'Estructural' },
    page_break: { label: 'Salto de Página', defaultTitle: 'Salto de Página', category: 'Estructural' },
    gantt: { label: 'Cronograma de Actividades (Gantt)', defaultTitle: 'Cronograma de Actividades (Gantt)', category: 'Planificación' },
    project_general_section: { label: 'Identificación del Proyecto', defaultTitle: '1. IDENTIFICACIÓN DEL PROYECTO', category: 'Base de Datos' },
    researchers_table: { label: 'Investigadores', defaultTitle: '2. INVESTIGADORES', category: 'Base de Datos' },
    project_technical_section: { label: 'Especificación del Proyecto', defaultTitle: '3. ESPECIFICACIÓN DEL PROYECTO', category: 'Base de Datos' },
    project_budget_section: { label: 'Recursos, Costo y Financiamiento', defaultTitle: '4. RECURSOS, COSTO Y FINANCIAMIENTO', category: 'Base de Datos' },
    resources: { label: 'Recursos, Costo y Financiamiento', defaultTitle: '4. RECURSOS, COSTO Y FINANCIAMIENTO', category: 'Base de Datos' },
    expected_products: { label: 'Productos Esperados', defaultTitle: '5. PRODUCTOS ESPERADOS', category: 'Base de Datos' },
    impacts: { label: 'Matriz de Impactos', defaultTitle: '6. MATRIZ DE IMPACTOS', category: 'Base de Datos' },
    project_progress_report: { label: 'Avance de Ejecución', defaultTitle: '7. AVANCE DE EJECUCIÓN', category: 'Base de Datos' },
    signatures: { label: 'Firmas de Responsabilidad', defaultTitle: 'FIRMAS DE RESPONSABILIDAD', category: 'Base de Datos' },
    rubric_table: { label: 'Rúbrica de Calificación', defaultTitle: 'RÚBRICA DE CALIFICACIÓN', category: 'Base de Datos' },
    project_approval_notice: { label: 'Oficio de Aprobación', defaultTitle: 'OFICIO DE APROBACIÓN INSTITUCIONAL', category: 'Base de Datos' },
    arbitration_dictamen_section: { label: 'Dictamen de Arbitraje', defaultTitle: 'DICTAMEN DE ARBITRAJE CIENTÍFICO', category: 'Base de Datos' },
    learning_plan_header_section: { label: 'Ficha Plan y Estudiante', defaultTitle: '1. FICHA DEL PLAN Y ESTUDIANTE', category: 'Plan de Aprendizaje' },
    learning_plan_eval_parameters_section: { label: 'Parámetros de Evaluación', defaultTitle: '2. PARÁMETROS DE EVALUACIÓN', category: 'Plan de Aprendizaje' },
    learning_plan_prerequisites_section: { label: 'Prerrequisitos de la Actividad', defaultTitle: '3. PRERREQUISITOS DE LA ACTIVIDAD', category: 'Plan de Aprendizaje' },
    learning_plan_activities_section: { label: 'Planificación de Actividades (APE)', defaultTitle: '4. PLANIFICACIÓN DE ACTIVIDADES (APE)', category: 'Plan de Aprendizaje' },
    learning_plan_evaluation_table: { label: 'Resultados de Evaluación', defaultTitle: '5. RESULTADOS DE EVALUACIÓN', category: 'Plan de Aprendizaje' },
    progress_header_section: { label: 'Datos Generales del Proyecto', defaultTitle: '1. DATOS GENERALES DEL PROYECTO', category: 'Informe de Avance' },
    progress_activity_section: { label: 'Matriz de Actividades y Avance', defaultTitle: '2. MATRIZ DE ACTIVIDADES Y AVANCE', category: 'Informe de Avance' },
    progress_status_section: { label: 'Estado y Observaciones', defaultTitle: '3. ESTADO Y OBSERVACIONES GENERALES', category: 'Informe de Avance' },
    final_report_header_section: { label: 'Información General del Proyecto', defaultTitle: '1. INFORMACIÓN GENERAL DEL PROYECTO', category: 'Informe Final' },
    final_report_writing_section: { label: 'Plan de Redacción Científica', defaultTitle: '2. PLAN DE REDACCIÓN CIENTÍFICA', category: 'Informe Final' },
    certificate_header: { label: 'Encabezado de Certificado', defaultTitle: 'CERTIFICADO INSTITUCIONAL', category: 'Certificado' },
    certificate_recipient_badge: { label: 'Destinatario y Rol', defaultTitle: 'DESTINATARIO', category: 'Certificado' },
    certificate_body: { label: 'Cuerpo del Certificado', defaultTitle: 'TEXTO DEL CERTIFICADO', category: 'Certificado' }
};

// ─────────────────────────────────────────────────────────────────────────────
// Configuraciones de bloques específicos
// ─────────────────────────────────────────────────────────────────────────────

export interface TableSection {
    title: string;
    headerStyle: 'blue' | 'gold' | 'gray' | 'none';
    headers: string[];
    colWidths: string[];
    rows: TableRow[];
}

export type ColumnCount = 2 | 3 | 4 | 5 | 6;

export interface Signatory {
    label: string;
    name: string;
    role: string;
}

export interface TechnicalSubsection {
    id: string;
    fieldKey: string;           // p. ej. 'Antecedentes', 'MarcoTeorico', 'custom_1'
    numberPrefix?: string;       // p. ej. '3.1', '1.1'
    title: string;              // p. ej. 'Antecedentes de la Problemática'
    placeholder?: string;        // Guía/Instrucción de redacción
    requirementText?: string;    // Requisito institucional visible en formato tabla/PDF (ej: DETALLAR EN DOS PÁRRAFOS...)
    enabled: boolean;
    scribanVariable?: string;   // Variable Scriban Handlebars en PDF
    legacyKey?: string;         // Referencia booleana retrocompatible (p. ej. 'showAntecedentes')
    colSpan?: 1 | 2;            // 1 = 50% (media fila), 2 = 100% (fila completa)
    variant?: 'standard' | 'banner_gold' | 'banner_navy' | 'header_only';
    hasContent?: boolean;       // true = posee campo redactable (CoWork); false = separador / encabezado puro
    headerColor?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
    isGroupHeader?: boolean;    // true = actúa como categoría/grupo de subsecciones
    parentId?: string;          // ID o fieldKey de la subsección padre
    toolbarMode?: ToolbarMode;  // 'apa_full' | 'standard' | 'compact'
    pageBreakBefore?: boolean;  // Forzar salto de página antes de esta subsección en PDF
    avoidBreakInside?: boolean; // Evitar que la subsección se divida entre páginas en PDF
    borderStyle?: 'solid' | 'accent_left' | 'none' | string;
}

export const DEFAULT_TECHNICAL_SUBSECTIONS: TechnicalSubsection[] = [
    {
        id: 'sec_descripcion',
        fieldKey: 'DescripcionProyecto',
        numberPrefix: '',
        title: 'DESCRIPCIÓN DE LA PROPUESTA',
        placeholder: '[Definir el propósito del proyecto, detallando qué se pretende lograr y cuál es su impacto esperado. Además, delimitar el alcance, especificando los límites, las áreas involucradas y los aspectos que serán abordados dentro de la ejecución del proyecto. DETALLAR EN UN PÁRRAFO DE 8 A 12 LÍNEAS MÍNIMO]',
        requirementText: 'DETALLAR EN UN PÁRRAFO DE 8 A 12 LÍNEAS MÍNIMO',
        enabled: true,
        scribanVariable: 'descripcion_proyecto',
        legacyKey: 'showDescripcionProyecto',
        colSpan: 2,
        variant: 'banner_navy',
        hasContent: true
    },
    {
        id: 'sec_problematica',
        fieldKey: 'Problematica',
        numberPrefix: '',
        title: 'PROBLEMÁTICA',
        placeholder: '[Identificar y analizar estudios previos, datos relevantes y casos similares que evidencien la existencia y magnitud del problema abordado en el proyecto. Se debe incluir información contextual que respalde la necesidad de la propuesta, citando fuentes en formato APA 7ª edición. DETALLAR EN DOS PÁRRAFO DE 8 A 12 LÍNEAS MÍNIMO, CITAR USANDO NORMAS APA 7MA EDICIÓN]',
        requirementText: 'DETALLAR EN DOS PÁRRAFO DE 8 A 12 LÍNEAS MÍNIMO, CITAR USANDO NORMAS APA 7MA EDICIÓN',
        enabled: true,
        scribanVariable: 'problematica',
        legacyKey: 'showProblematica',
        colSpan: 2,
        variant: 'banner_navy',
        hasContent: true
    },
    {
        id: 'sec_antecedentes',
        fieldKey: 'Antecedentes',
        numberPrefix: '',
        title: 'ANTECEDENTES',
        placeholder: '[Identificar y analizar estudios previos, datos relevantes y casos similares que evidencien la existencia y magnitud del problema abordado en el proyecto. Se debe incluir información contextual que respalde la necesidad de la propuesta, citando fuentes en formato APA 7ª edición. DETALLAR EN DOS PÁRRAFO DE 8 A 12 LÍNEAS MÍNIMO, CITAR USANDO NORMAS APA 7MA EDICIÓN]',
        requirementText: 'DETALLAR EN DOS PÁRRAFO DE 8 A 12 LÍNEAS MÍNIMO, CITAR USANDO NORMAS APA 7MA EDICIÓN',
        enabled: true,
        scribanVariable: 'antecedentes',
        legacyKey: 'showAntecedentes',
        colSpan: 2,
        variant: 'banner_navy',
        hasContent: true
    },
    {
        id: 'sec_justificacion',
        fieldKey: 'Justificacion',
        numberPrefix: '',
        title: 'JUSTIFICACIÓN',
        placeholder: '[Especificar en DOS PÁRRAFOS DE 5 A 9 LÍNEAS, de manera fluida y coherente, lo siguiente:\nLa justificación de un proyecto es un ejercicio argumentativo donde se exponen las razones por las cuales se realiza una investigación. Estas razones deben resaltar la importancia y pertinencia del trabajo en el contexto. CITAR USANDO NORMAS APA 7MA EDICIÓN]',
        requirementText: 'DOS PÁRRAFOS DE 5 A 9 LÍNEAS, CITAR USANDO NORMAS APA 7MA EDICIÓN',
        enabled: true,
        scribanVariable: 'justificacion',
        legacyKey: 'showJustificacion',
        colSpan: 2,
        variant: 'banner_navy',
        hasContent: true
    },
    {
        id: 'sec_banner_objetivos',
        fieldKey: 'BannerObjetivos',
        numberPrefix: '',
        title: 'OBJETIVOS',
        placeholder: '',
        requirementText: '',
        enabled: true,
        scribanVariable: 'banner_objetivos',
        colSpan: 2,
        variant: 'banner_gold',
        hasContent: false,
        isGroupHeader: true
    },
    {
        id: 'sec_objetivo_general',
        fieldKey: 'ObjetivoGeneral',
        numberPrefix: '',
        title: 'GENERAL',
        placeholder: '[Oraciones cortas, coherentes y concisas]\nVERBO EN INFINITIVO + ¿QUÉ? + ¿CÓMO? + ¿PARA QUÉ? (+ PLAZO OPCIONAL)\nTodo objetivo proporcionado en esta sección debe ser S.M.A.R.T. (específico, medible, alcanzable, realista y con límite de tiempo).',
        requirementText: 'VERBO EN INFINITIVO + ¿QUÉ? + ¿CÓMO? + ¿PARA QUÉ? (+ PLAZO OPCIONAL) — S.M.A.R.T.',
        enabled: true,
        scribanVariable: 'objetivo_general',
        legacyKey: 'showObjetivoGeneral',
        colSpan: 1,
        variant: 'banner_navy',
        hasContent: true,
        parentId: 'sec_banner_objetivos'
    },
    {
        id: 'sec_objetivos_especificos',
        fieldKey: 'ObjetivosEspecificos',
        numberPrefix: '',
        title: 'ESPECÍFICOS',
        placeholder: '[Oraciones cortas, coherentes y concisas]\nINFINITIVO + ACCIÓN ESPECÍFICA + MEDIO O METODOLOGÍA + PROPÓSITO (+ PLAZO OPCIONAL)\nCada objetivo debe incluir al menos un indicador, cada indicador una meta, y cada meta sus actividades específicas con responsables y tiempos.',
        requirementText: 'INFINITIVO + ACCIÓN ESPECÍFICA + MEDIO O METODOLOGÍA + PROPÓSITO (+ PLAZO OPCIONAL)',
        enabled: true,
        scribanVariable: 'objetivos_especificos',
        legacyKey: 'showObjetivosEspecificos',
        colSpan: 1,
        variant: 'banner_navy',
        hasContent: true,
        parentId: 'sec_banner_objetivos'
    },
    {
        id: 'sec_ods',
        fieldKey: 'ObjetivosDesarrolloSostenible',
        numberPrefix: '',
        title: 'OBJETIVOS DE DESARROLLO SOSTENIBLE',
        placeholder: '[Los objetivos de desarrollo sostenible son 17; el proyecto de investigación debe estar alineado a algunos de los objetivos.]\nhttps://www.un.org/sustainabledevelopment/es/objetivos-de-desarrollo-sostenible/\nEl proyecto se encuentra alineado bajo los siguientes objetivos:\n[Especificar por qué está alineado a ese ODS]',
        requirementText: 'Alineación con Objetivos de Desarrollo Sostenible ONU',
        enabled: true,
        scribanVariable: 'objetivos_desarrollo_sostenible',
        legacyKey: 'showOds',
        colSpan: 2,
        variant: 'standard',
        hasContent: true
    },
    {
        id: 'sec_hipotesis',
        fieldKey: 'HipotesisSupuesto',
        numberPrefix: '',
        title: 'HIPÓTESIS (SI ES CUANTITATIVO) / SUPUESTO (SI ES CUALITATIVO)',
        placeholder: '[Hipótesis: Aplicar únicamente si el estudio es de enfoque cuantitativo o mixto con componente cuantitativo. Redactar una hipótesis clara, medible y coherente con el problema, los objetivos y las variables de investigación. En investigaciones cualitativas no es obligatorio formular hipótesis; en su lugar, puede trabajarse con supuestos, categorías de análisis o preguntas orientadoras.]',
        requirementText: 'HIPÓTESIS (CUANTITATIVO) O SUPUESTO / CATEGORÍAS DE ANÁLISIS (CUALITATIVO)',
        enabled: true,
        scribanVariable: 'hipotesis_supuesto',
        legacyKey: 'showHipotesis',
        colSpan: 2,
        variant: 'standard',
        hasContent: true
    },
    {
        id: 'sec_variables',
        fieldKey: 'Variables',
        numberPrefix: '',
        title: 'VARIABLES (INDEPENDIENTE Y DEPENDIENTE)',
        placeholder: '[Identificar la variable independiente y la variable dependiente, de acuerdo con el enfoque del estudio.]\nVariable independiente: [Escribir la variable que genera, influye o interviene en el problema de investigación.]\nVariable dependiente: [Escribir la variable que será observada, medida o analizada como resultado del estudio.]',
        requirementText: 'VARIABLE INDEPENDIENTE Y VARIABLE DEPENDIENTE',
        enabled: true,
        scribanVariable: 'variables',
        legacyKey: 'showVariables',
        colSpan: 2,
        variant: 'standard',
        hasContent: true
    },
    {
        id: 'sec_marco_teorico',
        fieldKey: 'MarcoTeorico',
        numberPrefix: '',
        title: 'MARCO TEÓRICO',
        placeholder: '[Describir los conceptos clave, antecedentes y fundamentos teóricos que respaldan el proyecto, incluyendo referencias a estudios previos, normativas o metodologías relacionadas. EL TEXTO MÁXIMO DEBE ABARCAR DOS PÁGINAS, CITAR USANDO NORMAS APA 7MA EDICIÓN]',
        requirementText: 'EL TEXTO MÁXIMO DEBE ABARCAR DOS PÁGINAS, CITAR USANDO NORMAS APA 7MA EDICIÓN',
        enabled: true,
        scribanVariable: 'marco_teorico',
        legacyKey: 'showMarcoTeorico',
        colSpan: 2,
        variant: 'standard',
        hasContent: true
    },
    {
        id: 'sec_metodologia',
        fieldKey: 'Metodologia',
        numberPrefix: '',
        title: 'METODOLOGÍA',
        placeholder: '[Describir el enfoque metodológico, la población, la muestra, el contexto de la muestra, las etapas o fases del proyecto si este las tuviera, detalle de los procedimientos DETALLAR EN MÍNIMO 3 PÁRRAFOS DE 5 LÍNEAS, recursos y el tiempo estimado para alcanzar los objetivos DETALLAR EN MÍNIMO 2 PÁRRAFOS DE 5 LÍNEAS]',
        requirementText: 'POBLACIÓN, MUESTRA, PROCEDIMIENTOS (MÍN. 3 PÁRRAFOS DE 5 LÍNEAS) + RECURSOS Y TIEMPO (MÍN. 2 PÁRRAFOS DE 5 LÍNEAS)',
        enabled: true,
        scribanVariable: 'metodologia',
        legacyKey: 'showMetodologia',
        colSpan: 2,
        variant: 'standard',
        hasContent: true
    },
    {
        id: 'sec_evaluacion',
        fieldKey: 'Evaluacion',
        numberPrefix: '',
        title: 'EVALUACIÓN',
        placeholder: '[Describir los criterios e indicadores que se utilizarán para medir el cumplimiento de los objetivos, así como los métodos e instrumentos de evaluación. DETALLAR EN MÍNIMO 2 PÁRRAFOS DE 5 LINEAS, PARA PROFUNDIZAR LOS ASPECTOS RELACIONADOS CON INTRUMENTOS Y TÉCNICAS A UTILIZAR PUEDEN EXTENDERSE EN LAS LÍNEAS ADICIONALES QUE CONSIDEREN PERTINENTES.]',
        requirementText: 'DETALLAR EN MÍNIMO 2 PÁRRAFOS DE 5 LÍNEAS',
        enabled: true,
        scribanVariable: 'evaluacion',
        legacyKey: 'showEvaluacion',
        colSpan: 2,
        variant: 'standard',
        hasContent: true
    },
    {
        id: 'sec_resultados_esperados',
        fieldKey: 'ResultadosEsperados',
        numberPrefix: '',
        title: 'RESULTADOS ESPERADOS',
        placeholder: '[Describir de manera clara y concreta los productos, efectos o logros que se esperan obtener al finalizar el proyecto. Los resultados deben guardar coherencia con los objetivos planteados, la metodología propuesta y el alcance real de la investigación.]',
        requirementText: 'PRODUCTOS, EFECTOS O LOGROS ESPERADOS COHERENTES CON OBJETIVOS Y METODOLOGÍA',
        enabled: true,
        scribanVariable: 'resultados_esperados',
        legacyKey: 'showResultadosEsperados',
        colSpan: 2,
        variant: 'standard',
        hasContent: true
    }
];

export interface FinalReportWritingSubsection {
    id: string;
    fieldKey: string;
    numberPrefix?: string;
    title: string;
    placeholder?: string;
    requirementText?: string;
    enabled: boolean;
    colSpan?: 1 | 2;
    variant?: 'standard' | 'banner_navy' | 'banner_gold' | string;
    hasContent?: boolean;
    isGroupHeader?: boolean;
    parentId?: string;
}

export const DEFAULT_FINAL_REPORT_WRITING_SUBSECTIONS: FinalReportWritingSubsection[] = [
    { id: 'sec_indice', fieldKey: 'Indice', numberPrefix: '2.', title: 'ÍNDICE', placeholder: 'Elaborar un índice detallado con los títulos y subtítulos del informe, numerando cada sección de acuerdo con el formato del documento.\nIncluir las páginas correspondientes a cada sección.\nIncluir el índice de tablas.\nIncluir el índice de imágenes.', requirementText: 'DETALLAR ÍNDICE DE CONTENIDO, TABLAS E IMÁGENES', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_resumen', fieldKey: 'Resumen', numberPrefix: '3.', title: 'RESUMEN', placeholder: '(250-300 palabras, 3-4 párrafos)\nPresentar una síntesis clara del proyecto, destacando el problema abordado, los objetivos, la metodología, los principales resultados y conclusiones.\nDebe redactarse en tercera persona y sin incluir citas.', requirementText: '250-300 PALABRAS, 3-4 PÁRRAFOS - TERCERA PERSONA SIN CITAS', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_introduccion', fieldKey: 'Introduccion', numberPrefix: '4.', title: 'INTRODUCCIÓN', placeholder: '(500-700 palabras, 5-7 párrafos)\nExplicar el contexto y la relevancia del proyecto de investigación.\nDefinir el problema central y justificar su importancia.\nDescribir brevemente el enfoque metodológico utilizado.\nMencionar el impacto esperado del proyecto.\nIncluir citas según normas APA 7ª edición.', requirementText: '500-700 PALABRAS, 5-7 PÁRRAFOS - NORMAS APA 7ª EDICIÓN', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_objetivos', fieldKey: 'Objetivos', numberPrefix: '5.', title: 'OBJETIVO GENERAL Y OBJETIVOS ESPECÍFICOS', placeholder: 'Escriba su objetivo general.\nEscriba sus objetivos específicos, en forma de lista, orientados a la consecución del objetivo general.', requirementText: 'OBJETIVO GENERAL + LISTA DE OBJETIVOS ESPECÍFICOS', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_fundamentos', fieldKey: 'Fundamentos', numberPrefix: '6.', title: 'FUNDAMENTOS', placeholder: '(EXTENSIÓN VARIABLE)\nDescribir los conceptos clave, antecedentes y fundamentos teóricos que respaldan el proyecto.\nIncluir referencias a estudios previos, normativas o metodologías relacionadas.\nCITAR USANDO normas APA 7ª edición.\nPuede extenderse según la necesidad del tema.', requirementText: 'EXTENSIÓN VARIABLE - CITAR USANDO NORMAS APA 7ª EDICIÓN', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_metodos', fieldKey: 'Metodos', numberPrefix: '7.', title: 'MÉTODOS', placeholder: '(700-900 palabras, 5-8 párrafos)\nExplicar detalladamente la metodología utilizada en la investigación.\nDescribir las técnicas, herramientas e instrumentos empleados para la recolección y análisis de datos.\nJustificar la elección de métodos y procedimientos.\nIncluir un cuadro o esquema si es necesario.', requirementText: '700-900 PALABRAS, 5-8 PÁRRAFOS - TÉCNICAS E INSTRUMENTOS', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_resultados', fieldKey: 'Resultados', numberPrefix: '8.', title: 'RESULTADOS', placeholder: '(800-1200 palabras, 6-12 párrafos)\nExponer los hallazgos obtenidos en la investigación.\nPresentar datos relevantes a través de gráficos, tablas o figuras si es necesario.\nInterpretar los resultados de manera objetiva.\nComparar con investigaciones previas si aplica.', requirementText: '800-1200 PALABRAS, 6-12 PÁRRAFOS - GRÁFICOS, TABLAS O FIGURAS', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_productos', fieldKey: 'Productos', numberPrefix: '9.', title: 'PRODUCTOS', placeholder: '(400-600 palabras, 4-6 párrafos)\nDescribir los productos generados a partir del proyecto (publicaciones, prototipos, software, modelos, documentos técnicos, etc.).\nIncluir evidencia tangible de estos productos si aplica.', requirementText: '400-600 PALABRAS, 4-6 PÁRRAFOS - PUBLICACIONES Y SOFTWARE', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_impactos', fieldKey: 'Impactos', numberPrefix: '10.', title: 'IMPACTOS', placeholder: '(500-800 palabras, 5-8 párrafos)\nExplicar los impactos generados por el proyecto en términos científicos, tecnológicos, sociales, económicos o educativos.\nPresentar evidencia de la aplicación práctica de los resultados.', requirementText: '500-800 PALABRAS, 5-8 PÁRRAFOS - IMPACTOS CIENTÍFICOS Y SOCIALES', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_transferencia', fieldKey: 'Transferencia', numberPrefix: '11.', title: 'TRANSFERENCIA DE RESULTADOS', placeholder: '(400-600 palabras, 4-6 párrafos)\nDescribir cómo se han compartido o aplicado los resultados del proyecto en otros ámbitos.\nMencionar convenios, publicaciones, capacitaciones o implementaciones en organizaciones externas.', requirementText: '400-600 PALABRAS, 4-6 PÁRRAFOS - CONVENIOS Y APLICACIONES', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_informe_financiero', fieldKey: 'InformeFinanciero', numberPrefix: '12.', title: 'INFORME FINANCIERO DE GASTOS', placeholder: '(Extensión variable)\nPresentar un desglose detallado de los recursos utilizados en el proyecto.\nIncluir tablas que especifiquen montos, conceptos y justificaciones de los gastos.', requirementText: 'EXTENSIÓN VARIABLE - TABLAS Y JUSTIFICACIÓN DE GASTOS', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_conclusiones', fieldKey: 'Conclusiones', numberPrefix: '13.', title: 'CONCLUSIONES', placeholder: '(500-700 palabras, 5-7 párrafos)\nResumir los principales hallazgos del proyecto.\nExplicar si los objetivos planteados fueron alcanzados.\nMencionar limitaciones y posibles mejoras futuras.', requirementText: '500-700 PALABRAS, 5-7 PÁRRAFOS - LOGRO DE OBJETIVOS Y LIMITACIONES', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_recomendaciones', fieldKey: 'Recomendaciones', numberPrefix: '14.', title: 'RECOMENDACIONES', placeholder: '(500-700 palabras, 5-7 párrafos)\nProponer acciones concretas basadas en los hallazgos del proyecto.\nSugerir mejoras en la metodología, implementación o futuras líneas de investigación.\nIndicar estrategias para la aplicación práctica de los resultados en contextos académicos, industriales o sociales.\nConsiderar limitaciones detectadas y cómo superarlas en investigaciones futuras.\nLas recomendaciones deben ser viables, realistas y alineadas con los objetivos del proyecto.', requirementText: '500-700 PALABRAS, 5-7 PÁRRAFOS - ACCIONES VIABLES Y MEJORAS', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_bibliografia', fieldKey: 'Bibliografia', numberPrefix: '15.', title: 'BIBLIOGRAFÍA', placeholder: '(Extensión variable)\nListar fuentes adicionales que hayan sido consultadas, tanto las usadas como aquellas que no necesariamente han sido citadas en el texto.', requirementText: 'NORMAS APA 7ª EDICIÓN', enabled: true, colSpan: 2, variant: 'standard', hasContent: true },
    { id: 'sec_anexos', fieldKey: 'Anexos', numberPrefix: '16.', title: 'ANEXOS', placeholder: '(Extensión variable)\nIncluir documentos complementarios como cuestionarios, encuestas, imágenes, gráficos, diagramas, o capturas de pantalla de herramientas utilizadas.', requirementText: 'DOCUMENTOS COMPLEMENTARIOS Y CAPTURAS', enabled: true, colSpan: 2, variant: 'standard', hasContent: true }
];

export interface ImpactCategory {
    id: string;
    key: string;               // p. ej. 'social', 'cientifico', 'tecnologico'
    title: string;             // p. ej. 'Impacto Social', 'Impacto Tecnológico'
    placeholder?: string;      // Guía o ayuda visual de redacción
    enabled: boolean;
    scribanVariable?: string;  // p. ej. 'impacto.social'
    colSpan?: 1 | 2;           // 1 = 50%, 2 = 100%
    legacyKey?: string;        // p. ej. 'showImpactoSocial'
}

export const DEFAULT_IMPACT_CATEGORIES: ImpactCategory[] = [
    { id: 'imp_social', key: 'social', title: 'Social', placeholder: 'Descripción breve (solamente si aplica)...', enabled: true, scribanVariable: 'impacto.social', legacyKey: 'showImpactoSocial', colSpan: 2 },
    { id: 'imp_cientifico', key: 'cientifico', title: 'Científico', placeholder: 'Descripción breve (solamente si aplica)...', enabled: true, scribanVariable: 'impacto.cientifico', legacyKey: 'showImpactoCientifico', colSpan: 2 },
    { id: 'imp_economico', key: 'economico', title: 'Económico', placeholder: 'Descripción breve (solamente si aplica)...', enabled: true, scribanVariable: 'impacto.economico', legacyKey: 'showImpactoEconomico', colSpan: 2 },
    { id: 'imp_politico', key: 'politico', title: 'Político', placeholder: 'Descripción breve (solamente si aplica)...', enabled: true, scribanVariable: 'impacto.politico', legacyKey: 'showImpactoPolitico', colSpan: 2 },
    { id: 'imp_ambiental', key: 'ambiental', title: 'Ambiental', placeholder: 'Descripción breve (solamente si aplica)...', enabled: true, scribanVariable: 'impacto.ambiental', legacyKey: 'showImpactoAmbiental', colSpan: 2 },
    { id: 'imp_otro', key: 'otro', title: 'Otro', placeholder: 'Descripción breve (solamente si aplica)...', enabled: true, scribanVariable: 'impacto.otro', legacyKey: 'showImpactoOtro', colSpan: 2 }
];


export interface IdentificationField {
    fieldKey: string;
    label: string;
    fieldType: 'text' | 'date' | 'textarea' | 'select_inline' | 'select_catalog';
    options?: string[];
    catalogUrl?: string;
    catalogLabelKey?: string;
    catalogValueKey?: string;
    colSpan?: 1 | 2;
    scriptMode?: 'scriban' | 'static';
    scriptVariable?: string;
    collaborative?: boolean;
    uppercase?: boolean;
    placeholder?: string;
    required?: boolean;
    isGroupHeader?: boolean;    // true = actúa como banner/separador temático (ej. "A. DATOS INSTITUCIONALES")
    variant?: 'standard' | 'banner_gold' | 'banner_navy' | 'banner_emerald' | string;
    requirementText?: string;   // Texto de orientación para el docente
    helpText?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Gantt
// ─────────────────────────────────────────────────────────────────────────────
export type GanttColor = '#222c57' | '#c4a857' | '#60a5fa' | '#f97316' | '#a855f7' | '#10b981' | '#ef4444' | '#64748b';

export interface GanttActivity {
    id: string;
    name: string;
    resources: string;
    startMonth: number; // 0-indexed dentro del array de meses
    startWeek: number;  // 0-3 (semana dentro del mes)
    endMonth: number;
    endWeek: number;
    color: GanttColor;
}

export interface GanttObjective {
    id: string;
    name: string;
    activities: GanttActivity[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Bloque principal
// ─────────────────────────────────────────────────────────────────────────────
export interface DocumentBlock {
    id: string;
    type: BlockType;
    title: string;
    isActive: boolean;
    config: {
        pageBreakBefore?: boolean;
        isEditableWorkspace?: boolean;
        allowDynamicRows?: boolean;

        // ── cover ──────────────────────────────────────────────────────────
        coverLayoutMode?: 'zones' | 'freeform'; // 'freeform' es el default moderno
        tituloSuperior?: string;
        colorTituloSuperior?: string;
        colorTemaProyecto?: string;
        colorCarrera?: string;
        colorPeriodo?: string;
        colorInstitution?: string;
        estiloTituloSuperior?: 'italic_bold' | 'bold' | 'normal';
        carreraPorDefecto?: string;
        prefijoCarrera?: string;
        periodoPorDefecto?: string;
        prefijoPeriodo?: string;
        colorTema?: string;
        showInstitution?: boolean;
        textoInstitucion?: string;
        coverImage?: string;
        // Opciones avanzadas de Institución / Logo
        institutionMode?: 'text' | 'image' | 'hybrid';
        institutionImage?: string;
        institutionLogoHeight?: number;
        institutionLogoRadius?: 'none' | 'sm' | 'md' | 'full';
        institutionLogoInvert?: boolean;
        institutionVariant?: 'pill' | 'clean' | 'bordered';
        bgInstitution?: string;
        institutionFontSize?: number;
        institutionItalica?: boolean;
        tituloFontSize?: number;
        tituloItalica?: boolean;
        temaFontSize?: number;
        temaItalica?: boolean;
        carreraFontSize?: number;
        carreraItalica?: boolean;
        periodoFontSize?: number;
        periodoItalica?: boolean;
        // posicionamiento libre (% relativo al canvas A4 210×297mm)
        xInstitution?: number; yInstitution?: number;  // default: x=10, y=13
        xLogo?: number; yLogo?: number;                // default: x=10, y=3
        xTitle?: number; yTitle?: number;         // default: x=10, y=35
        xCarrera?: number; yCarrera?: number;       // default: x=10, y=70
        xPeriodo?: number; yPeriodo?: number;       // default: x=10, y=80
        alignInstitution?: string;
        showTitle?: boolean;
        alignTitle?: string;
        showCarrera?: boolean;
        alignCarrera?: string;
        showPeriodo?: boolean;
        alignPeriodo?: string;
        // legacy (zonas fijas - retrocompatibilidad)
        posInstitution?: string;
        posTitle?: string;
        posCarrera?: string;
        posPeriodo?: string;

        // ── title ──────────────────────────────────────────────────────────
        text?: string;
        fontSize?: 'H1' | 'H2' | 'H3' | string;
        color?: string;
        alignment?: 'left' | 'center' | 'right' | 'justify';

        // ── rich_text ──────────────────────────────────────────────────────
        html?: string;             // Contenido HTML serializado por Tiptap
        title?: string;            // Título opcional de sección para bloque rich_text
        placeholder?: string;      // Placeholder o guía de redacción institucional
        toolbarMode?: ToolbarMode; // 'apa_full' (defecto) | 'standard' | 'compact'

        // ── advanced_table ─────────────────────────────────────────────────
        headerStyle?: 'blue' | 'gold' | 'gray' | 'none';
        columnCount?: ColumnCount;
        headers?: string[];
        rows?: TableRow[];
        colWidths?: string[];

        // ── multi_section_table ────────────────────────────────────────────
        sections?: TableSection[];

        // ── two_column ─────────────────────────────────────────────────────
        leftTitle?: string;
        leftContent?: string;      // HTML serializado (Tiptap) para columna izquierda
        rightTitle?: string;
        rightContent?: string;     // HTML serializado (Tiptap) para columna derecha
        leftHeaderStyle?: 'blue' | 'gold' | 'gray' | 'none';
        rightHeaderStyle?: 'blue' | 'gold' | 'gray' | 'none';

        // ── gantt ──────────────────────────────────────────────────────────
        ganttMonths?: string[];          // Nombres de los meses del cronograma
        ganttObjectives?: GanttObjective[];

        // ── researchers_table ──────────────────────────────────────────────
        mostrarCedula?: boolean;
        mostrarHoras?: boolean;
        mostrarEmail?: boolean;
        mostrarNivelAcademico?: boolean;
        mostrarTelefono?: boolean;

        // ── rubric_table ───────────────────────────────────────────────────
        mostrarDescripcionCriterio?: boolean;
        mostrarObservacionesCriterio?: boolean;
        mostrarConflictoInteres?: boolean;
        mostrarJustificacionRecomendacion?: boolean;
        mostrarResumenPuntuacion?: boolean;

        // ── arbitration_dictamen_section ───────────────────────────────────
        mostrarAvisoDobleCiego?: boolean;
        mostrarDatosProyectoDictamen?: boolean;
        mostrarPanelArbitros?: boolean;
        mostrarTarjetaResolucion?: boolean;
        mostrarObservacionesConsolidadas?: boolean;
        mostrarCertificacionInstitucional?: boolean;

        // ── signatures ─────────────────────────────────────────────────────
        signaturesMode?: SignaturesMode;
        signaturesOrder?: string[];
        includeDirector?: boolean;
        includeDocentes?: boolean;
        includeEstudiantes?: boolean;
        includeCoordinadorCarrera?: boolean;
        includeCoordinadorDiitra?: boolean;
        includeVicerrectorado?: boolean;
        signatories?: Signatory[];

        // ── project_general_section ────────────────────────────────────────
        identificationMode?: 'catalogs' | 'fields';
        tableStyle?: 'classic' | 'grid' | string;
        borderStyle?: 'solid' | 'none' | string;
        headerColor?: 'navy' | 'primary' | 'emerald' | 'slate' | 'dark' | string;
        fieldsOrder?: string[];
        customFields?: IdentificationField[];
        showTitulo?: boolean;
        showPrograma?: boolean;
        showGrupo?: boolean;
        showLinea?: boolean;
        showTipo?: boolean;
        showCaces?: boolean;
        showConvocatoria?: boolean;
        showDirector?: boolean;
        showFechas?: boolean;

        // ── project_technical_section ──────────────────────────────────────
        technicalSections?: TechnicalSubsection[];
        technicalLayoutMode?: 'table_2col' | 'stacked' | string;
        technicalHeaderColor?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
        technicalBorderStyle?: 'solid' | 'none' | string;
        showAntecedentes?: boolean;
        showDescripcionProyecto?: boolean;
        showJustificacion?: boolean;
        showObjetivoGeneral?: boolean;
        showObjetivosEspecificos?: boolean;
        showOds?: boolean;
        showMarcoTeorico?: boolean;
        showMetodologia?: boolean;
        showEvaluacion?: boolean;

        // ── project_budget_section ─────────────────────────────────────────
        showRecursosDisponibles?: boolean;
        showRecursosNecesarios?: boolean;
        showFinanciamiento?: boolean;
        budgetHeaderColor?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
        budgetBorderStyle?: 'solid' | 'none' | string;
        budgetBorderColor?: string;
        budgetBorderWidth?: number;
        titleRecursosDisponibles?: string;
        titleRecursosNecesarios?: string;
        titleFinanciamiento?: string;
        titleCostoTotal?: string;
        budgetTablesOrder?: string[];
        variantRecursosDisponibles?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
        variantRecursosNecesarios?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
        variantFinanciamiento?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
        colLabels?: { [key: string]: string };

        // ── impacts ────────────────────────────────────────────────────────
        impactsTitle?: string;
        impactCategories?: ImpactCategory[];
        impactLayoutMode?: 'table' | 'cards' | 'sections' | string;
        impactHeaderColor?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
        impactBorderStyle?: 'solid' | 'none' | string;
        impactBorderColor?: string;
        impactBorderWidth?: number;
        titleImpactoCol?: string;
        titleAplicaCol?: string;
        titleNoAplicaCol?: string;
        titleDescripcionCol?: string;
        productosTitle?: string;
        showImpactoSocial?: boolean;
        showImpactoCientifico?: boolean;
        showImpactoEconomico?: boolean;
        showImpactoPolitico?: boolean;
        showImpactoAmbiental?: boolean;
        showImpactoOtro?: boolean;
        showProductosEsperados?: boolean;

        // ── expected_products ─────────────────────────────────────────────
        productsLayoutMode?: 'table_simple' | 'table_detailed' | 'grouped_sections' | string;
        layoutMode?: string;
        productsHeaderColor?: 'navy' | 'gold' | 'slate' | 'emerald' | string;
        productsBorderStyle?: 'solid' | 'none' | string;
        productsBorderColor?: string;
        productsBorderWidth?: number;
        titleTipo?: string;
        titleCantidad?: string;
        guidelineTipo?: string;
        guidelineCantidad?: string;
        productColumns?: {
            showCategory?: boolean;
            showSubtype?: boolean;
            showProductName?: boolean;
            showIndicator?: boolean;
            showVerificationMeans?: boolean;
            showQuantity?: boolean;
            showDeadline?: boolean;
            [key: string]: boolean | undefined;
        };
        productCategories?: any[];
        categories?: any[];

        // ── project_progress_report ────────────────────────────────────────
        showHitosCompletados?: boolean;
        showEvidencias?: boolean;
        showPresupuestoEjecutado?: boolean;


        // ── progress_header_section ────────────────────────────────────────
        headerTitle?: string;
        progressHeaderFields?: ProgressHeaderField[];
        progressHeaderColor?: 'navy' | 'gold' | 'slate' | string;
        progressHeaderBorder?: 'solid' | 'none' | string;

        // ── progress_activity_section ──────────────────────────────────────
        activityVariant?: ProgressActivityVariant;
        activityColumns?: ProgressActivityColumn[];
        activityTableTitle?: string;
        activityHeaderColor?: 'navy' | 'gold' | 'slate' | string;
        activityAllowDynamicRows?: boolean;

        // ── progress_status_section ────────────────────────────────────────
        statusTitle?: string;
        progressStatusSections?: ProgressStatusSubsection[];
        progressStatusHeaderColor?: 'navy' | 'gold' | 'slate' | string;
        statusOptions?: string[];

        // ── project_approval_notice ────────────────────────────────────────
        ciudad_emision?: string;
        mostrarLogoHeader?: boolean;
        mostrarCompromisosCACES?: boolean;
        mostrarTablaFechas?: boolean;
        parrafo_aprobacion?: string;
        parrafo_fundamento?: string;
        textoCACES?: string;
        parrafo_invitacion?: string;
        frase_cierre?: string;
        frase_despedida?: string;

        // ── final_report_header_section ────────────────────────────────────
        finalReportTitle?: string;
        finalReportHeaderColor?: 'navy' | 'gold' | 'slate' | string;
        showTipoInvestigacion?: boolean;
        showAlcanceProyecto?: boolean;
        showFechasProyecto?: boolean;
        showTablaInvestigadores?: boolean;

        // ── final_report_writing_section ───────────────────────────────────
        writingSections?: FinalReportWritingSubsection[];
        writingLayoutMode?: 'table_2col' | 'stacked' | string;
        writingHeaderColor?: 'navy' | 'gold' | 'slate' | string;
        coordinador_nombre?: string;
        coordinador_cargo?: string;
        firmante_institucion?: string;

        // ── certificate blocks ─────────────────────────────────────────────
        certificateTitle?: string;
        certificateSubtitle?: string;
        certificateNumber?: string;
        recipientName?: string;
        recipientRole?: string;
        recipientCedula?: string;
        textAchievement?: string;
        projectTitle?: string;
        completionDate?: string;

        // ── learning plan blocks ───────────────────────────────────────────
        learningPlanMode?: 'plan' | 'evaluacion';
        learningPlanHeaderColor?: 'navy' | 'gold' | 'slate' | string;
        showParametrosTexto?: boolean;
        minCognitivos?: number;
        minProcedimentales?: number;
        showHorasTrabajo?: boolean;
        showResultadosAprendizaje?: boolean;
        allowMultipleEstudiantes?: boolean;

        // ── extensiones dinámicas y atributos de bloque ────────────────────
        placeholderTema?: string;
        technicalBorderColor?: string;
        guidelineText?: string;
        institutionName?: string;
        conferralText?: string;
        cityText?: string;
        [key: string]: any;
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Interfaces del Informe de Avance (Subsecciones configurables)
// ─────────────────────────────────────────────────────────────────────────────

export interface ProgressHeaderField {
    id: string;
    fieldKey: string;
    label: string;
    scribanVariable?: string;
    enabled: boolean;
    colSpan: 1 | 2;
    fieldType: 'text' | 'date' | 'checkbox_group' | 'computed';
    options?: string[];
    placeholder?: string;
    readOnly?: boolean;
}

export const DEFAULT_PROGRESS_HEADER_FIELDS: ProgressHeaderField[] = [
    { id: 'ph_numero', fieldKey: 'NumeroInforme', label: 'Número de Informe', scribanVariable: 'numero_informe', enabled: true, colSpan: 1, fieldType: 'text', readOnly: true },
    { id: 'ph_titulo', fieldKey: 'NombreProyecto', label: 'Nombre del Proyecto', scribanVariable: 'nombre_proyecto', enabled: true, colSpan: 2, fieldType: 'computed', readOnly: true },
    { id: 'ph_programa', fieldKey: 'Programa', label: 'Programa', scribanVariable: 'programa', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_grupo', fieldKey: 'GrupoInvestigacion', label: 'Grupo de Investigación', scribanVariable: 'grupo_investigacion', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_dominio', fieldKey: 'Dominio', label: 'Dominio', scribanVariable: 'dominio', enabled: true, colSpan: 2, fieldType: 'computed', readOnly: true },
    { id: 'ph_linea', fieldKey: 'LineaInvestigacion', label: 'Línea de Investigación', scribanVariable: 'linea_investigacion', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_sublinea', fieldKey: 'SublineaInvestigacion', label: 'Sublínea de Investigación', scribanVariable: 'sublinea_investigacion', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_campo_amplio', fieldKey: 'CampoAmplio', label: 'Campo Amplio', scribanVariable: 'campo_amplio', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_campo_especifico', fieldKey: 'CampoEspecifico', label: 'Campo Específico', scribanVariable: 'campo_especifico', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_campo_detallado', fieldKey: 'CampoDetallado', label: 'Campo Detallado', scribanVariable: 'campo_detallado', enabled: true, colSpan: 2, fieldType: 'computed', readOnly: true },
    { id: 'ph_carrera', fieldKey: 'Carrera', label: 'Carrera', scribanVariable: 'carrera', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_tipo', fieldKey: 'TipoInvestigacion', label: 'Tipo de Investigación', scribanVariable: 'tipo_investigacion', enabled: true, colSpan: 1, fieldType: 'checkbox_group', options: ['BÁSICA PURA', 'BÁSICA ORIENTADA', 'APLICADA', 'DESARROLLO EXPERIMENTAL'] },
    { id: 'ph_periodo', fieldKey: 'Periodo', label: 'Período Académico', scribanVariable: 'periodo', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_director', fieldKey: 'DirectorProyecto', label: 'Director del Proyecto', scribanVariable: 'director_proyecto', enabled: true, colSpan: 1, fieldType: 'computed', readOnly: true },
    { id: 'ph_investigadores', fieldKey: 'InvestigadoresTexto', label: 'Investigadores Activos', scribanVariable: 'investigadores_texto', enabled: true, colSpan: 2, fieldType: 'computed', readOnly: true },
    { id: 'ph_fechas', fieldKey: 'Fechas', label: 'Fechas (Inicio → Fin)', scribanVariable: 'fechas', enabled: true, colSpan: 2, fieldType: 'computed', readOnly: true },
];

export type ProgressActivityVariant = 'ejecutadas' | 'no_previstas' | 'obstaculos';

export interface ProgressActivityColumn {
    id: string;
    fieldKey: string;
    label: string;
    scribanVariable?: string;
    enabled: boolean;
    colSpan: 1 | 2;
    colWidthPct?: number;
    fieldType: 'text' | 'rich_text' | 'number_pct' | 'date' | 'textarea';
    placeholder?: string;
    requirementText?: string;
    variant?: 'standard' | 'banner_gold' | 'banner_navy';
    headerColor?: 'navy' | 'gold' | 'slate';
}

export const DEFAULT_ACTIVITY_COLUMNS: ProgressActivityColumn[] = [
    { id: 'col_num', fieldKey: 'NumeroActividad', label: 'N° Actividad', scribanVariable: 'numero_actividad', enabled: true, colSpan: 1, colWidthPct: 10, fieldType: 'text', placeholder: 'Actividad 1' },
    { id: 'col_objetivo', fieldKey: 'ObjetivoAsociado', label: 'Objetivo Específico', scribanVariable: 'objetivo_asociado', enabled: false, colSpan: 2, colWidthPct: 20, fieldType: 'textarea', placeholder: 'Objetivo al que se asocia...' },
    { id: 'col_limitacion', fieldKey: 'Limitacion', label: 'Limitación / Obstáculo', scribanVariable: 'limitacion', enabled: false, colSpan: 2, colWidthPct: 20, fieldType: 'textarea', placeholder: 'Describir el obstáculo encontrado...' },
    { id: 'col_actividades', fieldKey: 'ActividadesEjecutadas', label: 'Actividades Ejecutadas', scribanVariable: 'actividades_ejecutadas', enabled: true, colSpan: 2, colWidthPct: 35, fieldType: 'rich_text', placeholder: 'Describir las actividades realizadas...', requirementText: 'DETALLAR POR CADA ACTIVIDAD REALIZADA' },
    { id: 'col_resultados', fieldKey: 'ResultadosObtenidos', label: 'Resultados Obtenidos', scribanVariable: 'resultados_obtenidos', enabled: true, colSpan: 2, colWidthPct: 25, fieldType: 'rich_text', placeholder: 'Resultados alcanzados...', requirementText: 'INCLUIR EVIDENCIAS EN ANEXOS' },
    { id: 'col_pct', fieldKey: 'PorcentajeAvance', label: '% Avance', scribanVariable: 'porcentaje_avance', enabled: true, colSpan: 1, colWidthPct: 8, fieldType: 'number_pct', placeholder: '0' },
    { id: 'col_participantes', fieldKey: 'Participantes', label: 'Participantes', scribanVariable: 'participantes', enabled: true, colSpan: 1, colWidthPct: 12, fieldType: 'text', placeholder: 'Director + Investigadores' },
    { id: 'col_inicio', fieldKey: 'FechaInicio', label: 'Fecha Inicio', scribanVariable: 'fecha_inicio', enabled: true, colSpan: 1, colWidthPct: 10, fieldType: 'date' },
    { id: 'col_fin', fieldKey: 'FechaFin', label: 'Fecha Fin', scribanVariable: 'fecha_fin', enabled: true, colSpan: 1, colWidthPct: 10, fieldType: 'date' },
    { id: 'col_obs', fieldKey: 'Observaciones', label: 'Observaciones', scribanVariable: 'observaciones', enabled: true, colSpan: 2, colWidthPct: 15, fieldType: 'textarea', placeholder: 'Ver Anexo N°...' },
];

export interface ProgressStatusSubsection {
    id: string;
    fieldKey: string;
    title: string;
    enabled: boolean;
    colSpan: 1 | 2;
    fieldType: 'status_table' | 'rich_text' | 'readonly_text';
    placeholder?: string;
    requirementText?: string;
    scribanVariable?: string;
    accessRole?: 'all' | 'director' | 'admin';
    variant?: 'standard' | 'banner_gold' | 'banner_navy' | 'header_only';
}

export const DEFAULT_PROGRESS_STATUS_SUBSECTIONS: ProgressStatusSubsection[] = [
    { id: 'ps_estado', fieldKey: 'EstadoEjecucion', title: 'ESTADO DE EJECUCIÓN DEL PROYECTO', enabled: true, colSpan: 2, fieldType: 'status_table', scribanVariable: 'estado_ejecucion', accessRole: 'all', variant: 'banner_navy', requirementText: 'MARCAR CON X EL ESTADO ACTUAL' },
    { id: 'ps_descripcion', fieldKey: 'DescripcionFaseActual', title: 'DESCRIPCIÓN DE LA FASE ACTUAL', enabled: true, colSpan: 2, fieldType: 'rich_text', scribanVariable: 'descripcion_fase_actual', accessRole: 'all', variant: 'standard', placeholder: 'Describir brevemente el estado actual del proyecto...', requirementText: 'DETALLAR EN 3 A 6 LÍNEAS' },
    { id: 'ps_obs_director', fieldKey: 'ObservacionesDirector', title: 'OBSERVACIONES DEL DIRECTOR', enabled: true, colSpan: 2, fieldType: 'rich_text', scribanVariable: 'observaciones_director', accessRole: 'director', variant: 'banner_gold', placeholder: 'Observaciones del Director del Proyecto...' },
    { id: 'ps_obs_coord', fieldKey: 'ObservacionesCoordinador', title: 'OBSERVACIONES DEL COORDINADOR DIITRA', enabled: true, colSpan: 2, fieldType: 'rich_text', scribanVariable: 'observaciones_coordinador', accessRole: 'admin', variant: 'banner_gold', placeholder: 'Revisión y observaciones del Coordinador de Investigación...' },
];



