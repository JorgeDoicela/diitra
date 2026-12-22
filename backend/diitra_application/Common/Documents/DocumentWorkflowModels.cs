using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace Diitra.Application.Common.Documents
{
    public sealed class WorkflowConfigModel
    {
        [JsonPropertyName("initialState")]
        public string InitialState { get; set; } = "Borrador";

        [JsonPropertyName("stages")]
        public List<string> Stages { get; set; } = new() { "Borrador", "EnRevision", "Observado", "Aprobado" };

        [JsonPropertyName("transitions")]
        public List<WorkflowTransitionRule> Transitions { get; set; } = new();
    }

    public sealed class WorkflowTransitionRule
    {
        [JsonPropertyName("from")]
        public string From { get; set; } = string.Empty;

        [JsonPropertyName("to")]
        public string To { get; set; } = string.Empty;

        [JsonPropertyName("action")]
        public string Action { get; set; } = string.Empty;

        [JsonPropertyName("label")]
        public string Label { get; set; } = string.Empty;

        [JsonPropertyName("allowedRoles")]
        public List<string> AllowedRoles { get; set; } = new();

        [JsonPropertyName("requiresMotivo")]
        public bool RequiresMotivo { get; set; } = false;

        [JsonPropertyName("marksApproved")]
        public bool MarksApproved { get; set; } = false;

        [JsonPropertyName("mappedDocumentState")]
        public int? MappedDocumentState { get; set; }
    }

    public sealed class SignaturePolicyModel
    {
        [JsonPropertyName("requiredSlots")]
        public List<SignatureSlotPolicy> RequiredSlots { get; set; } = new();

        [JsonPropertyName("autoTransitionOnAllSigned")]
        public string? AutoTransitionOnAllSigned { get; set; }
    }

    public sealed class SignatureSlotPolicy
    {
        [JsonPropertyName("roleCode")]
        public string RoleCode { get; set; } = string.Empty;

        [JsonPropertyName("label")]
        public string Label { get; set; } = string.Empty;

        [JsonPropertyName("order")]
        public int Order { get; set; } = 1;

        [JsonPropertyName("allowedAppRoles")]
        public List<string> AllowedAppRoles { get; set; } = new();
    }

    public sealed record WorkflowTransitionOptionDto(
        string Action,
        string Label,
        string TargetState,
        bool RequiresMotivo
    );

    public sealed record DocumentCapabilitiesDto(
        string InstanceUuid,
        string TemplateCode,
        string WorkflowState,
        int DocumentState,
        bool CanEdit,
        bool CanSign,
        string SuggestedSignerRole,
        int FirmasCompletadas,
        int FirmasRequeridas,
        int PendingObservationsCount,
        IReadOnlyList<WorkflowTransitionOptionDto> AvailableTransitions
    );

    public sealed record TransitionWorkflowRequest(
        string TargetState,
        string? Motivo = null,
        string? EtapaWorkflow = null
    );

    public sealed record TransitionWorkflowResult(
        bool Success,
        string? Error = null,
        string? PreviousState = null,
        string? NewState = null
    );

    public sealed record DocumentObservacionDto(
        int IdObservacion,
        string Uuid,
        string InstanceUuid,
        string Seccion,
        string Descripcion,
        string Estado,
        int? IdUsuarioAutor,
        string? RolAutor,
        string? RespuestaDocente,
        DateTime FechaCreacion,
        DateTime? FechaSubsanacion
    );

    public sealed record CreateObservacionRequest(
        string Seccion,
        string Descripcion,
        string? RolAutor = null
    );

    public sealed record SubsanarObservacionRequest(
        string? RespuestaDocente
    );

    public sealed record DocumentTrazabilidadDto(
        int IdTrazabilidad,
        string InstanceUuid,
        string? EstadoAnterior,
        string EstadoNuevo,
        string? EtapaWorkflow,
        string? Motivo,
        int? IdUsuario,
        string? RolUsuario,
        string? HashIntegridadSha256,
        DateTime FechaTransicion
    );
}
