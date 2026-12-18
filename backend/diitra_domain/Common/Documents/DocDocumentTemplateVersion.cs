using System;
using diitra_domain.Common.MultiSystem;

namespace Diitra.Domain.Common.Documents
{
    /// <summary>
    /// Historial inmutable de versiones publicadas de una plantilla documental.
    /// Garantiza fidelidad forense de documentos históricos aunque la plantilla maestra evolucione.
    /// Mapeado a: doc_document_template_versions.
    /// </summary>
    public class DocDocumentTemplateVersion : ISystemScopedEntity
    {
        public int Id { get; private set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;
        public int TemplateId { get; private set; }
        public string TemplateCode { get; private set; } = string.Empty;
        public int Version { get; private set; }
        public string HtmlContent { get; private set; } = string.Empty;
        public string? CustomCss { get; private set; }
        public string? CollaborativeFieldsJson { get; private set; }
        public string? ThemeConfigJson { get; private set; }
        public string? WorkflowConfigJson { get; private set; }
        public string? SignaturePolicyJson { get; private set; }
        public string? CreatedBy { get; private set; }
        public DateTime CreatedAt { get; private set; } = DateTime.UtcNow;

        protected DocDocumentTemplateVersion() { }

        public static DocDocumentTemplateVersion FromTemplate(DocumentTemplate template, string? createdBy = null)
        {
            return new DocDocumentTemplateVersion
            {
                IdSistema = template.IdSistema,
                TemplateId = template.Id,
                TemplateCode = template.Code,
                Version = template.Version,
                HtmlContent = template.HtmlContent,
                CustomCss = template.CustomCss,
                CollaborativeFieldsJson = template.CollaborativeFieldsJson,
                ThemeConfigJson = template.ThemeConfigJson,
                WorkflowConfigJson = template.WorkflowConfigJson,
                SignaturePolicyJson = template.SignaturePolicyJson,
                CreatedBy = createdBy ?? template.UpdatedBy ?? "system",
                CreatedAt = DateTime.UtcNow
            };
        }
    }
}
