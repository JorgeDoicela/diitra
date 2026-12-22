using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MediatR;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using diitra_application.Research.Groups.Commands.CreateGroup;
using diitra_application.Security;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;

namespace diitra_infrastructure.Research.Groups.Commands.CreateGroup
{
    public class CreateGroupCommandHandler : IRequestHandler<CreateGroupCommand, GroupDto>
    {
        private readonly DiitraContext _context;
        private readonly IAuditService _auditService;
        private readonly IAuthService _authService;
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<CreateGroupCommandHandler> _logger;
        private readonly IGroupCareerResolverService _careerResolver;

        public CreateGroupCommandHandler(
            DiitraContext context,
            IAuditService auditService,
            IAuthService authService,
            IServiceScopeFactory scopeFactory,
            ILogger<CreateGroupCommandHandler> logger,
            IGroupCareerResolverService? careerResolver = null)
        {
            _context = context;
            _auditService = auditService;
            _authService = authService;
            _scopeFactory = scopeFactory;
            _logger = logger;
            _careerResolver = careerResolver ?? new GroupCareerResolverService(context);
        }

        private void DispatchNotificationsInBackground(Func<IServiceProvider, Task> work)
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    await work(scope.ServiceProvider);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error al enviar notificaciones en segundo plano");
                }
            });
        }

        public async Task<GroupDto> Handle(CreateGroupCommand request, CancellationToken cancellationToken)
        {
            var dto = request.Dto;
            var solicitanteNombre = request.SolicitanteNombre;

            if (string.IsNullOrWhiteSpace(dto.Nombre))
            {
                throw new InvalidOperationException("El nombre del grupo de investigación es obligatorio.");
            }

            if (string.IsNullOrWhiteSpace(dto.Siglas))
            {
                throw new InvalidOperationException("Las siglas o acrónimo del grupo son obligatorias.");
            }

            var tipoNormalizado = (dto.TipoGrupo ?? "Investigación").Trim();
            if (!string.Equals(tipoNormalizado, "Investigación", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(tipoNormalizado, "Semillero", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException($"Tipo de grupo inválido: \"{dto.TipoGrupo}\". Valores permitidos: Investigación o Semillero.");
            }
            dto.TipoGrupo = string.Equals(tipoNormalizado, "Semillero", StringComparison.OrdinalIgnoreCase) ? "Semillero" : "Investigación";

            if (!string.IsNullOrWhiteSpace(dto.LinkWhatsapp))
            {
                var trimmedLink = dto.LinkWhatsapp.Trim();
                if (!Uri.TryCreate(trimmedLink, UriKind.Absolute, out var uri) ||
                    (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
                {
                    throw new InvalidOperationException("El enlace de WhatsApp debe ser una URL válida con esquema http:// o https://.");
                }
                dto.LinkWhatsapp = trimmedLink;
            }

            int? coordinatorId = dto.IdCoordinador;
            
            if (!string.IsNullOrEmpty(dto.IdProfesorCoordinador))
            {
                var user = await _authService.GetOrProvisionUserByCedulaAsync(dto.IdProfesorCoordinador);
                coordinatorId = user?.IdUsuario;
            }

            var group = new InvGrupoInvestigacion
            {
                Uuid = Guid.NewGuid().ToString(),
                Nombre = dto.Nombre,
                Siglas = dto.Siglas,
                TipoGrupo = dto.TipoGrupo,
                IdDominio = dto.IdDominio,
                IdCoordinador = coordinatorId,
                ObjetivoGeneral = dto.ObjetivoGeneral,
                Mision = dto.Mision,
                Vision = dto.Vision,
                ResolucionAprobacion = dto.ResolucionAprobacion,
                FechaCreacion = dto.FechaCreacion,
                CategoriaConsolidacion = dto.CategoriaConsolidacion ?? "En Formación",
                Activo = dto.Estado == "Pendiente" ? false : true,
                Estado = dto.Estado ?? "Aprobado",
                LinkWhatsapp = dto.LinkWhatsapp,
                TelefonoCoordinador = dto.TelefonoCoordinador,
                FotoUrl = dto.FotoUrl
            };

            if (dto.LineasIds.Any())
            {
                var lineas = await _context.InvLineasInvestigacion
                    .Where(l => dto.LineasIds.Contains(l.IdLinea))
                    .ToListAsync(cancellationToken);
                foreach (var linea in lineas) group.IdLineas.Add(linea);
            }

            var uniqueCarreraIds = new HashSet<int>(dto.CarrerasIds);
            var memberCedulas = new List<string>();
            if (!string.IsNullOrEmpty(dto.IdProfesorCoordinador))
            {
                memberCedulas.Add(dto.IdProfesorCoordinador.Trim());
            }
            if (dto.Miembros != null && dto.Miembros.Count > 0)
            {
                memberCedulas.AddRange(dto.Miembros
                    .Where(m => !string.IsNullOrWhiteSpace(m.Cedula))
                    .Select(m => m.Cedula!.Trim()));
            }

            if (memberCedulas.Count > 0)
            {
                var resolvedCareers = await _careerResolver.ResolveCareerIdsForCedulasAsync(memberCedulas, cancellationToken);
                uniqueCarreraIds.UnionWith(resolvedCareers);
            }

            if (uniqueCarreraIds.Count > 0)
            {
                var carreras = await _context.Carreras
                    .Where(c => uniqueCarreraIds.Contains(c.IdCarrera))
                    .ToListAsync(cancellationToken);
                foreach (var carrera in carreras) group.IdCarreras.Add(carrera);
            }

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);
            try
            {
                _context.InvGruposInvestigacion.Add(group);
                await _context.SaveChangesAsync(cancellationToken);

                if (dto.Miembros != null && dto.Miembros.Count > 0)
                {
                    var addedUserIds = new HashSet<int>();
                    foreach (var memberDto in dto.Miembros)
                    {
                        int userId = memberDto.IdUsuario;
                        if (!string.IsNullOrEmpty(memberDto.Cedula))
                        {
                            var user = await _authService.GetOrProvisionUserByCedulaAsync(memberDto.Cedula);
                            if (user != null) userId = user.IdUsuario;
                        }

                        if (userId != 0 && addedUserIds.Add(userId))
                        {
                            var member = new InvGrupoMiembro
                            {
                                IdGrupo = group.IdGrupo,
                                IdUsuario = userId,
                                Rol = memberDto.Rol,
                                Activo = true,
                                FechaInicio = memberDto.FechaInicio ?? DateOnly.FromDateTime(DateTime.Now),
                                TelefonoContacto = memberDto.TelefonoContacto
                            };
                            _context.InvGruposMiembros.Add(member);
                        }
                    }
                    await _context.SaveChangesAsync(cancellationToken);
                }

                await transaction.CommitAsync(cancellationToken);
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken);
                throw;
            }

            var afterState = new
            {
                Nombre = group.Nombre,
                Siglas = group.Siglas,
                TipoGrupo = group.TipoGrupo,
                IdDominio = group.IdDominio,
                IdCoordinador = group.IdCoordinador,
                ObjetivoGeneral = group.ObjetivoGeneral,
                Mision = group.Mision,
                Vision = group.Vision,
                ResolucionAprobacion = group.ResolucionAprobacion,
                FechaCreacion = group.FechaCreacion,
                Activo = group.Activo,
                Estado = group.Estado
            };
            string afterJson = System.Text.Json.JsonSerializer.Serialize(afterState);

            await _auditService.LogActionAsync(null, "CREAR_GRUPO", $"Creación del grupo {group.Nombre}", "INVESTIGACION", null, afterJson);

            if (group.Estado == "Pendiente")
            {
                try
                {
                    string? coordinadorNombre = null;
                    if (group.IdCoordinador.HasValue)
                    {
                        var coordinador = await _context.Users.FindAsync(new object?[] { group.IdCoordinador.Value }, cancellationToken: cancellationToken);
                        coordinadorNombre = coordinador?.Nombre;
                    }

                    var remitente = solicitanteNombre ?? coordinadorNombre ?? "No identificado";
                    var notifTitle = "Nueva Propuesta de Grupo de Investigación";
                    var notifBody = $"{remitente} ha enviado la solicitud de creación del grupo \"{group.Nombre}\" para su revisión.";
                    var notifUrl = $"/grupos?open={group.Uuid}";
                    var notifExtra = new Dictionary<string, string>
                    {
                        { "Nombre del Grupo", group.Nombre },
                        { "Siglas", group.Siglas ?? "N/A" },
                        { "Tipo", group.TipoGrupo },
                        { "Coordinador Propuesto", coordinadorNombre ?? "No asignado" },
                        { "Solicitante", remitente },
                        { "Objetivo General", group.ObjetivoGeneral ?? "No especificado" },
                        { "Misión", group.Mision ?? "No especificada" },
                        { "Visión", group.Vision ?? "No especificada" },
                        { "Estado", group.Estado },
                        { "Fecha de Creación", group.FechaCreacion?.ToString("dd/MM/yyyy") ?? DateTime.UtcNow.ToString("dd/MM/yyyy") }
                    };

                    DispatchNotificationsInBackground(sp =>
                        sp.GetRequiredService<INotificationService>()
                            .NotifyByRoleCodesAsync(notifTitle, notifBody, new[] { diitra_domain.Identity.Enums.RbacRoles.Admin }, notifUrl, notifExtra));
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error al enviar notificaciones de propuesta de grupo {Uuid}", group.Uuid);
                }
            }

            var resultDto = GroupsHelper.MapToDto(_context, group);
            resultDto.LineasIds = group.IdLineas.Select(l => l.IdLinea).ToList();
            resultDto.CarrerasIds = group.IdCarreras.Select(c => c.IdCarrera).ToList();
            return resultDto;
        }
    }
}
