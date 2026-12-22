using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using diitra_application.Common.Academic;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;

namespace diitra_infrastructure.Research
{
    public class GroupsQueryService : IGroupsQueryService
    {
        private readonly DiitraContext _context;
        private readonly IAcademicPeriodService _academicPeriodService;
        private readonly ISigafiAcademicService _sigafiAcademicService;
        private readonly IGroupCareerResolverService _careerResolver;

        public GroupsQueryService(
            DiitraContext context,
            IAcademicPeriodService? academicPeriodService = null,
            ISigafiAcademicService? sigafiAcademicService = null,
            IGroupCareerResolverService? careerResolver = null)
        {
            _context = context;
            _academicPeriodService = academicPeriodService ?? new AcademicPeriodService(context);
            _sigafiAcademicService = sigafiAcademicService ?? new SigafiAcademicService(context, _academicPeriodService);
            _careerResolver = careerResolver ?? new GroupCareerResolverService(context, _academicPeriodService, _sigafiAcademicService);
        }

        public async Task<IEnumerable<GroupDto>> GetAllAsync(string? search = null, string? userSigafiId = null, bool isAdmin = false, string? memberCedula = null)
        {
            var query = _context.InvGruposInvestigacion
                .AsNoTracking()
                .Include(g => g.IdCoordinadorNavigation)
                .Include(g => g.IdLineas)
                .Include(g => g.IdCarreras)
                .Include(g => g.InvGruposMiembros)
                    .ThenInclude(m => m.IdUsuarioNavigation)
                .AsQueryable();

            if (!string.IsNullOrEmpty(search))
            {
                query = query.Where(g => g.Nombre.Contains(search) || g.Siglas!.Contains(search));
            }

            if (!isAdmin)
            {
                if (string.IsNullOrWhiteSpace(userSigafiId))
                {
                    return Enumerable.Empty<GroupDto>();
                }

                var userSigafiTrim = userSigafiId.Trim();
                query = query.Where(g => 
                    (g.IdCoordinadorNavigation != null && g.IdCoordinadorNavigation.IdSigafi == userSigafiTrim)
                    || g.InvGruposMiembros.Any(m => m.IdUsuarioNavigation != null && m.IdUsuarioNavigation.IdSigafi == userSigafiTrim && m.Activo != false));
            }

            if (!string.IsNullOrEmpty(memberCedula))
            {
                var memberCedulaTrim = memberCedula.Trim();
                query = query.Where(g => 
                    (g.IdCoordinadorNavigation != null && g.IdCoordinadorNavigation.IdSigafi == memberCedulaTrim)
                    || g.InvGruposMiembros.Any(m => m.IdUsuarioNavigation != null && m.IdUsuarioNavigation.IdSigafi == memberCedulaTrim && m.Activo != false));
            }

            var groups = await query.ToListAsync();

            // Precargar teléfonos de coordinadores que falten en lote (1 sola consulta SQL)
            var neededProfCedulas = groups
                .Where(g => string.IsNullOrEmpty(g.TelefonoCoordinador) && g.IdCoordinadorNavigation?.TablaSigafi == "profesor" && !string.IsNullOrEmpty(g.IdCoordinadorNavigation?.IdSigafi))
                .Select(g => g.IdCoordinadorNavigation!.IdSigafi.Trim())
                .Distinct()
                .ToList();

            var phonesDict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (neededProfCedulas.Any())
            {
                var profs = await _context.Profesores
                    .AsNoTracking()
                    .Where(p => neededProfCedulas.Contains(p.IdProfesor))
                    .Select(p => new { p.IdProfesor, Phone = p.Celular ?? p.Telefono ?? "" })
                    .ToListAsync();

                foreach (var p in profs)
                {
                    var ph = (p.Phone ?? "").Trim();
                    if (ph.Length == 9 && ph.StartsWith('9')) ph = "0" + ph;
                    phonesDict[p.IdProfesor.Trim()] = ph;
                }
            }

            return groups.Select(g => 
            {
                var dto = GroupsHelper.MapToDto(_context, g, phonesDict);
                dto.LineasIds = g.IdLineas.Select(l => l.IdLinea).ToList();
                dto.CarrerasIds = g.IdCarreras.Select(c => c.IdCarrera).ToList();
                return dto;
            }).ToList();
        }

