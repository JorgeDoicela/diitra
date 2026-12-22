using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace diitra_application.Research
{
    public interface IInstitutionalCodeService
    {
        Task<InstitutionalCodeConfigDto> GetConfigurationAsync(CancellationToken ct = default);
        Task<InstitutionalCodeConfigDto> SaveConfigurationAsync(UpdateInstitutionalCodeConfigRequest request, string updatedBy, CancellationToken ct = default);
        Task<string> GenerateNextProjectCodeAsync(string? modalidad, string? templateCode, string? idPeriodo, string? periodoDetalle, CancellationToken ct = default);
    }

    public class InstitutionalCodeConfigDto
    {
        public string Pattern { get; set; } = "{EJE}-{DOC}-{PERIODO}-{SEQ:2}";
        public string ResearchPrefix { get; set; } = "INV";
        public string InnovationPrefix { get; set; } = "INN";
        public List<DocumentCodePrefixItemDto> Documents { get; set; } = new();
        public List<PeriodCodeOverrideItemDto> Periods { get; set; } = new();
    }

    public class DocumentCodePrefixItemDto
    {
        public string TemplateCode { get; set; } = string.Empty;
        public string TemplateName { get; set; } = string.Empty;
        public string CodePrefix { get; set; } = string.Empty;
    }

    public class PeriodCodeOverrideItemDto
    {
        public string IdPeriodo { get; set; } = string.Empty;
        public string Detalle { get; set; } = string.Empty;
        public string AutoCode { get; set; } = string.Empty;
        public string? CustomCode { get; set; }
        public string EffectiveCode { get; set; } = string.Empty;
        public bool Activo { get; set; }
    }

    public class UpdateInstitutionalCodeConfigRequest
    {
        public string? Pattern { get; set; }
        public string? ResearchPrefix { get; set; }
        public string? InnovationPrefix { get; set; }
        public List<UpdateDocumentPrefixItem>? Documents { get; set; }
        public List<UpdatePeriodOverrideItem>? Periods { get; set; }
    }

    public class UpdateDocumentPrefixItem
    {
        public string TemplateCode { get; set; } = string.Empty;
        public string? CodePrefix { get; set; }
    }

    public class UpdatePeriodOverrideItem
    {
        public string IdPeriodo { get; set; } = string.Empty;
        public string? CustomCode { get; set; }
    }
}
