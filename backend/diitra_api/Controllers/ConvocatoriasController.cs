using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;
using diitra_application.Research;
using diitra_application.Research.Dtos;

namespace diitra_api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ConvocatoriasController : ControllerBase
{
    private readonly IConvocatoriaService _convocatoriaService;

    public ConvocatoriasController(IConvocatoriaService convocatoriaService)
    {
        _convocatoriaService = convocatoriaService;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var result = await _convocatoriaService.GetAllAsync();
        return Ok(result);
    }

    [HttpGet("{uuid}")]
    public async Task<IActionResult> GetByUuid(string uuid)
    {
        var result = await _convocatoriaService.GetByUuidAsync(uuid);
        if (result == null) return NotFound();
        return Ok(result);
    }

    [HttpGet("periodos")]
    public async Task<IActionResult> GetPeriods()
    {
        var result = await _convocatoriaService.GetActivePeriodsAsync();
        return Ok(result);
    }

    [HttpGet("catalogos/tipos")]
    public async Task<IActionResult> GetCatalogosTipos()
    {
        var result = await _convocatoriaService.GetCatalogosTiposAsync();
        return Ok(result);
    }

    [HttpPost("catalogos/tipos")]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> CreateCatalogoTipo([FromBody] CreateTipoConvocatoriaDto dto)
    {
        try
        {
            var created = await _convocatoriaService.CreateCatalogoTipoAsync(dto);
            return Created($"/api/Convocatorias/catalogos/tipos/{created.Id}", created);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("catalogos/tipos/{id:int}")]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> UpdateCatalogoTipo(int id, [FromBody] CreateTipoConvocatoriaDto dto)
    {
        try
        {
            var updated = await _convocatoriaService.UpdateCatalogoTipoAsync(id, dto);
            if (updated == null) return NotFound();
            return Ok(updated);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("catalogos/tipos/{id:int}")]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> DeleteCatalogoTipo(int id)
    {
        try
        {
            var deleted = await _convocatoriaService.DeleteCatalogoTipoAsync(id);
            if (!deleted) return NotFound();
            return Ok(new { message = "Tipo de convocatoria eliminado" });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("catalogos/rubricas")]
    public async Task<IActionResult> GetCatalogosRubricas()
    {
        var result = await _convocatoriaService.GetCatalogosRubricasAsync();
        return Ok(result);
    }

    [HttpGet("catalogos/lineas")]
    public async Task<IActionResult> GetCatalogosLineas()
    {
        var result = await _convocatoriaService.GetCatalogosLineasAsync();
        return Ok(result);
    }

    [HttpPost]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> Create([FromBody] CreateConvocatoriaDto dto)
    {
        try
        {
            var uuid = await _convocatoriaService.CreateAsync(dto);
            return CreatedAtAction(nameof(GetByUuid), new { uuid }, new { uuid });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("{uuid}")]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> Update(string uuid, [FromBody] CreateConvocatoriaDto dto)
    {
        try
        {
            var result = await _convocatoriaService.UpdateAsync(uuid, dto);
            if (!result) return NotFound();
            return Ok(new { message = "Convocatoria actualizada" });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPatch("{uuid}/status")]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> ChangeStatus(string uuid, [FromQuery] string status)
    {
        try
        {
            var result = await _convocatoriaService.ChangeStatusAsync(uuid, status);
            if (!result) return NotFound();
            return Ok(new { message = $"Estado actualizado a {status}" });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("{uuid}/publish")]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> Publish(string uuid, [FromBody] PublishConvocatoriaRequest request)
    {
        try
        {
            var result = await _convocatoriaService.PublishWithAudienceAsync(uuid, request);
            if (!result) return NotFound();
            return Ok(new { message = "Convocatoria publicada y comunicados despachados con éxito." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{uuid}")]
    [Authorize(Roles = diitra_domain.Identity.Enums.RbacRoles.AdminRoles)]
    public async Task<IActionResult> Delete(string uuid)
    {
        try
        {
            var userIdRef = User.FindFirstValue(ClaimTypes.NameIdentifier);
            var result = await _convocatoriaService.DeleteAsync(uuid, userIdRef);
            if (!result) return NotFound();
            return Ok(new { message = "Convocatoria enviada a la papelera" });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
