using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Diitra.Application.Common.Documents;
using diitra_application.Research;
using diitra_infrastructure.data.models;

namespace diitra_infrastructure.Research
{
    public class GroupDocumentOrchestrator : IGroupDocumentOrchestrator
    {
        private readonly DiitraContext _context;
        private readonly IDocumentEngine _documentEngine;
        private readonly ILogger<GroupDocumentOrchestrator> _logger;

        public GroupDocumentOrchestrator(
            DiitraContext context,
            IDocumentEngine documentEngine,
            ILogger<GroupDocumentOrchestrator> logger)
        {
            _context = context;
            _documentEngine = documentEngine;
            _logger = logger;
        }

        public async Task<object> BuildGroupDocumentDataAsync(string groupUuid, CancellationToken ct = default)
        {
            var group = await _context.InvGruposInvestigacion
                .Include(g => g.IdCoordinadorNavigation)
                .Include(g => g.IdDominioNavigation)
                .Include(g => g.IdLineas)
                .Include(g => g.IdCarreras)
                .Include(g => g.InvGruposMiembros)
                    .ThenInclude(m => m.IdUsuarioNavigation)
                .AsNoTracking()
                .FirstOrDefaultAsync(g => g.Uuid == groupUuid, ct);

            if (group == null)
            {
                throw new KeyNotFoundException($"Grupo de investigación con UUID '{groupUuid}' no encontrado.");
            }

            var lineasNombres = group.IdLineas?.Select(l => l.NombreLinea).Where(n => !string.IsNullOrWhiteSpace(n)).ToList() ?? new List<string>();
            var carrerasNombres = group.IdCarreras?.Select(c => c.Carrera1 ?? c.AliasCarrera ?? "Carrera").Where(n => !string.IsNullOrWhiteSpace(n)).ToList() ?? new List<string>();

            // Separar docentes y estudiantes (solo miembros activos)
            var activeMembers = group.InvGruposMiembros.Where(m => m.Activo != false).ToList();

            // Resolver carreras reales de estudiantes activos en lote
            var studentCedulas = activeMembers
                .Where(m =>
                {
                    var tabla = (m.IdUsuarioNavigation?.TablaSigafi ?? "").ToLowerInvariant();
                    return tabla == "alumno" || (m.Rol != null && m.Rol.Contains("estudiante", StringComparison.OrdinalIgnoreCase));
                })
                .Select(m => m.IdUsuarioNavigation?.IdSigafi?.Trim())
                .Where(c => !string.IsNullOrWhiteSpace(c))
                .Cast<string>()
                .Distinct()
                .ToList();

            var studentCareerByCedula = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (studentCedulas.Count > 0)
            {
                var matriculas = await _context.Matriculas.AsNoTracking()
                    .Where(m => studentCedulas.Contains(m.IdAlumno.Trim()) && m.Valida == 1)
                    .OrderByDescending(m => m.IdPeriodo)
                    .Select(m => new { IdAlumno = m.IdAlumno.Trim(), m.IdNivel })
                    .ToListAsync(ct);

                var directNiveles = await _context.Alumnos.AsNoTracking()
                    .Where(a => studentCedulas.Contains(a.IdAlumno.Trim()) && a.IdNivel != null)
                    .Select(a => new { IdAlumno = a.IdAlumno.Trim(), IdNivel = a.IdNivel!.Value })
                    .ToListAsync(ct);

                var nivelByStudent = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                foreach (var ced in studentCedulas)
                {
                    var mat = matriculas.FirstOrDefault(m => m.IdAlumno.Equals(ced, StringComparison.OrdinalIgnoreCase));
                    var dir = directNiveles.FirstOrDefault(a => a.IdAlumno.Equals(ced, StringComparison.OrdinalIgnoreCase));
                    var idNivel = mat?.IdNivel ?? dir?.IdNivel;
                    if (idNivel.HasValue) nivelByStudent[ced] = idNivel.Value;
                }

                var neededNiveles = nivelByStudent.Values.Distinct().ToList();
                if (neededNiveles.Count > 0)
                {
                    var cursos = await _context.Cursos.AsNoTracking()
                        .Where(c => neededNiveles.Contains(c.IdNivel))
                        .Select(c => new { c.IdNivel, c.IdCarrera })
                        .ToListAsync(ct);

                    var carreraIds = cursos.Select(c => c.IdCarrera).Distinct().ToList();
                    var carrerasDict = await _context.Carreras.AsNoTracking()
                        .Where(c => carreraIds.Contains(c.IdCarrera))
                        .ToDictionaryAsync(c => c.IdCarrera, c => c.Carrera1 ?? c.AliasCarrera ?? "No especificada", ct);

                    foreach (var kvp in nivelByStudent)
                    {
                        var names = cursos
                            .Where(c => c.IdNivel == kvp.Value && carrerasDict.ContainsKey(c.IdCarrera))
                            .Select(c => carrerasDict[c.IdCarrera])
                            .Distinct()
                            .ToList();
                        if (names.Count > 0)
                        {
                            studentCareerByCedula[kvp.Key] = string.Join(", ", names);
                        }
                    }
                }
            }

            var miembrosDocentes = new List<object>();
            var miembrosEstudiantes = new List<object>();

            foreach (var m in activeMembers)
            {
                var user = m.IdUsuarioNavigation;
                var tablaSigafi = (user?.TablaSigafi ?? "").ToLowerInvariant();
                var isEstudiante = tablaSigafi == "alumno" || (m.Rol != null && m.Rol.Contains("estudiante", StringComparison.OrdinalIgnoreCase));
                var rol = !string.IsNullOrWhiteSpace(m.Rol) ? m.Rol : (isEstudiante ? "Semillerista" : "Investigador");

                if (isEstudiante)
                {
                    var ced = user?.IdSigafi?.Trim() ?? string.Empty;
                    var studentCarrera = (!string.IsNullOrEmpty(ced) && studentCareerByCedula.TryGetValue(ced, out var resolved))
                        ? resolved
                        : "No especificada";

                    miembrosEstudiantes.Add(new
                    {
                        nombre = user?.Nombre ?? "Estudiante Semillerista",
                        cedula = user?.IdSigafi ?? "—",
                        carrera = studentCarrera,
                        rol = rol
                    });
                }
                else
                {
                    miembrosDocentes.Add(new
                    {
                        nombre = user?.Nombre ?? "Docente Investigador",
                        cedula = user?.IdSigafi ?? "—",
                        email = user?.EmailInstitucional ?? "—",
                        rol = rol
                    });
                }
            }

            var coordNombre = group.IdCoordinadorNavigation?.Nombre ?? "No asignado";
            var coordCedula = group.IdCoordinadorNavigation?.IdSigafi ?? "—";
            var coordEmail = group.IdCoordinadorNavigation?.EmailInstitucional ?? "—";

            var data = new Dictionary<string, object>
            {
                ["uuid"] = group.Uuid,
                ["nombre_grupo"] = group.Nombre ?? "Grupo de Investigación",
                ["siglas"] = group.Siglas ?? "—",
                ["tipo_grupo"] = group.TipoGrupo ?? "Investigación",
                ["coordinador_nombre"] = coordNombre,
                ["coordinador_cedula"] = coordCedula,
                ["coordinador_email"] = coordEmail,
                ["coordinador_telefono"] = group.TelefonoCoordinador ?? "—",
                ["dominio_nombre"] = group.IdDominioNavigation?.Nombre ?? "No asignado",
                ["lineas_investigacion"] = lineasNombres.Any() ? string.Join(", ", lineasNombres) : "No asignadas",
                ["carreras_vinculadas"] = carrerasNombres.Any() ? string.Join(", ", carrerasNombres) : "No asignadas",
                ["carreras_texto"] = carrerasNombres.Any() ? string.Join(" / ", carrerasNombres) : "INSTITUTO SUPERIOR TECNOLÓGICO MAYOR PEDRO TRAVERSARI",
                ["categoria_consolidacion"] = group.CategoriaConsolidacion ?? "En Formación",
                ["fecha_presentacion"] = group.FechaCreacion.HasValue 
                    ? group.FechaCreacion.Value.ToString("dd/MM/yyyy") 
                    : (group.FechaRegistro.HasValue ? group.FechaRegistro.Value.ToString("dd/MM/yyyy") : DateTime.Now.ToString("dd/MM/yyyy")),
                ["mision"] = group.Mision ?? "Misión del grupo pendiente de registro.",
                ["vision"] = group.Vision ?? "Visión del grupo pendiente de registro.",
                ["objetivo_general"] = group.ObjetivoGeneral ?? "Objetivo general pendiente de registro.",
                ["miembros_docentes"] = miembrosDocentes,
                ["miembros_estudiantes"] = miembrosEstudiantes
            };

            return data;
        }

        public async Task<DocumentResult> GenerateProposalDocumentAsync(
            string groupUuid, 
            string? requestedBy = null, 
            bool isDraft = false, 
            CancellationToken ct = default)
        {
            var data = await BuildGroupDocumentDataAsync(groupUuid, ct);

            var request = new DocumentRequest
            {
                TemplateCode = "PROPUESTA_GRUPO_INVESTIGACION",
                Data = data,
                IsDraftMode = isDraft,
                RequestedBy = requestedBy ?? "Sistema",
                EntityUuid = groupUuid
            };

            _logger.LogInformation("GroupDocumentOrchestrator: Generando documento PROPUESTA_GRUPO_INVESTIGACION para grupo {Uuid} (Draft={IsDraft})", groupUuid, isDraft);

            return await _documentEngine.GenerateAsync(request, ct);
        }
    }
}
