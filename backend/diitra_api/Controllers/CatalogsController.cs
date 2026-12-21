using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using diitra_application.Common.Academic;
using diitra_application.Research;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using diitra_domain.Identity.Entities;
using System.Security.Claims;

namespace diitra_api.Controllers
{
    [ApiController]
    [Route("api/catalogs")]
    public class CatalogsController : ControllerBase
    {
        private readonly DiitraContext _context;
        private readonly IAcademicPeriodService _academicPeriodService;
        private readonly IInstitutionalCodeService _institutionalCodeService;

        public CatalogsController(
            DiitraContext context,
            IAcademicPeriodService academicPeriodService,
            IInstitutionalCodeService? institutionalCodeService = null)
        {
            _context = context;
            _academicPeriodService = academicPeriodService;
            _institutionalCodeService = institutionalCodeService ?? new InstitutionalCodeService(context, academicPeriodService);
        }

        [HttpGet("tipo-producto")]
        public async Task<IActionResult> GetTiposProducto()
        {
            var data = await _context.InvCatTipoProductos
                .AsNoTracking()
                .OrderByDescending(t => t.Activo)
                .ThenBy(t => t.Nombre)
                .ToListAsync();
            return Ok(data);
        }

        [HttpPost("tipo-producto")]
        public async Task<IActionResult> CreateTipoProducto([FromBody] InvCatTipoProducto model)
        {
            if (string.IsNullOrEmpty(model.Nombre)) return BadRequest("Nombre requerido");
            if (string.IsNullOrEmpty(model.Categoria)) return BadRequest("Categoría requerida");
            model.Uuid = System.Guid.NewGuid().ToString();
            model.Activo = true;
            _context.InvCatTipoProductos.Add(model);
            await _context.SaveChangesAsync();
            return Created($"/api/catalogs/tipo-producto/{model.Uuid}", model);
        }

        [HttpPut("tipo-producto/{uuid}")]
        public async Task<IActionResult> UpdateTipoProducto(string uuid, [FromBody] InvCatTipoProducto model)
        {
            var existing = await _context.InvCatTipoProductos.FirstOrDefaultAsync(t => t.Uuid == uuid);
            if (existing == null) return NotFound();

            existing.Nombre = model.Nombre;
            existing.Categoria = model.Categoria;
            existing.RequiereRegistro = model.RequiereRegistro;
            existing.Activo = model.Activo;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpDelete("tipo-producto/{uuid}")]
        public async Task<IActionResult> ToggleTipoProducto(string uuid)
        {
            var existing = await _context.InvCatTipoProductos.FirstOrDefaultAsync(t => t.Uuid == uuid);
            if (existing == null) return NotFound();

            existing.Activo = !(existing.Activo ?? true);
            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpGet("tipo-evidencia")]
        public async Task<IActionResult> GetTiposEvidencia()
        {
            var data = await _context.InvCatTipoEvidencias
                .AsNoTracking()
                .Where(t => t.Activo == true)
                .OrderBy(t => t.Nombre)
                .ToListAsync();
            return Ok(data);
        }

        [HttpGet("entidades-externas")]
        public async Task<IActionResult> GetEntidadesExternas()
        {
            var data = await _context.InvEntidadesExternas
                .AsNoTracking()
                .Where(e => e.Activo == true)
                .OrderBy(e => e.RazonSocial)
                .ToListAsync();
            return Ok(data);
        }

        [HttpGet("config-indicadores")]
        public async Task<IActionResult> GetConfigIndicadores()
        {
            var data = await _context.InvConfigIndicadores
                .AsNoTracking()
                .OrderByDescending(i => i.Activo)
                .ThenBy(i => i.CodigoIndicador)
                .ToListAsync();
            return Ok(data);
        }

