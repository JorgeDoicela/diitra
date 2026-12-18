using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace diitra_api.Controllers
{
    public partial class DocumentInstancesController
    {
        private (int? IdUsuario, IReadOnlyCollection<string> Roles) ExtractActorContext()
        {
            int? idUsuario = null;
            var idClaim = User.FindFirst("id_usuario")?.Value
                          ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                          ?? User.FindFirst("sub")?.Value;
            if (int.TryParse(idClaim, out var parsed))
                idUsuario = parsed;

            var roles = User.FindAll(ClaimTypes.Role)
                .Select(c => c.Value)
                .Concat(User.FindAll("role").Select(c => c.Value))
                .Where(r => !string.IsNullOrWhiteSpace(r))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (User.FindFirst("es_admin")?.Value == "true" && !roles.Contains("ADMIN", StringComparer.OrdinalIgnoreCase))
            {
                roles.Add("ADMIN");
            }

            return (idUsuario, roles);
        }

        [HttpGet("{uuid}/capabilities")]
        public async Task<IActionResult> GetCapabilities(string uuid, CancellationToken ct)
        {
            var workflowService = HttpContext.RequestServices.GetRequiredService<IDocumentWorkflowService>();
            var (idUsuario, roles) = ExtractActorContext();
            var caps = await workflowService.GetCapabilitiesAsync(uuid, idUsuario, roles, ct);
            if (caps == null) return NotFound(new { message = "Instancia documental no encontrada." });
            return Ok(caps);
        }

        [HttpPost("{uuid}/transition")]
        public async Task<IActionResult> TransitionWorkflowState(
            string uuid,
            [FromBody] TransitionWorkflowRequest request,
            CancellationToken ct)
        {
            var workflowService = HttpContext.RequestServices.GetRequiredService<IDocumentWorkflowService>();
            var (idUsuario, roles) = ExtractActorContext();
            var result = await workflowService.TransitionStateAsync(uuid, request, idUsuario, roles, ct);
            if (!result.Success) return BadRequest(result);
            return Ok(result);
        }

        [HttpGet("{uuid}/observaciones")]
        public async Task<IActionResult> GetObservaciones(string uuid, CancellationToken ct)
        {
            var workflowService = HttpContext.RequestServices.GetRequiredService<IDocumentWorkflowService>();
            var items = await workflowService.GetObservacionesAsync(uuid, ct);
            return Ok(items);
        }

        [HttpPost("{uuid}/observaciones")]
        public async Task<IActionResult> AddObservacion(
            string uuid,
            [FromBody] CreateObservacionRequest request,
            CancellationToken ct)
        {
            var workflowService = HttpContext.RequestServices.GetRequiredService<IDocumentWorkflowService>();
            var (idUsuario, roles) = ExtractActorContext();
            var created = await workflowService.AddObservacionAsync(uuid, request, idUsuario, roles, ct);
            if (created == null) return BadRequest(new { message = "No se pudo registrar la observación." });
            return Ok(created);
        }

        [HttpPatch("{uuid}/observaciones/{obsUuid}/subsanar")]
        public async Task<IActionResult> SubsanarObservacion(
            string uuid,
            string obsUuid,
            [FromBody] SubsanarObservacionRequest request,
            CancellationToken ct)
        {
            var workflowService = HttpContext.RequestServices.GetRequiredService<IDocumentWorkflowService>();
            var ok = await workflowService.SubsanarObservacionAsync(uuid, obsUuid, request, ct);
            if (!ok) return NotFound(new { message = "Observación no encontrada." });
            return Ok(new { success = true });
        }

        [HttpPatch("{uuid}/observaciones/{obsUuid}/aprobar")]
        public async Task<IActionResult> AprobarObservacion(
            string uuid,
            string obsUuid,
            CancellationToken ct)
        {
            var workflowService = HttpContext.RequestServices.GetRequiredService<IDocumentWorkflowService>();
            var ok = await workflowService.AprobarObservacionAsync(uuid, obsUuid, ct);
            if (!ok) return NotFound(new { message = "Observación no encontrada." });
            return Ok(new { success = true });
        }

        [HttpGet("{uuid}/trazabilidad")]
        public async Task<IActionResult> GetTrazabilidad(string uuid, CancellationToken ct)
        {
            var workflowService = HttpContext.RequestServices.GetRequiredService<IDocumentWorkflowService>();
            var items = await workflowService.GetTrazabilidadAsync(uuid, ct);
            return Ok(items);
        }

        [HttpPost("{uuid}/sync-parent")]
        public async Task<IActionResult> SyncFromParent(
            string uuid,
            [FromQuery] bool overwriteExisting = false,
            CancellationToken ct = default)
        {
            var result = await _instanceService.SyncFromParentAsync(uuid, overwriteExisting, ct);
            if (!result.Success) return BadRequest(result);
            return Ok(result);
        }
    }
}
