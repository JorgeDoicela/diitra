using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace Diitra.Application.Common.Documents
{
    /// <summary>
    /// Regla declarativa de herencia entre documentos (almacenada en doc_document_templates.inheritance_config_json).
    /// Permite copiar campos automáticamente desde una instancia padre (ej. PLAN_APRENDIZAJE -> EVALUACION_PLAN_APRENDIZAJE)
    /// sin escribir condicionales por TemplateCode en C#.
    /// </summary>
    public sealed class InheritanceConfigModel
    {
        [JsonPropertyName("sourceTemplateCode")]
        public string SourceTemplateCode { get; set; } = string.Empty;

        /// <summary>
        /// Mapeo clave_origen -> clave_destino. Si está vacío, copia las claves del padre que no existan en el hijo.
        /// </summary>
        [JsonPropertyName("fieldMappings")]
        public Dictionary<string, string> FieldMappings { get; set; } = new();

        [JsonPropertyName("overwriteExisting")]
        public bool OverwriteExisting { get; set; } = false;
    }

    public sealed record SyncFromParentResult(
        bool Success,
        string? Error = null,
        int FieldsUpdated = 0,
        string? ParentInstanceUuid = null,
        int? SourceContentVersion = null
    );
}
