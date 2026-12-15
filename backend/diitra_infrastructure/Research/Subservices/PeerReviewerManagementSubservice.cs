using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using diitra_application.Common.Academic;
using diitra_application.Research.Dtos;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;

namespace diitra_infrastructure.Research.Subservices
{
    public class PeerReviewerManagementSubservice : IPeerReviewerManagementSubservice
    {
        private readonly DiitraContext _context;
        private readonly IAuditService _auditService;
        private readonly IAcademicPeriodService _academicPeriodService;
        private readonly ISigafiAcademicService _sigafiAcademicService;
        private readonly ISigafiDirectoryService _sigafiDirectoryService;

        public PeerReviewerManagementSubservice(
            DiitraContext context,
            IAuditService auditService,
            IAcademicPeriodService? academicPeriodService = null,
            ISigafiAcademicService? sigafiAcademicService = null,
            ISigafiDirectoryService? sigafiDirectoryService = null)
        {
            _context = context;
            _auditService = auditService;
            _academicPeriodService = academicPeriodService ?? new AcademicPeriodService(context);
            _sigafiAcademicService = sigafiAcademicService ?? new SigafiAcademicService(context, _academicPeriodService);
            _sigafiDirectoryService = sigafiDirectoryService ?? new SigafiDirectoryService(context, _sigafiAcademicService);
        }

        public async Task<IEnumerable<RevisorDisponibleDto>> SearchRevisoresAsync(
            string query, bool soloExternos, string? projectUuid)
        {
            var autoresSigafi = new HashSet<string>();
            if (!string.IsNullOrEmpty(projectUuid))
            {
                var proyecto = await _context.InvProyectos
                    .AsSplitQuery()
                    .Include(p => p.InvProyectoParticipantes)
                    .FirstOrDefaultAsync(p => p.Uuid == projectUuid);

                if (proyecto != null)
                {
                    var userIds = proyecto.InvProyectoParticipantes.Select(p => p.IdUsuario)
                        .Distinct()
                        .ToList();

                    var sigafiIds = await _context.Users
                        .Where(u => userIds.Contains(u.IdUsuario))
                        .Select(u => u.IdSigafi)
                        .ToListAsync();

                    foreach (var id in sigafiIds)
                    {
                        if (id != null)
                            autoresSigafi.Add(id.Trim().ToLower());
                    }
                }
            }

            var queryNorm = query.Trim().ToLower();
            var result = new List<RevisorDisponibleDto>();

            if (soloExternos || !soloExternos)
            {
                var usuariosQuery = _context.Users
                    .Where(u => u.Activo
                             && u.TablaSigafi == "otros"
                             && _context.UserRoles.Any(ur =>
                                 ur.IdUsuario == u.IdUsuario
                                 && (ur.EsActivo ?? true)
                                 && (ur.Role.EsActivo ?? true)
                                 && ur.Role.CodigoRol.ToLower() == diitra_domain.Identity.Enums.RbacRoles.RevisorExterno));

                if (!string.IsNullOrEmpty(queryNorm))
                {
                    var terms = queryNorm.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                    foreach (var term in terms)
                    {
                        usuariosQuery = usuariosQuery.Where(u =>
                            (u.IdSigafi != null && u.IdSigafi.Contains(term)) ||
                            (u.Nombre != null && u.Nombre.ToLower().Contains(term)) ||
                            (u.EmailInstitucional != null && u.EmailInstitucional.ToLower().Contains(term))
                        );
                    }
                }

                var usuarios = await usuariosQuery
                    .OrderBy(u => u.Nombre)
                    .Take(100)
                    .ToListAsync();

                usuarios = usuarios.Where(u => u.IdSigafi == null || !autoresSigafi.Contains(u.IdSigafi.Trim().ToLower())).ToList();

                foreach (var user in usuarios)
                {
                    var meta = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == user.IdUsuario);
                    var revisionesActivas = await _context.Set<InvRevisionesPares>()
                        .CountAsync(r => r.IdRevisor == user.IdUsuario && r.Estado == "Pendiente");

                    string? institucion = null;
                    if (!string.IsNullOrEmpty(meta?.Configuracion))
                    {
                        try
                        {
                            using var doc = System.Text.Json.JsonDocument.Parse(meta.Configuracion);
                            if (doc.RootElement.TryGetProperty("institucion", out var prop))
                            {
                                institucion = prop.GetString();
                            }
                        }
                        catch {}
                    }

                    result.Add(new RevisorDisponibleDto
                    {
                        IdUsuario = user.IdUsuario,
                        NombreCompleto = !string.IsNullOrWhiteSpace(user.Nombre) ? user.Nombre : user.IdSigafi,
                        Email = user.IdSigafi.Contains("@") ? user.IdSigafi : (user.EmailInstitucional ?? "externo@diitra.ist"),
                        Especialidad = meta?.Especialidad,
                        GradoAcademicoMaximo = meta?.GradoAcademicoMaximo,
                        OrcidId = meta?.OrcidId,
                        Institucion = institucion,
                        EsExterno = true,
                        RevisionesActivas = revisionesActivas
                    });
                }
            }