        [HttpPost("config-indicadores")]
        public async Task<IActionResult> CreateConfigIndicador([FromBody] InvConfigIndicador model)
        {
            if (string.IsNullOrEmpty(model.CodigoIndicador)) return BadRequest("Código de indicador requerido");
            if (string.IsNullOrEmpty(model.NombreIndicador)) return BadRequest("Nombre de indicador requerido");
            model.Activo = true;
            _context.InvConfigIndicadores.Add(model);
            await _context.SaveChangesAsync();
            return Created($"/api/catalogs/config-indicadores/{model.IdConfig}", model);
        }

        [HttpPut("config-indicadores/{id}")]
        public async Task<IActionResult> UpdateConfigIndicador(int id, [FromBody] InvConfigIndicador model)
        {
            var existing = await _context.InvConfigIndicadores.FirstOrDefaultAsync(i => i.IdConfig == id);
            if (existing == null) return NotFound();

            existing.CodigoIndicador = model.CodigoIndicador;
            existing.NombreIndicador = model.NombreIndicador;
            existing.Descripcion = model.Descripcion;
            existing.TipoDato = model.TipoDato;
            existing.ValorReferencia = model.ValorReferencia;
            existing.AñoNormativa = model.AñoNormativa;
            existing.UmbralCumplido = model.UmbralCumplido;
            existing.UmbralEnProceso = model.UmbralEnProceso;
            existing.Activo = model.Activo;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpDelete("config-indicadores/{id}")]
        public async Task<IActionResult> ToggleConfigIndicador(int id)
        {
            var existing = await _context.InvConfigIndicadores.FirstOrDefaultAsync(i => i.IdConfig == id);
            if (existing == null) return NotFound();

            existing.Activo = !(existing.Activo ?? true);
            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpGet("config-general")]
        public async Task<IActionResult> GetConfigGeneral([FromQuery] string? prefix = null)
        {
            var query = _context.InvConfigsGenerales.AsNoTracking().AsQueryable();
            if (!string.IsNullOrEmpty(prefix))
            {
                query = query.Where(c => c.Clave.StartsWith(prefix));
            }
            var data = await query.ToListAsync();
            return Ok(data);
        }

        [HttpGet("dominios")]
        public async Task<IActionResult> GetDominios()
        {
            var data = await _context.InvDominios
                .AsNoTracking()
                .OrderByDescending(d => d.Activo)
                .ThenBy(d => d.Nombre)
                .ToListAsync();
            return Ok(data);
        }

        [HttpPost("dominios")]
        public async Task<IActionResult> CreateDominio([FromBody] InvDominio model)
        {
            if (string.IsNullOrEmpty(model.Nombre)) return BadRequest("Nombre requerido");
            model.Uuid = System.Guid.NewGuid().ToString();
            model.FechaRegistro = DateTime.Now;
            model.Activo = true;
            _context.InvDominios.Add(model);
            await _context.SaveChangesAsync();
            return Created($"/api/catalogs/dominios/{model.Uuid}", model);
        }

        [HttpPut("dominios/{uuid}")]
        public async Task<IActionResult> UpdateDominio(string uuid, [FromBody] InvDominio model)
        {
            var existing = await _context.InvDominios.FirstOrDefaultAsync(d => d.Uuid == uuid);
            if (existing == null) return NotFound();

            existing.Nombre = model.Nombre;
            existing.Activo = model.Activo;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpDelete("dominios/{uuid}")]
        public async Task<IActionResult> ToggleDominio(string uuid)
        {
            var existing = await _context.InvDominios.FirstOrDefaultAsync(d => d.Uuid == uuid);
            if (existing == null) return NotFound();

            existing.Activo = !(existing.Activo ?? true);
            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpGet("carreras")]
        public async Task<IActionResult> GetCarreras()
        {
            var data = await _context.Carreras
                .AsNoTracking()
                .OrderBy(c => c.Carrera1)
                .ToListAsync();
            return Ok(data);
        }

