using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using diitra_application.Security;

namespace diitra_infrastructure.Security;

public class PermissionHandler : AuthorizationHandler<PermissionRequirement>
{
    private readonly IRbacService _rbacService;

    public PermissionHandler(IRbacService rbacService)
    {
        _rbacService = rbacService;
    }

    protected override async Task HandleRequirementAsync(AuthorizationHandlerContext context, PermissionRequirement requirement)
    {
        if (context.User?.Identity?.IsAuthenticated != true) return;

        // Priorizar NameIdentifier / sub (contienen IdSigafi/cédula); ClaimTypes.Name contiene el nombre completo.
        var idSigafi = context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                    ?? context.User.FindFirst("sub")?.Value;

        if (string.IsNullOrWhiteSpace(idSigafi)) return;

        if (await _rbacService.HasPermissionAsync(idSigafi, requirement.Permission))
        {
            context.Succeed(requirement);
        }
    }
}
