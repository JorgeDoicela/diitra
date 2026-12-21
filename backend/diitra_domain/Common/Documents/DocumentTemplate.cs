using diitra_domain.Common.MultiSystem;

namespace Diitra.Domain.Common.Documents
{
    /// <summary>
    /// Entidad de dominio que representa una plantilla de documento institucional.
    /// Almacena el contenido HTML en base de datos para permitir edición sin recompilación.
    /// Cumple con la lógica de versioning para no invalidar documentos históricos.
    /// </summary>
    public class DocumentTemplate : ISystemScopedEntity
    {
        public int Id { get; private set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;

        /// <summary>
        /// Código único e inmutable de la plantilla. Ej: "PROTOCOLO_INVESTIGACION", "ACTA_APROBACION", "INFORME_CACES"
        /// Se usa como clave de búsqueda desde el código; no debe cambiarse en producción.
        /// <summary>
        /// Código único e inmutable de la plantilla. Ej: "PROTOCOLO_INVESTIGACION", "ACTA_APROBACION", "INFORME_CACES"
        /// Se usa como clave de búsqueda desde el código; no debe cambiarse en producción.
        /// </summary>
        public string Code { get; private set; } = string.Empty;

        /// <summary>
        /// Código normativo oficial exigido por CACES / ISTPET para auditorías (ej: "F – ISTPET – 001 – INDIV – ABR 2026").
        /// Indexado en base de datos para búsquedas, filtros y reportes de calidad.
        /// </summary>
        public string? RegulatoryCode { get; private set; }

        /// <summary>
        /// Sigla configurable usada al generar el código institucional del documento/proyecto (ej: "PROY", "INF-AV", "INF-FIN", "APE").
        /// </summary>
        public string? CodePrefix { get; private set; }

        /// <summary>Nombre legible para el administrador del instituto.</summary>
        public string Name { get; private set; } = string.Empty;

        /// <summary>Descripción del propósito del documento (visible en el panel admin).</summary>
        public string? Description { get; private set; }

        /// <summary>
        /// Contenido HTML con variables Scriban. Ej: {{ proyecto.titulo }}, {{ fecha_emision }}
        /// </summary>
        public string HtmlContent { get; private set; } = string.Empty;

        /// <summary>Número de versión. Se incrementa automáticamente en cada actualización.</summary>
        public int Version { get; private set; } = 1;

        /// <summary>Clasificación del documento para el motor de cumplimiento legal.</summary>
        public DocumentCategory Category { get; private set; }

        /// <summary>Si true, el motor inyecta automáticamente la cláusula LOPDP en el pie de página.</summary>
        public bool RequiresLopdpClause { get; private set; } = true;

        /// <summary>Si true, el motor puede generar versión anonimizada (Doble Ciego) de este documento.</summary>
        public bool SupportsBlindMode { get; private set; } = false;

        /// <summary>Si true, se genera un UUID de trazabilidad + QR de verificación en el pie.</summary>
        public bool RequiresTraceabilityCode { get; private set; } = true;

        /// <summary>Si true, el documento incluye bloques de firma electrónica FirmaEC.</summary>
        public bool RequiresElectronicSignature { get; private set; } = false;

        /// <summary>Tipo de firma requerida para la plantilla (DIITRA, ECUADOR_P12, HIBRIDO).</summary>
        public string SignatureType { get; private set; } = "DIITRA";

        /// <summary>
        /// CSS personalizado adicional para la plantilla. El motor inyecta el CSS base institucional
        /// y luego aplica este override.
        /// </summary>
        public string? CustomCss { get; private set; }

        /// <summary>
        /// JSON que define los campos colaborativos de esta plantilla.
        /// Ej: ["antecedentes", "justificacion", "metodologia"]
        /// </summary>
        public string? CollaborativeFieldsJson { get; private set; }

        /// <summary>
        /// JSON que define los estilos estructurados (Schema-Driven) de tematización (colores, márgenes, tipografías).
        /// Permite la personalización visual de la plantilla sin alterar código CSS ni HTML.
        /// Se inyecta dinámicamente en el motor de renderizado (Scriban/iText) al generar el PDF.
        /// </summary>
        public string? ThemeConfigJson { get; private set; }

        /// <summary>Ámbito documental: PROYECTO, GRUPO, CONVOCATORIA, INSTITUCIONAL.</summary>
        public string ScopeType { get; private set; } = "PROYECTO";

        /// <summary>Cardinalidad por ámbito: SINGLE (1:1) o MULTIPLE (1:N).</summary>
        public string Cardinality { get; private set; } = "SINGLE";

        /// <summary>Definición declarativa de etapas, transiciones y roles del workflow.</summary>
        public string? WorkflowConfigJson { get; private set; }

        /// <summary>Política declarativa de slots, orden y roles firmantes.</summary>
        public string? SignaturePolicyJson { get; private set; }

        /// <summary>Reglas declarativas de herencia de datos desde documento padre.</summary>
        public string? InheritanceConfigJson { get; private set; }

        /// <summary>Patrón de nomenclatura para el nombre de archivo y título del PDF.</summary>
        public string? FilenamePattern { get; private set; }

        public bool IsActive { get; private set; } = true;
        public DateTime CreatedAt { get; private set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; private set; } = DateTime.UtcNow;
        public string? UpdatedBy { get; private set; }

        // Para EF Core
        protected DocumentTemplate() { }

        public static DocumentTemplate Create(
            string code, string name, string htmlContent,
            DocumentCategory category, string? description = null,
            bool requiresLopdp = true, bool supportsBlind = false,
            bool requiresTraceability = true, bool requiresSignature = false,
            string signatureType = "DIITRA",
            string? collaborativeFields = null, int version = 1,
            string? themeConfigJson = null,
            string? regulatoryCode = null,
            string scopeType = "PROYECTO",
            string cardinality = "SINGLE",
            string? workflowConfigJson = null,
            string? signaturePolicyJson = null,
            string? inheritanceConfigJson = null,
            string? filenamePattern = null)
        {
            return new DocumentTemplate
            {
                Code = code,
                Name = name,
                HtmlContent = htmlContent,
                Category = category,
                Description = description,
                RequiresLopdpClause = requiresLopdp,
                SupportsBlindMode = supportsBlind,
                RequiresTraceabilityCode = requiresTraceability,
                RequiresElectronicSignature = requiresSignature,
                SignatureType = signatureType,
                CollaborativeFieldsJson = collaborativeFields,
                Version = version,
                ThemeConfigJson = themeConfigJson,
                RegulatoryCode = regulatoryCode,
                ScopeType = string.IsNullOrWhiteSpace(scopeType) ? "PROYECTO" : scopeType.Trim().ToUpperInvariant(),
                Cardinality = string.IsNullOrWhiteSpace(cardinality) ? "SINGLE" : cardinality.Trim().ToUpperInvariant(),
                WorkflowConfigJson = workflowConfigJson,
                SignaturePolicyJson = signaturePolicyJson,
                InheritanceConfigJson = inheritanceConfigJson,
                FilenamePattern = filenamePattern
            };
        }

        public void UpdateContent(string newHtmlContent, string? customCss, string? collaborativeFieldsJson, string updatedBy)
        {
            HtmlContent = newHtmlContent;
            CustomCss = customCss;
            if (collaborativeFieldsJson != null)
            {
                CollaborativeFieldsJson = collaborativeFieldsJson;
            }
            Version++;
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = updatedBy;
        }

        public void UpdateContent(string newHtmlContent, string? customCss, string updatedBy)
        {
            UpdateContent(newHtmlContent, customCss, null, updatedBy);
        }

        public void UpdateSignatureConfig(bool requiresSignature, string signatureType, string updatedBy)
        {
            RequiresElectronicSignature = requiresSignature;
            SignatureType = signatureType;
            Version++;
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = updatedBy;
        }

        /// <summary>
        /// Actualiza la configuración visual de tematización estructurada (Schema-Driven) sin código para la plantilla.
        /// </summary>
        public void UpdateThemeConfig(string? themeConfigJson, string updatedBy)
        {
            ThemeConfigJson = themeConfigJson;
            Version++;
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = updatedBy;
        }

        /// <summary>
        /// Actualiza el código normativo oficial del formato (ej: F – ISTPET – 001 – INDIV – ABR 2026).
        /// </summary>
        public void UpdateRegulatoryCode(string? regulatoryCode, string updatedBy)
        {
            RegulatoryCode = regulatoryCode;
            Version++;
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = updatedBy;
        }

        /// <summary>
        /// Actualiza la sigla institucional del tipo de documento (ej: PROY, INF-AV, INF-FIN, APE).
        /// </summary>
        public void UpdateCodePrefix(string? codePrefix, string updatedBy)
        {
            CodePrefix = string.IsNullOrWhiteSpace(codePrefix)
                ? null
                : codePrefix.Trim().ToUpperInvariant();
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = updatedBy;
        }

        public void UpdateHtmlContentOnly(string newHtmlContent)
        {
            HtmlContent = newHtmlContent;
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = "PHYSICAL_FILE_SYNC";
        }

        public void UpdateCustomCssOnly(string? newCustomCss)
        {
            CustomCss = newCustomCss;
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = "PHYSICAL_FILE_SYNC";
        }

        public void SyncWithSeed(DocumentTemplate seed)
        {
            if (seed.HtmlContent != null && 
                !seed.HtmlContent.TrimStart().StartsWith("<!--", StringComparison.OrdinalIgnoreCase))
            {
                HtmlContent = seed.HtmlContent;
            }
            Version = seed.Version;
            RequiresLopdpClause = seed.RequiresLopdpClause;
            SupportsBlindMode = seed.SupportsBlindMode;
            RequiresElectronicSignature = seed.RequiresElectronicSignature;
            SignatureType = seed.SignatureType;
            if (seed.ThemeConfigJson != null)
            {
                ThemeConfigJson = seed.ThemeConfigJson;
            }
            if (!string.IsNullOrWhiteSpace(seed.RegulatoryCode) && RegulatoryCode != seed.RegulatoryCode)
            {
                RegulatoryCode = seed.RegulatoryCode;
            }
            if (!string.IsNullOrWhiteSpace(seed.ScopeType) &&
                (string.IsNullOrWhiteSpace(ScopeType) || string.Equals(ScopeType, "ASIGNATURA", StringComparison.OrdinalIgnoreCase)))
            {
                ScopeType = seed.ScopeType;
            }
            if (!string.IsNullOrWhiteSpace(seed.Cardinality) && string.Equals(Cardinality, "SINGLE", StringComparison.OrdinalIgnoreCase) && !string.Equals(seed.Cardinality, "SINGLE", StringComparison.OrdinalIgnoreCase))
            {
                Cardinality = seed.Cardinality;
            }
            if (!string.IsNullOrWhiteSpace(seed.InheritanceConfigJson) && string.IsNullOrWhiteSpace(InheritanceConfigJson))
            {
                InheritanceConfigJson = seed.InheritanceConfigJson;
            }
            if (!string.IsNullOrWhiteSpace(seed.SignaturePolicyJson) && string.IsNullOrWhiteSpace(SignaturePolicyJson))
            {
                SignaturePolicyJson = seed.SignaturePolicyJson;
            }
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = "SYSTEM_SYNC";
        }

        /// <summary>
        /// Actualiza los metadatos declarativos multi-documento (ámbito, cardinalidad, workflow, firmas y herencia).
        /// </summary>
        public void UpdateDeclarativeConfig(
            string? scopeType,
            string? cardinality,
            string? workflowConfigJson,
            string? signaturePolicyJson,
            string? inheritanceConfigJson,
            string? filenamePattern,
            string updatedBy)
        {
            if (!string.IsNullOrWhiteSpace(scopeType))
                ScopeType = scopeType.Trim().ToUpperInvariant();
            if (!string.IsNullOrWhiteSpace(cardinality))
                Cardinality = cardinality.Trim().ToUpperInvariant();
            WorkflowConfigJson = workflowConfigJson;
            SignaturePolicyJson = signaturePolicyJson;
            InheritanceConfigJson = inheritanceConfigJson;
            FilenamePattern = filenamePattern;
            UpdatedAt = DateTime.UtcNow;
            UpdatedBy = updatedBy;
        }

        public void Deactivate() => IsActive = false;
        public void Activate() => IsActive = true;
    }

