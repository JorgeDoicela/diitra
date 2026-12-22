using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace diitra_api.Controllers
{
    public partial class DocumentInstancesController
    {
        [HttpGet("portfolio/{entityUuid}")]
        public async Task<IActionResult> GetEntityPortfolio(
            string entityUuid,
            [FromQuery] string? scopeType = null,
            [FromQuery] string entityType = "Proyecto",
            CancellationToken ct = default)
        {
            var portfolioService = HttpContext.RequestServices.GetRequiredService<IDocumentPortfolioService>();
            var portfolio = await portfolioService.GetPortfolioAsync(entityUuid, scopeType, entityType, ct);
            return Ok(portfolio);
        }

        [HttpPost("portfolio")]
        public async Task<IActionResult> CreatePortfolioInstance(
            [FromBody] CreatePortfolioInstanceRequest request,
            CancellationToken ct = default)
        {
            var portfolioService = HttpContext.RequestServices.GetRequiredService<IDocumentPortfolioService>();
            var createdBy = User.Identity?.Name ?? "sistema";
            var result = await portfolioService.CreateInstanceAsync(request, createdBy, ct);
            if (!result.Success) return BadRequest(result);
            return Ok(result);
        }
    }
}