        [HttpGet("niveles")]
        public async Task<IActionResult> GetNiveles([FromQuery] int? idCarrera = null)
        {
            var query = _context.Cursos.AsNoTracking().Where(c => !string.IsNullOrEmpty(c.Nivel));
            if (idCarrera.HasValue && idCarrera.Value > 0)
            {
                query = query.Where(c => c.IdCarrera == idCarrera.Value);
            }
            var data = await query
                .Select(c => new { c.Nivel, c.Jerarquia, c.Orden })
                .Distinct()
                .OrderBy(c => c.Jerarquia ?? c.Orden ?? 99)
                .ThenBy(c => c.Nivel)
                .Select(c => c.Nivel)
                .Distinct()
                .ToListAsync();
            return Ok(data);
        }

        /// <summary>
        /// Devuelve las carreras vinculadas al usuario autenticado en el periodo académico activo.
        /// </summary>
        [HttpGet("mi-carrera")]
        [Authorize]
        public async Task<IActionResult> GetMiCarrera()
        {
            var idReferencia = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;
            if (string.IsNullOrWhiteSpace(idReferencia))
                return Unauthorized();

            var dbUser = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.IdSigafi.Trim() == idReferencia.Trim());
            if (dbUser == null)
                return NotFound(new { message = "Usuario no encontrado." });

            var currentPeriodId = await _academicPeriodService.GetActivePeriodIdAsync();

            if (dbUser.TablaSigafi == "profesor")
            {
                var profCareersQuery = _context.ProfesoresCarrerasPeriodos
                    .AsNoTracking()
                    .Include(pc => pc.IdCarreraNavigation)
                    .Where(pc => pc.IdProfesor.Trim() == idReferencia.Trim()
                                 && pc.EsActivo == 1
                                 && pc.IdCarreraNavigation != null);

                if (!string.IsNullOrEmpty(currentPeriodId))
                    profCareersQuery = profCareersQuery.Where(pc => pc.IdPeriodo == currentPeriodId);

                var careers = await profCareersQuery
                    .Select(pc => pc.IdCarreraNavigation!)
                    .Distinct()
                    .OrderBy(c => c.Carrera1)
                    .ToListAsync();

                return Ok(careers);
            }

            return Ok(Array.Empty<Carrera>());
        }

        // --- CRUD Líneas de Investigación ---
        [HttpGet("lineas-investigacion")]
        public async Task<IActionResult> GetLineasInvestigacion()
        {
            var data = await _context.InvLineasInvestigacion
                .AsNoTracking()
                .OrderBy(l => l.NombreLinea)
                .ToListAsync();
            return Ok(data);
        }

        [HttpGet("sublineas-investigacion")]
        public async Task<IActionResult> GetSublineasInvestigacion()
        {
            var data = await _context.InvSublineas
                .AsNoTracking()
                .Where(s => s.Activo == true)
                .OrderBy(s => s.Nombre)
                .ToListAsync();
            return Ok(data);
        }

        [HttpPost("lineas-investigacion")]
        public async Task<IActionResult> CreateLineaInvestigacion([FromBody] InvLineaInvestigacion model)
        {
            if (string.IsNullOrEmpty(model.NombreLinea)) return BadRequest("Nombre de línea requerido");
            model.Uuid = System.Guid.NewGuid().ToString();
            model.FechaRegistro = DateTime.Now;
            model.Activo = true;
            if (string.IsNullOrEmpty(model.CodigoLinea))
            {
                model.CodigoLinea = "LIN-" + System.Guid.NewGuid().ToString().Substring(0, 8).ToUpper();
            }

            _context.InvLineasInvestigacion.Add(model);
            await _context.SaveChangesAsync();
            return Created($"/api/catalogs/lineas-investigacion/{model.Uuid}", model);
        }