    public enum DocumentCategory
    {
        // Ciclo de vida del proyecto
        Protocolo = 1,
        ActaAprobacion = 2,
        InformeAvance = 3,
        InformeFinal = 4,
        ActaLiquidacion = 5,
        /// <summary>Acta de dictamen de la evaluación por pares (doble ciego). Normativa CACES.</summary>
        DictamenArbitraje = 6,

        // Gestión de presupuesto público (SERCOP)
        TerminosDeReferencia = 10,
        EspecificacionTecnica = 11,
        CertificacionPresupuestaria = 12,
        ActaRecepcion = 13,

        // Comité de Ética (CEISH)
        ProtocoloBioetico = 20,
        ConsentimientoInformado = 21,
        ActaExencion = 22,

        // Propiedad intelectual (SENADI)
        CesionDerechos = 30,
        SolicitudRegistroSoftware = 31,
        InformeTransferenciaTecnologica = 32,

        // Semilleros y estudiantes
        ActaConformacionSemillero = 40,
        CertificadoParticipacion = 41,
        CertificadoCompletacion = 42,
        CertificadoGrupo = 43,
        PropuestaGrupoInvestigacion = 44,

        // Convenios y redes
        ConvenioMarco = 50,
        ConvenioEspecifico = 51,

        // Reportes CACES/SENESCYT
        MatrizIndicadoresCaces = 60,
        ReporteAnualSenescyt = 61,
        ReporteDistributivoCruce = 62,
        ReporteAnaliticas = 63,

        // Comité Editorial
        ActaRevisionEditorial = 70,
        ContratoAutorRevista = 71,

        // Administrativos
        ResolucionCargaHoraria = 80,
        CertificadoDocente = 81,
    }
}