            if (!soloExternos)
            {
                var periodId = await _academicPeriodService.GetActivePeriodIdAsync();
                var scope = string.IsNullOrEmpty(periodId)
                    ? SigafiDirectoryScope.Docentes
                    : SigafiDirectoryScope.DocentesConHorasInvestigacion;

                var directoryDocentes = await _sigafiDirectoryService.GetInstitutionalDirectoryAsync(scope, periodId);
                IEnumerable<SigafiDirectoryPersonDto> filteredDocentes = directoryDocentes
                    .Where(p => !autoresSigafi.Contains(p.IdProfesor.ToLower()));

                if (!string.IsNullOrEmpty(queryNorm))
                {
                    var terms = queryNorm.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                    foreach (var term in terms)
                    {
                        filteredDocentes = filteredDocentes.Where(p =>
                            p.IdProfesor.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                            p.NombreCompleto.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                            p.Email.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                            (!string.IsNullOrWhiteSpace(p.Departamento) && p.Departamento.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                            (!string.IsNullOrWhiteSpace(p.CargoInstituto) && p.CargoInstituto.Contains(term, StringComparison.OrdinalIgnoreCase)));
                    }
                }

                var profesores = filteredDocentes.Take(200).ToList();
                var docIds = profesores.Select(p => p.IdProfesor).ToList();
                var profCareers = await _sigafiAcademicService.GetTeacherCareersAsync(docIds, periodId);

                foreach (var p in profesores)
                {
                    var pId = p.IdProfesor;
                    
                    var user = await _context.Users.FirstOrDefaultAsync(u => u.IdSigafi == pId);
                    if (user == null)
                    {
                        var profClave = await _context.Profesores.AsNoTracking()
                            .Where(prof => prof.IdProfesor == pId)
                            .Select(prof => prof.Clave)
                            .FirstOrDefaultAsync();

                        user = new User {
                            IdSigafi = pId,
                            Nombre = p.NombreCompleto,
                            Contrasenia = BCrypt.Net.BCrypt.HashPassword(profClave ?? "cambiame", 11),
                            Activo = true,
                            TablaSigafi = "profesor",
                            EmailInstitucional = string.IsNullOrEmpty(p.Email) ? null : p.Email
                        };
                        _context.Users.Add(user);
                        await _context.SaveChangesAsync();

                        var metadata = new InvUsuarioMetadata { IdUsuario = user.IdUsuario, Uuid = Guid.NewGuid(), Version = 1 };
                        _context.InvUsuariosMetadata.Add(metadata);
                        await _context.SaveChangesAsync();
                    }

                    var meta = await _context.InvUsuariosMetadata.FirstOrDefaultAsync(m => m.IdUsuario == user.IdUsuario);
                    var revisionesActivas = await _context.Set<InvRevisionesPares>()
                        .CountAsync(r => r.IdRevisor == user.IdUsuario && r.Estado == "Pendiente");

                    var linkedCareers = profCareers
                        .Where(pc => pc.IdProfesor.Equals(pId, StringComparison.OrdinalIgnoreCase) && !string.IsNullOrEmpty(pc.NombreCarrera))
                        .Select(pc => pc.NombreCarrera)
                        .Distinct()
                        .ToList();
                    var carreraNom = linkedCareers.Any() ? string.Join(", ", linkedCareers) : "Docente";

                    result.Add(new RevisorDisponibleDto
                    {
                        IdUsuario = user.IdUsuario,
                        NombreCompleto = user.Nombre ?? p.NombreCompleto,
                        Email = p.Email,
                        Especialidad = meta?.Especialidad,
                        GradoAcademicoMaximo = meta?.GradoAcademicoMaximo,
                        OrcidId = meta?.OrcidId,
                        EsExterno = false,
                        RevisionesActivas = revisionesActivas,
                        Carrera = carreraNom
                    });
                }
            }

            return result;
        }