        public async Task<GroupDto?> GetByUuidAsync(string uuid)
        {
            var group = await _context.InvGruposInvestigacion
                .AsNoTracking()
                .Include(g => g.IdCoordinadorNavigation)
                .Include(g => g.IdLineas)
                .Include(g => g.IdCarreras)
                .Include(g => g.InvGruposMiembros)
                    .ThenInclude(m => m.IdUsuarioNavigation)
                .FirstOrDefaultAsync(g => g.Uuid == uuid);

            if (group == null) return null;

            var dto = GroupsHelper.MapToDto(_context, group);
            dto.LineasIds = group.IdLineas.Select(l => l.IdLinea).ToList();
            dto.CarrerasIds = group.IdCarreras.Select(c => c.IdCarrera).ToList();

            var periodId = await _academicPeriodService.GetActivePeriodIdAsync();

            var memberCedulas = group.InvGruposMiembros
                .Select(m => m.IdUsuarioNavigation?.IdSigafi?.Trim())
                .Where(c => !string.IsNullOrEmpty(c))
                .Cast<string>()
                .Distinct()
                .ToList();

            IReadOnlyList<TeacherCareerLinkDto> teacherCareers = Array.Empty<TeacherCareerLinkDto>();
            Dictionary<string, string> studentCareerNames = new(StringComparer.OrdinalIgnoreCase);
            if (memberCedulas.Any() && !string.IsNullOrEmpty(periodId))
            {
                teacherCareers = await _sigafiAcademicService.GetTeacherCareersAsync(memberCedulas, periodId);
                studentCareerNames = await _careerResolver.ResolveStudentCareerNamesByCedulaAsync(memberCedulas, periodId);
            }

            if (group.IdCoordinadorNavigation != null && !string.IsNullOrEmpty(group.IdCoordinadorNavigation.IdSigafi) && !string.IsNullOrEmpty(periodId))
            {
                var coordCedula = group.IdCoordinadorNavigation.IdSigafi.Trim();
                var coordCareers = (await _sigafiAcademicService.GetTeacherCareersAsync(new[] { coordCedula }, periodId))
                    .Select(c => c.NombreCarrera)
                    .Where(n => !string.IsNullOrEmpty(n))
                    .Distinct()
                    .ToList();
                if (coordCareers.Any())
                {
                    dto.CarreraCoordinador = string.Join(", ", coordCareers);
                }
            }

            var memberUserIds = group.InvGruposMiembros.Select(m => m.IdUsuario).ToList();
            var membersMetadata = await _context.InvUsuariosMetadata
                .AsNoTracking()
                .Where(m => memberUserIds.Contains(m.IdUsuario))
                .ToListAsync();

            // Precargar teléfonos faltantes de miembros en lote (evitar N+1 síncrono)
            var profCedulasNeedPhone = group.InvGruposMiembros
                .Where(m => string.IsNullOrEmpty(m.TelefonoContacto) && m.IdUsuarioNavigation?.TablaSigafi == "profesor" && !string.IsNullOrEmpty(m.IdUsuarioNavigation?.IdSigafi))
                .Select(m => m.IdUsuarioNavigation!.IdSigafi!.Trim())
                .Distinct()
                .ToList();
            var alumCedulasNeedPhone = group.InvGruposMiembros
                .Where(m => string.IsNullOrEmpty(m.TelefonoContacto) && m.IdUsuarioNavigation?.TablaSigafi == "alumno" && !string.IsNullOrEmpty(m.IdUsuarioNavigation?.IdSigafi))
                .Select(m => m.IdUsuarioNavigation!.IdSigafi!.Trim())
                .Distinct()
                .ToList();

            var memberPhones = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (profCedulasNeedPhone.Count > 0)
            {
                var profs = await _context.Profesores.AsNoTracking()
                    .Where(p => profCedulasNeedPhone.Contains(p.IdProfesor))
                    .Select(p => new { p.IdProfesor, Phone = p.Celular ?? p.Telefono ?? "" })
                    .ToListAsync();
                foreach (var p in profs)
                {
                    var ph = (p.Phone ?? "").Trim();
                    if (ph.Length == 9 && ph.StartsWith('9')) ph = "0" + ph;
                    memberPhones[p.IdProfesor.Trim()] = ph;
                }
            }
            if (alumCedulasNeedPhone.Count > 0)
            {
                var alums = await _context.Alumnos.AsNoTracking()
                    .Where(a => alumCedulasNeedPhone.Contains(a.IdAlumno))
                    .Select(a => new { a.IdAlumno, Phone = a.Celular ?? a.Telefono ?? "" })
                    .ToListAsync();
                foreach (var a in alums)
                {
                    var ph = (a.Phone ?? "").Trim();
                    if (ph.Length == 9 && ph.StartsWith('9')) ph = "0" + ph;
                    memberPhones[a.IdAlumno.Trim()] = ph;
                }
            }

            dto.Miembros = group.InvGruposMiembros.Select(m =>
            {
                var cedula = m.IdUsuarioNavigation?.IdSigafi?.Trim();
                string? carreraNom = null;

                if (!string.IsNullOrEmpty(cedula))
                {
                    var tCareers = teacherCareers
                        .Where(pc => pc.IdProfesor.Equals(cedula, StringComparison.OrdinalIgnoreCase) && !string.IsNullOrEmpty(pc.NombreCarrera))
                        .Select(pc => pc.NombreCarrera)
                        .Distinct()
                        .ToList();
                    if (tCareers.Any())
                    {
                        carreraNom = string.Join(", ", tCareers);
                    }
                    else if (studentCareerNames.TryGetValue(cedula, out var sCareer))
                    {
                        carreraNom = sCareer;
                    }
                }

                var meta = membersMetadata.FirstOrDefault(x => x.IdUsuario == m.IdUsuario);
                var resolvedPhone = !string.IsNullOrEmpty(m.TelefonoContacto)
                    ? m.TelefonoContacto
                    : (!string.IsNullOrEmpty(cedula) && memberPhones.TryGetValue(cedula, out var ph) ? ph : string.Empty);

                return new GroupMemberDto
                {
                    IdGrupoMiembro = m.IdGrupoMiembro,
                    IdUsuario = m.IdUsuario,
                    NombreCompleto = m.IdUsuarioNavigation?.Nombre ?? "Desconocido",
                    Cedula = cedula,
                    Rol = m.Rol,
                    Activo = m.Activo ?? false,
                    FechaInicio = m.FechaInicio,
                    FechaFin = m.FechaFin,
                    Carrera = carreraNom,
                    TelefonoContacto = resolvedPhone,
                    OrcidId = meta?.OrcidId,
                    ScopusId = meta?.ScopusId,
                    GoogleScholarUrl = meta?.GoogleScholarUrl,
                    ResearchGateUrl = meta?.ResearchGateUrl,
                    Especialidad = meta?.Especialidad,
                    GradoAcademicoMaximo = meta?.GradoAcademicoMaximo
                };
            }).ToList();

            var projects = await _context.InvProyectos
                .AsNoTracking()
                .Include(p => p.InvProyectoParticipantes)
                    .ThenInclude(pp => pp.IdUsuarioNavigation)
                .Where(p => p.IdGrupo == group.IdGrupo && p.Activo == true)
                .ToListAsync();

            dto.Proyectos = projects.Select(p =>
            {
                string? directorName = null;
                var directorProf = p.InvProyectoParticipantes.FirstOrDefault(pp => pp.EsDirector == true);
                if (directorProf != null)
                {
                    directorName = directorProf.IdUsuarioNavigation?.Nombre;
                }
                else
                {
                    var firstProf = p.InvProyectoParticipantes.FirstOrDefault(pp => pp.TipoParticipante == "Docente");
                    if (firstProf != null)
                    {
                        directorName = firstProf.IdUsuarioNavigation?.Nombre;
                    }
                    else
                    {
                        var firstStud = p.InvProyectoParticipantes.FirstOrDefault(pp => pp.TipoParticipante == "Alumno");
                        if (firstStud != null)
                        {
                            directorName = firstStud.IdUsuarioNavigation?.Nombre;
                        }
                    }
                }

                return new GroupAssociatedProjectDto
                {
                    Uuid = p.Uuid,
                    Titulo = p.Titulo,
                    Estado = p.Estado,
                    CodigoInstitucional = p.CodigoInstitucional,
                    DirectorNombre = directorName ?? "No asignado"
                };
            }).ToList();

            return dto;
        }

