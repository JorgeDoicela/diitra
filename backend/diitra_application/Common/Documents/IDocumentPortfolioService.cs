using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Diitra.Application.Common.Documents
{
    public sealed record TemplateCatalogItemDto(
        string Code,
        string Name,
        string? Description,
        string ScopeType,
        string Cardinality,
        int Version,
        bool RequiresSignature,
        bool HasInheritance,
        string? SourceTemplateCode
    );

    public sealed record PortfolioDocumentSummaryDto(
        string Uuid,
        string TemplateCode,
        string TemplateName,
        string ScopeType,
        string Cardinality,
        int SequenceNumber,
        string? Title,
        string WorkflowState,
        int State,
        int ContentVersion,
        int FirmasCompletadas,
        int FirmasRequeridas,
        bool HasParentUpdate,
        string? ParentTemplateCode,
        string? ParentInstanceUuid,
        DateTime UpdatedAt,
        DateTime? ApprovedAt
    );

    public sealed record EntityPortfolioDto(
        string EntityUuid,
        string EntityType,
        string ScopeType,
        IReadOnlyList<TemplateCatalogItemDto> PlantillasDisponibles,
        IReadOnlyList<PortfolioDocumentSummaryDto> Documentos
    );

    public sealed record CreatePortfolioInstanceRequest(
        string TemplateCode,
        string EntityUuid,
        string? EntityType = "Proyecto",
        string? Title = null,
        bool InheritFromParent = true
    );

    public sealed record CreatePortfolioInstanceResult(
        bool Success,
        string? Error = null,
        PortfolioDocumentSummaryDto? Document = null,
        bool InheritedFromParent = false,
        string? ParentInstanceUuid = null
    );

    public interface IDocumentPortfolioService
    {
        Task<EntityPortfolioDto> GetPortfolioAsync(
            string entityUuid,
            string? scopeType = null,
            string entityType = "Proyecto",
            CancellationToken ct = default);

        Task<CreatePortfolioInstanceResult> CreateInstanceAsync(
            CreatePortfolioInstanceRequest request,
            string createdBy,
            CancellationToken ct = default);
    }
}
