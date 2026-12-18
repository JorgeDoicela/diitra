using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Diitra.Application.Common.Documents
{
    /// <summary>
    /// Motor declarativo de ciclo de vida documental agnóstico para cualquier plantilla de DIITRA.
    /// Gestiona capacidades, transiciones de estado, observaciones y trazabilidad por instance_uuid.
    /// </summary>
    public interface IDocumentWorkflowService
    {
        Task<DocumentCapabilitiesDto?> GetCapabilitiesAsync(
            string instanceUuid,
            int? idUsuario,
            IReadOnlyCollection<string> roles,
            CancellationToken ct = default);

        Task<TransitionWorkflowResult> TransitionStateAsync(
            string instanceUuid,
            TransitionWorkflowRequest request,
            int? idUsuario,
            IReadOnlyCollection<string> roles,
            CancellationToken ct = default);

        Task<IReadOnlyList<DocumentObservacionDto>> GetObservacionesAsync(
            string instanceUuid,
            CancellationToken ct = default);

        Task<DocumentObservacionDto?> AddObservacionAsync(
            string instanceUuid,
            CreateObservacionRequest request,
            int? idUsuario,
            IReadOnlyCollection<string> roles,
            CancellationToken ct = default);

        Task<bool> SubsanarObservacionAsync(
            string instanceUuid,
            string observacionUuid,
            SubsanarObservacionRequest request,
            CancellationToken ct = default);

        Task<bool> AprobarObservacionAsync(
            string instanceUuid,
            string observacionUuid,
            CancellationToken ct = default);

        Task<IReadOnlyList<DocumentTrazabilidadDto>> GetTrazabilidadAsync(
            string instanceUuid,
            CancellationToken ct = default);
    }
}