        [HttpPut("lineas-investigacion/{uuid}")]
        public async Task<IActionResult> UpdateLineaInvestigacion(string uuid, [FromBody] InvLineaInvestigacion model)
        {
            var existing = await _context.InvLineasInvestigacion.FirstOrDefaultAsync(l => l.Uuid == uuid);
            if (existing == null) return NotFound();

            existing.NombreLinea = model.NombreLinea;
            existing.CodigoLinea = model.CodigoLinea;
            existing.Descripcion = model.Descripcion;
            existing.Activo = model.Activo;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpDelete("lineas-investigacion/{uuid}")]
        public async Task<IActionResult> ToggleLineaInvestigacion(string uuid)
        {
            var existing = await _context.InvLineasInvestigacion.FirstOrDefaultAsync(l => l.Uuid == uuid);
            if (existing == null) return NotFound();

            existing.Activo = !(existing.Activo ?? true);
            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        // --- Periodos Académicos (Solo Lectura — sincronizado desde SIGAFI) ---
        [HttpGet("periodos")]
        public async Task<IActionResult> GetPeriodos(
            [FromQuery] int? limit = null,
            [FromQuery] bool includeAll = false,
            CancellationToken ct = default)
        {
            var data = await _academicPeriodService.GetVisiblePeriodsAsync(limit, includeAll, ct);
            return Ok(data);
        }

        [HttpGet("periodos/activo")]
        public async Task<IActionResult> GetPeriodoActivo(CancellationToken ct = default)
        {
            var active = await _academicPeriodService.GetActivePeriodAsync(ct);
            if (active == null) return NotFound(new { message = "No se encontró un periodo académico activo." });
            return Ok(active);
        }

        [HttpGet("workflow/estados")]
        [AllowAnonymous]
        public async Task<IActionResult> GetEstadosConfig()
        {
            var estados = await _context.InvConfigWorkflows
                .AsNoTracking()
                .Where(w => w.Activo)
                .Select(w => new {
                    estado = w.EstadoDestino,
                    etiqueta = w.EtiquetaUi ?? w.EstadoDestino,
                    color = w.ColorHex ?? "#94A3B8",
                    esFinal = w.EsEstadoFinal,
                    permiteInformes = w.PermiteInformesAvance,
                    permiteEgresos = w.PermiteRegistroEgresos
                })
                .Distinct()
                .ToListAsync();
            return Ok(estados);
        }

        // --- Programas de Investigación ---
        [HttpGet("programas")]
        public async Task<IActionResult> GetProgramas()
        {
            var data = await _context.InvProgramas
                .AsNoTracking()
                .Where(p => p.Activo == true)
                .OrderBy(p => p.Nombre)
                .Select(p => new { p.IdPrograma, p.Uuid, p.Nombre, p.Activo })
                .ToListAsync();
            return Ok(data);
        }

        [HttpPost("programas")]
        public async Task<IActionResult> CreatePrograma([FromBody] InvPrograma model)
        {
            if (string.IsNullOrWhiteSpace(model.Nombre)) return BadRequest("Nombre requerido");
            model.Uuid = Guid.NewGuid().ToString();
            model.FechaRegistro = DateTime.Now;
            model.Activo = true;
            _context.InvProgramas.Add(model);
            await _context.SaveChangesAsync();
            return Created($"/api/catalogs/programas/{model.Uuid}", model);
        }

        // --- Objetivos de Desarrollo Sostenible (ODS) ---
        [HttpGet("ods")]
        public async Task<IActionResult> GetOds()
        {
            var data = await _context.InvOds
                .AsNoTracking()
                .OrderBy(o => o.NumeroOds)
                .Select(o => new {
                    idOds = o.IdOds,
                    numeroOds = o.NumeroOds,
                    titulo = o.Titulo,
                    eje = o.Eje
                })
                .ToListAsync();
            return Ok(data);
        }

        // --- Tipos de Investigación ---
        [HttpGet("tipos-investigacion")]
        [AllowAnonymous]
        public async Task<IActionResult> GetTiposInvestigacion()
        {
            var data = await _context.InvTiposInvestigacion
                .AsNoTracking()
                .Where(t => t.Activo == true || t.Activo == null)
                .OrderBy(t => t.IdTipo)
                .Select(t => new {
                    idTipo = t.IdTipo,
                    uuid = t.Uuid,
                    nombre = t.Nombre,
                    idTipoPadre = t.IdTipoPadre,
                    activo = t.Activo
                })
                .ToListAsync();

            return Ok(data);
        }

        [HttpPost("tipos-investigacion")]
        public async Task<IActionResult> CreateTipoInvestigacion([FromBody] TipoInvestigacionDto model)
        {
            if (string.IsNullOrWhiteSpace(model.Nombre)) return BadRequest("El nombre del tipo de investigación es requerido");
            var entity = new InvTipoInvestigacion
            {
                Uuid = Guid.NewGuid().ToString(),
                Nombre = model.Nombre.Trim(),
                IdTipoPadre = model.IdTipoPadre,
                Activo = model.Activo ?? true
            };
            _context.InvTiposInvestigacion.Add(entity);
            await _context.SaveChangesAsync();
            return Created($"/api/catalogs/tipos-investigacion/{entity.Uuid}", entity);
        }

        [HttpPut("tipos-investigacion/{uuid}")]
        public async Task<IActionResult> UpdateTipoInvestigacion(string uuid, [FromBody] TipoInvestigacionDto model)
        {
            var existing = await _context.InvTiposInvestigacion.FirstOrDefaultAsync(t => t.Uuid == uuid);
            if (existing == null) return NotFound();

            if (!string.IsNullOrWhiteSpace(model.Nombre))
            {
                existing.Nombre = model.Nombre.Trim();
            }
            if (model.IdTipoPadre.HasValue)
            {
                existing.IdTipoPadre = model.IdTipoPadre;
            }
            if (model.Activo.HasValue)
            {
                existing.Activo = model.Activo;
            }

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpDelete("tipos-investigacion/{uuid}")]
        public async Task<IActionResult> ToggleTipoInvestigacion(string uuid)
        {
            var existing = await _context.InvTiposInvestigacion.FirstOrDefaultAsync(t => t.Uuid == uuid);
            if (existing == null) return NotFound();

            existing.Activo = !(existing.Activo ?? true);
            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [HttpGet("roles")]
        public async Task<IActionResult> GetRoles([FromQuery] string? ambito, [FromQuery] string? tipoPersona, [FromQuery] bool? soloActivos = true)
        {
            var query = _context.InvCatRoles.AsNoTracking().AsQueryable();

            if (soloActivos ?? true)
            {
                query = query.Where(r => r.Activo);
            }

            if (!string.IsNullOrWhiteSpace(ambito))
            {
                var cleanAmbito = ambito.Trim().ToUpper();
                query = query.Where(r => r.Ambito.ToUpper() == cleanAmbito);
            }

            if (!string.IsNullOrWhiteSpace(tipoPersona))
            {
                var cleanTipo = tipoPersona.Trim().ToUpper();
                query = query.Where(r => r.TipoPersona == null || r.TipoPersona.ToUpper() == cleanTipo);
            }

            var roles = await query
                .OrderBy(r => r.Orden)
                .ThenBy(r => r.Nombre)
                .ToListAsync();

            return Ok(roles);
        }

        // --- Codificación Institucional (Patrón, Ejes, Documentos y Períodos) ---
        [HttpGet("codificacion")]
        [Authorize]
        public async Task<IActionResult> GetCodificacionConfig(CancellationToken ct = default)
        {
            var config = await _institutionalCodeService.GetConfigurationAsync(ct);
            return Ok(config);
        }

        [HttpPut("codificacion")]
        [Authorize]
        public async Task<IActionResult> SaveCodificacionConfig(
            [FromBody] UpdateInstitutionalCodeConfigRequest request,
            CancellationToken ct = default)
        {
            if (request == null) return BadRequest(new { message = "Configuración inválida." });
            var actor = User.Identity?.Name ?? User.FindFirst("email")?.Value ?? "Administrador";
            var updated = await _institutionalCodeService.SaveConfigurationAsync(request, actor, ct);
            return Ok(updated);
        }
    }

    public class TipoInvestigacionDto
    {
        public string? Uuid { get; set; }
        public string Nombre { get; set; } = string.Empty;
        public int? IdTipoPadre { get; set; }
        public bool? Activo { get; set; }
    }
}