        public async Task<string> RegisterRevisorExternoAsync(RegistrarRevisorExternoDto dto, int directorId)
        {
            string identifier = !string.IsNullOrEmpty(dto.Cedula) ? dto.Cedula : dto.Email;

            var existing = await _context.Users.FirstOrDefaultAsync(u => 
                u.IdSigafi == identifier || 
                u.IdSigafi == dto.Email || 
                u.EmailInstitucional == dto.Email);

            if (existing != null)
            {
                if (string.IsNullOrEmpty(existing.Nombre) || string.IsNullOrWhiteSpace(existing.Nombre))
                {
                    existing.Nombre = $"{dto.Nombres} {dto.Apellidos}".Trim();
                    await _context.SaveChangesAsync();
                }

                if (string.IsNullOrEmpty(existing.EmailInstitucional))
                {
                    existing.EmailInstitucional = dto.Email;
                    await _context.SaveChangesAsync();
                }

                var metaExisting = await _context.Set<InvUsuarioMetadata>().FirstOrDefaultAsync(m => m.IdUsuario == existing.IdUsuario);
                if (metaExisting == null)
                {
                    metaExisting = new InvUsuarioMetadata
                    {
                        IdUsuario = existing.IdUsuario,
                        Uuid = Guid.NewGuid(),
                        Version = 1,
                        OrcidId = dto.OrcidId,
                        Especialidad = dto.Especialidad,
                        GradoAcademicoMaximo = dto.GradoAcademico
                    };
                    _context.Set<InvUsuarioMetadata>().Add(metaExisting);
                    await _context.SaveChangesAsync();
                }
                return metaExisting.Uuid.ToString();
            }

            var user = new User
            {
                IdSigafi = identifier,
                Nombre = $"{dto.Nombres} {dto.Apellidos}",
                Contrasenia = BCrypt.Net.BCrypt.HashPassword("Diitra2026*", 11),
                Activo = true,
                TablaSigafi = "otros",
                EmailInstitucional = dto.Email
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            var configDict = new Dictionary<string, string> { { "institucion", dto.Institucion } };
            var metadata = new InvUsuarioMetadata
            {
                IdUsuario = user.IdUsuario,
                Uuid = Guid.NewGuid(),
                Version = 1,
                OrcidId = dto.OrcidId,
                Especialidad = dto.Especialidad,
                GradoAcademicoMaximo = dto.GradoAcademico,
                Configuracion = System.Text.Json.JsonSerializer.Serialize(configDict)
            };
            _context.Set<InvUsuarioMetadata>().Add(metadata);
            await _context.SaveChangesAsync();

            var role = await _context.Roles.FirstOrDefaultAsync(r => r.CodigoRol.ToLower() == diitra_domain.Identity.Enums.RbacRoles.RevisorExterno);
            if (role == null)
            {
                role = new Role { CodigoRol = diitra_domain.Identity.Enums.RbacRoles.RevisorExterno, Nombre = diitra_domain.Identity.Enums.RbacRoles.GetDisplayName(diitra_domain.Identity.Enums.RbacRoles.RevisorExterno), EsActivo = true };
                _context.Roles.Add(role);
                await _context.SaveChangesAsync();
            }

            _context.UserRoles.Add(new UserRole
            {
                IdUsuario = user.IdUsuario,
                IdRol = role.IdRol,
                EsActivo = true,
                FechaCreacion = DateOnly.FromDateTime(DateTime.UtcNow)
            });
            await _context.SaveChangesAsync();

            await _auditService.LogActionAsync(directorId, "REGISTRAR_REVISOR_EXTERNO",
                $"Revisor externo registrado: {dto.Nombres} {dto.Apellidos} ({dto.Email})",
                "PEER_REVIEW", null, null);

            return metadata.Uuid.ToString();
        }

        public async Task<IEnumerable<RevisorDisponibleDto>> GetRevisoresExternosAsync()
        {
            var externos = await _context.Users
                .Where(u => u.TablaSigafi == "otros")
                .ToListAsync();

            var result = new List<RevisorDisponibleDto>();
            foreach (var user in externos)
            {
                var meta = await _context.Set<InvUsuarioMetadata>()
                    .FirstOrDefaultAsync(m => m.IdUsuario == user.IdUsuario);

                var revisionesActivas = await _context.Set<InvRevisionesPares>()
                    .CountAsync(r => r.IdRevisor == user.IdUsuario && r.Estado == "Pendiente");

                string? institucion = null;
                if (!string.IsNullOrEmpty(meta?.Configuracion))
                {
                    try
                    {
                        using var doc = System.Text.Json.JsonDocument.Parse(meta.Configuracion);
                        if (doc.RootElement.TryGetProperty("institucion", out var prop))
                        {
                            institucion = prop.GetString();
                        }
                    }
                    catch {}
                }

                result.Add(new RevisorDisponibleDto
                {
                    IdUsuario = user.IdUsuario,
                    NombreCompleto = user.Nombre ?? user.IdSigafi,
                    Email = user.EmailInstitucional ?? user.IdSigafi,
                    Especialidad = meta?.Especialidad,
                    GradoAcademicoMaximo = meta?.GradoAcademicoMaximo,
                    OrcidId = meta?.OrcidId,
                    Institucion = institucion,
                    EsExterno = true,
                    RevisionesActivas = revisionesActivas
                });
            }
            return result;
        }
    }
}