        public async Task<IEnumerable<GroupDto>> GetPublicGroupsAsync(string? search = null)
        {
            var query = _context.InvGruposInvestigacion
                .AsNoTracking()
                .Include(g => g.IdCoordinadorNavigation)
                .Include(g => g.IdLineas)
                .Include(g => g.IdCarreras)
                .Include(g => g.InvProyectos)
                .Include(g => g.InvGruposMiembros)
                    .ThenInclude(m => m.IdUsuarioNavigation)
                .Where(g => g.Estado == "Aprobado" && g.Activo == true && g.Eliminado != true)
                .AsQueryable();

            if (!string.IsNullOrEmpty(search))
            {
                query = query.Where(g => g.Nombre.Contains(search) || g.Siglas!.Contains(search));
            }

            var groups = await query.ToListAsync();

            return groups.Select(g => 
            {
                var dto = GroupsHelper.MapToDto(null, g);
                dto.LineasIds = g.IdLineas.Select(l => l.IdLinea).ToList();
                dto.CarrerasIds = g.IdCarreras.Select(c => c.IdCarrera).ToList();
                
                dto.Miembros = g.InvGruposMiembros
                    .Where(m => m.Activo == true)
                    .Select(m => new GroupMemberDto
                    {
                        IdGrupoMiembro = m.IdGrupoMiembro,
                        IdUsuario = m.IdUsuario,
                        NombreCompleto = m.IdUsuarioNavigation?.Nombre ?? "Desconocido",
                        Rol = m.Rol,
                        Activo = m.Activo ?? false,
                        FechaInicio = m.FechaInicio,
                        FechaFin = m.FechaFin
                    }).ToList();

                dto.Proyectos = g.InvProyectos
                    .Where(p => p.Activo == true)
                    .Select(p => new GroupAssociatedProjectDto
                    {
                        Uuid = p.Uuid,
                        Titulo = p.Titulo,
                        Estado = p.Estado,
                        CodigoInstitucional = p.CodigoInstitucional
                    }).ToList();

                dto.TelefonoCoordinador = null;
                dto.LinkWhatsapp = null;
                dto.TeacherMemberCedulas = new List<string>();
                
                return dto;
            }).ToList();
        }

        public async Task<GroupDto?> GetPublicGroupByUuidAsync(string uuid)
        {
            var groupDto = await GetByUuidAsync(uuid);
            if (groupDto == null || groupDto.Estado != "Aprobado" || !groupDto.Activo)
            {
                return null;
            }

            groupDto.TelefonoCoordinador = null;
            groupDto.LinkWhatsapp = null;
            groupDto.TeacherMemberCedulas = new List<string>();
            if (groupDto.Miembros != null)
            {
                foreach (var m in groupDto.Miembros)
                {
                    m.Cedula = null;
                    m.TelefonoContacto = null;
                }
            }

            return groupDto;
        }

        public async Task<string?> GetGroupUuidByMemberIdAsync(int memberId)
        {
            return await _context.InvGruposMiembros
                .AsNoTracking()
                .Where(m => m.IdGrupoMiembro == memberId)
                .Select(m => m.IdGrupoNavigation.Uuid)
                .FirstOrDefaultAsync();
        }
    }
}
