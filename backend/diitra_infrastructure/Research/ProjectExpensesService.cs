using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using Diitra.Infrastructure.Common.Storage;
using diitra_infrastructure.data.models;

namespace diitra_infrastructure.Research
{
    public class ProjectExpensesService : IProjectExpensesService
    {
        private readonly DiitraContext _context;
        private readonly IProjectOrchestrator _projectOrchestrator;
        private readonly IFileStorageService _fileStorageService;
        private readonly ILogger<ProjectExpensesService> _logger;

        private static readonly JsonSerializerOptions JsonOpts = new()
        {
            PropertyNameCaseInsensitive = true
        };

        private static readonly HashSet<string> ExtensionesComprobantePermitidas = new(StringComparer.OrdinalIgnoreCase)
        {
            ".pdf",
            ".png",
            ".jpg",
            ".jpeg",
            ".webp"
        };

        private static readonly HashSet<string> EstadosEditablesPlanificacion = new(StringComparer.OrdinalIgnoreCase)
        {
            "Borrador",
            "En Corrección",
            "Prepropuesta",
            "Prepropuesta Rechazada",
            "En Ejecución"
        };

        public ProjectExpensesService(
            DiitraContext context,
            IProjectOrchestrator projectOrchestrator,
            IFileStorageService fileStorageService,
            ILogger<ProjectExpensesService> logger)
        {
            _context = context;
            _projectOrchestrator = projectOrchestrator;
            _fileStorageService = fileStorageService;
            _logger = logger;
        }

        public async Task<ExpenseOperationResult<PresupuestoResumenDto>> GetPresupuestoResumenAsync(string projectUuid, ClaimsPrincipal user)
        {
            var project = await _context.InvProyectos
                .AsNoTracking()
                .AsSplitQuery()
                .Include(p => p.IdConvocatoriaNavigation)
                .Include(p => p.InvProyectoParticipantes)
                    .ThenInclude(pp => pp.IdUsuarioNavigation)
                .Include(p => p.InvPresupuestoItems)
                    .ThenInclude(i => i.InvGastos)
                        .ThenInclude(g => g.IdEvidenciaNavigation)
                .FirstOrDefaultAsync(p => p.Uuid == projectUuid);

            if (project == null)
            {
                return new ExpenseOperationResult<PresupuestoResumenDto>
                {
                    Success = false,
                    StatusCode = 404,
                    Message = "Proyecto no encontrado."
                };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.HasReadAccess)
            {
                return new ExpenseOperationResult<PresupuestoResumenDto>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "No tienes permisos para consultar el presupuesto de este proyecto."
                };
            }

            bool puedeEditarPlanificacion = access.IsAdmin ||
                (access.CanEditBudget && EstadosEditablesPlanificacion.Contains(project.Estado));

            var estadosEgresos = await ObtenerEstadosPermitidosEgresosAsync();
            bool puedeRegistrarGastos = access.IsAdmin ||
                (access.CanEditBudget && estadosEgresos.Contains(project.Estado));

            var storageFiles = _fileStorageService.ListFiles($"gastos/{projectUuid}").ToList();

            var itemsDto = project.InvPresupuestoItems.Select(item =>
            {
                decimal totalEjecutado = item.InvGastos.Sum(g => g.Monto);
                decimal saldoDisponible = item.ValorTotal - totalEjecutado;
                decimal pctEjec = item.ValorTotal > 0 ? Math.Round((totalEjecutado / item.ValorTotal) * 100, 2) : 0;

                return new PresupuestoItemDto
                {
                    IdItem = item.IdItem,
                    IdProyecto = item.IdProyecto,
                    Categoria = item.Categoria,
                    IdPartida = item.IdPartida,
                    Detalle = item.Detalle,
                    Cantidad = item.Cantidad,
                    ValorUnitario = item.ValorUnitario,
                    ValorTotal = item.ValorTotal,
                    EsGastoCapital = item.EsGastoCapital,
                    TotalEjecutado = totalEjecutado,
                    SaldoDisponible = saldoDisponible,
                    PorcentajeEjecucion = pctEjec,
                    CantidadFacturas = item.InvGastos.Count
                };
            }).OrderBy(i => i.Categoria).ThenBy(i => i.IdItem).ToList();

            var gastosDto = project.InvPresupuestoItems
                .SelectMany(i => i.InvGastos.Select(g => new { Gasto = g, Item = i }))
                .OrderByDescending(x => x.Gasto.FechaGasto)
                .ThenByDescending(x => x.Gasto.IdGasto)
                .Select(x => new GastoDetalleDto
                {
                    IdGasto = x.Gasto.IdGasto,
                    Uuid = x.Gasto.Uuid.ToString(),
                    IdProyecto = x.Gasto.IdProyecto,
                    IdItem = x.Gasto.IdItem,
                    CategoriaItem = x.Item.Categoria,
                    PartidaItem = x.Item.IdPartida,
                    DetalleItem = x.Item.Detalle,
                    Monto = x.Gasto.Monto,
                    FechaGasto = x.Gasto.FechaGasto.ToString("yyyy-MM-dd"),
                    NumeroFactura = x.Gasto.NumeroFactura,
                    RucProveedor = x.Gasto.RucProveedor,
                    ResponsableNombre = access.IsBlindReview ? "Investigador (Doble Ciego)" : x.Gasto.ResponsableNombre,
                    Descripcion = x.Gasto.Descripcion,
                    IdEvidencia = x.Gasto.IdEvidencia,
                    ComprobanteUrl = ResolveComprobanteUrl(x.Gasto, storageFiles)
                }).ToList();

            var financiamientosDto = DeserializeFinanciamientos(project.FinanciamientosJson, project.IdProyecto);
            var recursosDisponiblesDto = DeserializeRecursosDisponibles(project.RecursosDisponiblesJson);

            var participantesDto = access.IsBlindReview
                ? new List<ParticipantePresupuestoDto>()
                : project.InvProyectoParticipantes
                    .Where(pp => pp.Activo != false && pp.IdUsuarioNavigation != null)
                    .Select(pp => new ParticipantePresupuestoDto
                    {
                        IdUsuario = pp.IdUsuario,
                        Nombre = pp.IdUsuarioNavigation!.Nombre ?? "Sin nombre",
                        RolEnProyecto = pp.EsDirector == true
                            ? "Director/a"
                            : (string.Equals(pp.TipoParticipante, "Estudiante", StringComparison.OrdinalIgnoreCase) ? "Estudiante" : "Co-Investigador/a")
                    })
                    .OrderBy(p => p.RolEnProyecto == "Director/a" ? 0 : 1)
                    .ThenBy(p => p.Nombre)
                    .ToList();

            decimal totalPlanificado = itemsDto.Sum(i => i.ValorTotal);
            decimal totalEjecutadoGlobal = gastosDto.Sum(g => g.Monto);
            decimal saldoDisponibleGlobal = totalPlanificado - totalEjecutadoGlobal;
            decimal porcentajeEjecucionGlobal = totalPlanificado > 0
                ? Math.Round((totalEjecutadoGlobal / totalPlanificado) * 100, 2)
                : 0;

            string semaforo = CalcularSemaforo(porcentajeEjecucionGlobal);
            decimal totalCapital = itemsDto.Where(i => i.EsGastoCapital).Sum(i => i.ValorTotal);
            decimal totalCorriente = itemsDto.Where(i => !i.EsGastoCapital).Sum(i => i.ValorTotal);

            decimal? montoMaxConv = null;

            var resumen = new PresupuestoResumenDto
            {
                TituloProyecto = project.Titulo,
                CodigoInstitucional = project.CodigoInstitucional,
                Modalidad = project.Modalidad ?? "INVESTIGACION",
                MontoMaximoConvocatoria = montoMaxConv,
                PresupuestoEstimadoPrepropuesta = project.PresupuestoEstimado,
                RolAcceso = access.RolAcceso,
                PresupuestoTotalPlanificado = totalPlanificado,
                PresupuestoTotalEjecutado = totalEjecutadoGlobal,
                SaldoDisponible = saldoDisponibleGlobal,
                PorcentajeEjecucion = porcentajeEjecucionGlobal,
                SemaforoCaces = semaforo,
                TotalItems = itemsDto.Count,
                TotalGastos = gastosDto.Count,
                TotalGastoCapital = totalCapital,
                TotalGastoCorriente = totalCorriente,
                PuedeEditarPlanificacion = puedeEditarPlanificacion,
                PuedeRegistrarGastos = puedeRegistrarGastos,
                EstadoProyecto = project.Estado,
                Items = itemsDto,
                Gastos = gastosDto,
                Financiamientos = financiamientosDto,
                RecursosDisponibles = recursosDisponiblesDto,
                ParticipantesEquipo = participantesDto
            };

            return new ExpenseOperationResult<PresupuestoResumenDto>
            {
                Success = true,
                StatusCode = 200,
                Data = resumen
            };
        }

        public async Task<ExpenseOperationResult<PresupuestoItemDto>> GuardarPresupuestoItemAsync(
            string projectUuid,
            GuardarPresupuestoItemRequest request,
            ClaimsPrincipal user)
        {
            if (request == null)
            {
                return new ExpenseOperationResult<PresupuestoItemDto> { Success = false, StatusCode = 400, Message = "Petición nula." };
            }

            if (string.IsNullOrWhiteSpace(request.Detalle) || request.ValorUnitario < 0 || request.Cantidad <= 0)
            {
                return new ExpenseOperationResult<PresupuestoItemDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "El detalle, una cantidad positiva y un valor unitario no negativo son obligatorios."
                };
            }

            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<PresupuestoItemDto> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditBudget && EstadosEditablesPlanificacion.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<PresupuestoItemDto>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "No tienes permisos para modificar la planificación presupuestaria de este proyecto."
                };
            }

            InvPresupuestoItem? item;
            decimal nuevoValorTotal = Math.Round(request.Cantidad * request.ValorUnitario, 2);

            if (request.IdItem.HasValue && request.IdItem.Value > 0)
            {
                item = await _context.InvPresupuestoItems
                    .Include(i => i.InvGastos)
                    .FirstOrDefaultAsync(i => i.IdItem == request.IdItem.Value && i.IdProyecto == project.IdProyecto);

                if (item == null)
                {
                    return new ExpenseOperationResult<PresupuestoItemDto> { Success = false, StatusCode = 404, Message = "Partida presupuestaria no encontrada." };
                }

                decimal ejecutadoActual = item.InvGastos.Sum(g => g.Monto);
                if (nuevoValorTotal < ejecutadoActual)
                {
                    return new ExpenseOperationResult<PresupuestoItemDto>
                    {
                        Success = false,
                        StatusCode = 400,
                        Message = $"No se puede reducir el valor de la partida a ${nuevoValorTotal:N2} porque ya cuenta con egresos ejecutados por ${ejecutadoActual:N2}."
                    };
                }

                item.Categoria = string.IsNullOrWhiteSpace(request.Categoria) ? "Otros" : request.Categoria.Trim();
                item.IdPartida = string.IsNullOrWhiteSpace(request.IdPartida) ? null : request.IdPartida.Trim();
                item.Detalle = request.Detalle.Trim();
                item.Cantidad = request.Cantidad;
                item.ValorUnitario = request.ValorUnitario;
                item.ValorTotal = nuevoValorTotal;
                item.EsGastoCapital = request.EsGastoCapital;
            }
            else
            {
                item = new InvPresupuestoItem
                {
                    IdProyecto = project.IdProyecto,
                    Categoria = string.IsNullOrWhiteSpace(request.Categoria) ? "Otros" : request.Categoria.Trim(),
                    IdPartida = string.IsNullOrWhiteSpace(request.IdPartida) ? null : request.IdPartida.Trim(),
                    Detalle = request.Detalle.Trim(),
                    Cantidad = request.Cantidad,
                    ValorUnitario = request.ValorUnitario,
                    ValorTotal = nuevoValorTotal,
                    EsGastoCapital = request.EsGastoCapital
                };
                _context.InvPresupuestoItems.Add(item);
            }

            await _context.SaveChangesAsync();

            var totalPlanificado = await _context.InvPresupuestoItems
                .Where(i => i.IdProyecto == project.IdProyecto)
                .SumAsync(i => i.ValorTotal);
            project.PresupuestoEstimado = totalPlanificado;
            await _context.SaveChangesAsync();

            decimal totalEjec = await _context.InvGastos.Where(g => g.IdItem == item.IdItem).SumAsync(g => (decimal?)g.Monto) ?? 0;
            decimal saldo = item.ValorTotal - totalEjec;
            decimal pct = item.ValorTotal > 0 ? Math.Round((totalEjec / item.ValorTotal) * 100, 2) : 0;

            var dto = new PresupuestoItemDto
            {
                IdItem = item.IdItem,
                IdProyecto = item.IdProyecto,
                Categoria = item.Categoria,
                IdPartida = item.IdPartida,
                Detalle = item.Detalle,
                Cantidad = item.Cantidad,
                ValorUnitario = item.ValorUnitario,
                ValorTotal = item.ValorTotal,
                EsGastoCapital = item.EsGastoCapital,
                TotalEjecutado = totalEjec,
                SaldoDisponible = saldo,
                PorcentajeEjecucion = pct,
                CantidadFacturas = await _context.InvGastos.CountAsync(g => g.IdItem == item.IdItem)
            };

            return new ExpenseOperationResult<PresupuestoItemDto>
            {
                Success = true,
                StatusCode = 200,
                Data = dto
            };
        }

        public async Task<ExpenseOperationResult<bool>> EliminarPresupuestoItemAsync(
            string projectUuid,
            int itemId,
            ClaimsPrincipal user)
        {
            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditBudget && EstadosEditablesPlanificacion.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 403, Message = "No tienes permisos para eliminar partidas presupuestarias." };
            }

            var item = await _context.InvPresupuestoItems
                .Include(i => i.InvGastos)
                .FirstOrDefaultAsync(i => i.IdItem == itemId && i.IdProyecto == project.IdProyecto);

            if (item == null)
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 404, Message = "Partida no encontrada." };
            }

            if (item.InvGastos != null && item.InvGastos.Any())
            {
                return new ExpenseOperationResult<bool>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = $"No es posible eliminar la partida '{item.Detalle}' porque tiene {item.InvGastos.Count} factura(s) registrada(s). Debe anular o eliminar los egresos asociados primero."
                };
            }

            _context.InvPresupuestoItems.Remove(item);
            await _context.SaveChangesAsync();

            var totalPlanificado = await _context.InvPresupuestoItems
                .Where(i => i.IdProyecto == project.IdProyecto)
                .SumAsync(i => (decimal?)i.ValorTotal) ?? 0;
            project.PresupuestoEstimado = totalPlanificado;
            await _context.SaveChangesAsync();

            return new ExpenseOperationResult<bool> { Success = true, StatusCode = 200, Data = true };
        }

        public async Task<ExpenseOperationResult<GastoDetalleDto>> RegistrarGastoAsync(
            string projectUuid,
            RegistrarGastoRequest request,
            ClaimsPrincipal user)
        {
            if (request == null)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 400, Message = "Petición nula." };
            }

            if (request.Monto <= 0)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 400, Message = "El monto del gasto debe ser mayor a 0." };
            }

            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !access.CanEditBudget)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 403, Message = "No tienes permisos para registrar egresos en este proyecto." };
            }

            var estadosEgresos = await ObtenerEstadosPermitidosEgresosAsync();
            if (!estadosEgresos.Contains(project.Estado) && !access.IsAdmin)
            {
                return new ExpenseOperationResult<GastoDetalleDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = $"Solo se pueden registrar egresos en estados autorizados. Estado actual: '{project.Estado}'. Estados permitidos: {string.Join(", ", estadosEgresos)}."
                };
            }

            InvPresupuestoItem? item = null;
            if (request.IdItem > 0)
            {
                item = await _context.InvPresupuestoItems.FirstOrDefaultAsync(i => i.IdItem == request.IdItem && i.IdProyecto == project.IdProyecto);
            }
            else if (!string.IsNullOrWhiteSpace(request.Partida))
            {
                item = await _context.InvPresupuestoItems.FirstOrDefaultAsync(i => i.IdProyecto == project.IdProyecto && i.IdPartida == request.Partida);
            }

            if (item == null)
            {
                return new ExpenseOperationResult<GastoDetalleDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "Debe asociar el comprobante a una partida presupuestaria planificada existente."
                };
            }

            var gastosActualesPartida = await _context.InvGastos
                .Where(g => g.IdItem == item.IdItem)
                .SumAsync(g => (decimal?)g.Monto) ?? 0;

            decimal saldoDisponible = item.ValorTotal - gastosActualesPartida;
            if (request.Monto > saldoDisponible)
            {
                return new ExpenseOperationResult<GastoDetalleDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = $"Control Anti-Sobregiro: El monto de ${request.Monto:N2} excede el saldo disponible de ${saldoDisponible:N2} en la partida '{item.Detalle}' ({item.Categoria})."
                };
            }

            DateOnly fechaGasto = ParseFechaGasto(request.FechaGasto ?? request.Fecha);
            var numFactura = !string.IsNullOrEmpty(request.NumeroFactura) ? request.NumeroFactura : request.ReferenciaFactura;

            var gasto = new InvGasto
            {
                Uuid = Guid.NewGuid(),
                IdProyecto = project.IdProyecto,
                IdItem = item.IdItem,
                Monto = request.Monto,
                FechaGasto = fechaGasto,
                NumeroFactura = numFactura?.Trim(),
                RucProveedor = request.RucProveedor?.Trim(),
                ResponsableNombre = request.ResponsableNombre?.Trim(),
                Descripcion = request.Descripcion?.Trim(),
                IdEvidencia = request.IdEvidencia
            };

            _context.InvGastos.Add(gasto);
            await _context.SaveChangesAsync();

            await RecalcularValorEjecucionAsync(project);

            var storageFiles = _fileStorageService.ListFiles($"gastos/{projectUuid}").ToList();
            return new ExpenseOperationResult<GastoDetalleDto>
            {
                Success = true,
                StatusCode = 201,
                Data = MapGastoToDto(gasto, item, storageFiles)
            };
        }

        public async Task<ExpenseOperationResult<GastoDetalleDto>> EditarGastoAsync(
            string projectUuid,
            string gastoUuid,
            RegistrarGastoRequest request,
            ClaimsPrincipal user)
        {
            if (request == null || request.Monto <= 0)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 400, Message = "Monto inválido para actualizar el egreso." };
            }

            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !access.CanEditBudget)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 403, Message = "No tienes permisos para editar egresos en este proyecto." };
            }

            var estadosEgresos = await ObtenerEstadosPermitidosEgresosAsync();
            if (!estadosEgresos.Contains(project.Estado) && !access.IsAdmin)
            {
                return new ExpenseOperationResult<GastoDetalleDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = $"No se pueden modificar egresos en el estado actual '{project.Estado}'."
                };
            }

            if (!Guid.TryParse(gastoUuid, out var parsedGastoUuid))
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 400, Message = "UUID de gasto inválido." };
            }

            var gasto = await _context.InvGastos
                .Include(g => g.IdEvidenciaNavigation)
                .FirstOrDefaultAsync(g => g.Uuid == parsedGastoUuid && g.IdProyecto == project.IdProyecto);

            if (gasto == null)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 404, Message = "Registro de gasto no encontrado." };
            }

            var itemDestino = await _context.InvPresupuestoItems
                .FirstOrDefaultAsync(i => i.IdItem == request.IdItem && i.IdProyecto == project.IdProyecto);

            if (itemDestino == null)
            {
                return new ExpenseOperationResult<GastoDetalleDto> { Success = false, StatusCode = 400, Message = "La partida seleccionada no existe en este proyecto." };
            }

            var gastosOtrosEnPartida = await _context.InvGastos
                .Where(g => g.IdItem == itemDestino.IdItem && g.IdGasto != gasto.IdGasto)
                .SumAsync(g => (decimal?)g.Monto) ?? 0;

            decimal saldoDisponible = itemDestino.ValorTotal - gastosOtrosEnPartida;
            if (request.Monto > saldoDisponible)
            {
                return new ExpenseOperationResult<GastoDetalleDto>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = $"Control Anti-Sobregiro: El monto de ${request.Monto:N2} excede el saldo disponible de ${saldoDisponible:N2} en la partida '{itemDestino.Detalle}'."
                };
            }

            gasto.IdItem = itemDestino.IdItem;
            gasto.Monto = request.Monto;
            gasto.FechaGasto = ParseFechaGasto(request.FechaGasto ?? request.Fecha);
            gasto.NumeroFactura = (!string.IsNullOrEmpty(request.NumeroFactura) ? request.NumeroFactura : request.ReferenciaFactura)?.Trim();
            gasto.RucProveedor = request.RucProveedor?.Trim();
            gasto.ResponsableNombre = request.ResponsableNombre?.Trim();
            gasto.Descripcion = request.Descripcion?.Trim();
            if (request.IdEvidencia.HasValue)
            {
                gasto.IdEvidencia = request.IdEvidencia;
            }

            await _context.SaveChangesAsync();
            await RecalcularValorEjecucionAsync(project);

            var storageFiles = _fileStorageService.ListFiles($"gastos/{projectUuid}").ToList();
            return new ExpenseOperationResult<GastoDetalleDto>
            {
                Success = true,
                StatusCode = 200,
                Data = MapGastoToDto(gasto, itemDestino, storageFiles)
            };
        }

        public async Task<ExpenseOperationResult<string>> SubirComprobanteGastoAsync(
            string projectUuid,
            string gastoUuid,
            string fileName,
            byte[] content,
            ClaimsPrincipal user)
        {
            if (content == null || content.Length == 0)
            {
                return new ExpenseOperationResult<string> { Success = false, StatusCode = 400, Message = "El archivo está vacío." };
            }

            var ext = Path.GetExtension(fileName);
            if (string.IsNullOrWhiteSpace(ext) || !ExtensionesComprobantePermitidas.Contains(ext))
            {
                return new ExpenseOperationResult<string>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = "Formato de comprobante no permitido. Solo se aceptan archivos PDF, PNG, JPG o WEBP."
                };
            }

            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<string> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !access.CanEditBudget)
            {
                return new ExpenseOperationResult<string> { Success = false, StatusCode = 403, Message = "No tienes permisos para adjuntar comprobantes." };
            }

            var estadosEgresos = await ObtenerEstadosPermitidosEgresosAsync();
            if (!estadosEgresos.Contains(project.Estado) && !access.IsAdmin)
            {
                return new ExpenseOperationResult<string>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = $"No se pueden adjuntar comprobantes en el estado actual '{project.Estado}'."
                };
            }

            if (!Guid.TryParse(gastoUuid, out var parsedGastoUuid))
            {
                return new ExpenseOperationResult<string> { Success = false, StatusCode = 400, Message = "UUID de gasto inválido." };
            }

            var gasto = await _context.InvGastos
                .FirstOrDefaultAsync(g => g.Uuid == parsedGastoUuid && g.IdProyecto == project.IdProyecto);

            if (gasto == null)
            {
                return new ExpenseOperationResult<string> { Success = false, StatusCode = 404, Message = "Comprobante de egreso no encontrado." };
            }

            string subFolder = $"gastos/{projectUuid}";
            var existingFiles = _fileStorageService.ListFiles(subFolder)
                .Where(f => Path.GetFileName(f).Contains($"_{gasto.Uuid}_", StringComparison.OrdinalIgnoreCase))
                .ToList();

            foreach (var oldFile in existingFiles)
            {
                await _fileStorageService.DeleteFileAsync(oldFile);
            }

            var safeBase = string.Join("_", Path.GetFileNameWithoutExtension(fileName).Split(Path.GetInvalidFileNameChars()));
            if (safeBase.Length > 40) safeBase = safeBase[..40];
            var targetName = $"{gasto.Uuid}_{safeBase}{ext}";

            var relativePath = await _fileStorageService.SaveFileAsync(targetName, content, subFolder);
            return new ExpenseOperationResult<string>
            {
                Success = true,
                StatusCode = 200,
                Data = $"/api/storage/{relativePath}"
            };
        }

        public async Task<ExpenseOperationResult<bool>> EliminarGastoAsync(
            string projectUuid,
            string gastoUuid,
            ClaimsPrincipal user)
        {
            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !access.CanEditBudget)
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 403, Message = "No tienes permisos para anular o eliminar gastos en este proyecto." };
            }

            var estadosEgresos = await ObtenerEstadosPermitidosEgresosAsync();
            if (!estadosEgresos.Contains(project.Estado) && !access.IsAdmin)
            {
                return new ExpenseOperationResult<bool>
                {
                    Success = false,
                    StatusCode = 400,
                    Message = $"No se pueden anular egresos en el estado actual '{project.Estado}'."
                };
            }

            if (!Guid.TryParse(gastoUuid, out var parsedGastoUuid))
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 400, Message = "UUID de gasto inválido." };
            }

            var gasto = await _context.InvGastos
                .FirstOrDefaultAsync(g => g.Uuid == parsedGastoUuid && g.IdProyecto == project.IdProyecto);

            if (gasto == null)
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 404, Message = "Registro de gasto no encontrado." };
            }

            string subFolder = $"gastos/{projectUuid}";
            var existingFiles = _fileStorageService.ListFiles(subFolder)
                .Where(f => Path.GetFileName(f).Contains($"_{gasto.Uuid}_", StringComparison.OrdinalIgnoreCase))
                .ToList();
            foreach (var oldFile in existingFiles)
            {
                await _fileStorageService.DeleteFileAsync(oldFile);
            }

            _context.InvGastos.Remove(gasto);
            await _context.SaveChangesAsync();
            await RecalcularValorEjecucionAsync(project);

            return new ExpenseOperationResult<bool> { Success = true, StatusCode = 200, Data = true };
        }

        public async Task<ExpenseOperationResult<FinanciamientoItemDto>> GuardarFinanciamientoAsync(
            string projectUuid,
            GuardarFinanciamientoRequest request,
            ClaimsPrincipal user)
        {
            if (request == null || request.Monto <= 0)
            {
                return new ExpenseOperationResult<FinanciamientoItemDto> { Success = false, StatusCode = 400, Message = "El monto de financiamiento debe ser mayor a cero." };
            }

            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<FinanciamientoItemDto> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditBudget && EstadosEditablesPlanificacion.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<FinanciamientoItemDto> { Success = false, StatusCode = 403, Message = "No tienes permisos para modificar el financiamiento." };
            }

            var list = DeserializeFinanciamientos(project.FinanciamientosJson, project.IdProyecto);
            FinanciamientoItemDto dto;

            if (request.IdFinanciamiento.HasValue && request.IdFinanciamiento.Value > 0)
            {
                var existing = list.FirstOrDefault(f => f.IdFinanciamiento == request.IdFinanciamiento.Value);
                if (existing == null)
                {
                    return new ExpenseOperationResult<FinanciamientoItemDto> { Success = false, StatusCode = 404, Message = "Registro de financiamiento no encontrado." };
                }

                existing.EsIstpet = request.EsIstpet;
                existing.NombreEmpresa = request.NombreEmpresa;
                existing.OtrasFuentes = request.OtrasFuentes;
                existing.Monto = request.Monto;
                dto = existing;
            }
            else
            {
                var nextId = list.Count > 0 ? list.Max(x => x.IdFinanciamiento) + 1 : 1;
                dto = new FinanciamientoItemDto
                {
                    IdFinanciamiento = nextId,
                    IdProyecto = project.IdProyecto,
                    EsIstpet = request.EsIstpet,
                    NombreEmpresa = request.NombreEmpresa,
                    OtrasFuentes = request.OtrasFuentes,
                    Monto = request.Monto
                };
                list.Add(dto);
            }

            project.FinanciamientosJson = JsonSerializer.Serialize(list);
            await _context.SaveChangesAsync();

            return new ExpenseOperationResult<FinanciamientoItemDto> { Success = true, StatusCode = 200, Data = dto };
        }

        public async Task<ExpenseOperationResult<bool>> EliminarFinanciamientoAsync(
            string projectUuid,
            int financiamientoId,
            ClaimsPrincipal user)
        {
            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditBudget && EstadosEditablesPlanificacion.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 403, Message = "No tienes permisos para modificar el financiamiento." };
            }

            var list = DeserializeFinanciamientos(project.FinanciamientosJson, project.IdProyecto);
            var item = list.FirstOrDefault(fin => fin.IdFinanciamiento == financiamientoId);

            if (item == null)
            {
                return new ExpenseOperationResult<bool> { Success = false, StatusCode = 404, Message = "Registro no encontrado." };
            }

            list.Remove(item);
            project.FinanciamientosJson = list.Count > 0 ? JsonSerializer.Serialize(list) : null;
            await _context.SaveChangesAsync();

            return new ExpenseOperationResult<bool> { Success = true, StatusCode = 200, Data = true };
        }

        public async Task<ExpenseOperationResult<List<RecursoDisponibleDto>>> GuardarRecursosDisponiblesAsync(
            string projectUuid,
            GuardarRecursosDisponiblesRequest request,
            ClaimsPrincipal user)
        {
            if (request == null)
            {
                return new ExpenseOperationResult<List<RecursoDisponibleDto>> { Success = false, StatusCode = 400, Message = "Petición nula." };
            }

            var project = await _context.InvProyectos.FirstOrDefaultAsync(p => p.Uuid == projectUuid);
            if (project == null)
            {
                return new ExpenseOperationResult<List<RecursoDisponibleDto>> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.IsAdmin && !(access.CanEditBudget && EstadosEditablesPlanificacion.Contains(project.Estado)))
            {
                return new ExpenseOperationResult<List<RecursoDisponibleDto>> { Success = false, StatusCode = 403, Message = "No tienes permisos para modificar los recursos disponibles." };
            }

            var cleaned = (request.Recursos ?? new List<RecursoDisponibleDto>())
                .Where(r => !string.IsNullOrWhiteSpace(r.Descripcion))
                .Select(r => new RecursoDisponibleDto
                {
                    Descripcion = r.Descripcion!.Trim(),
                    Cantidad = string.IsNullOrWhiteSpace(r.Cantidad) ? "1" : r.Cantidad.Trim(),
                    Fuente = string.IsNullOrWhiteSpace(r.Fuente) ? "ISTPET" : r.Fuente.Trim()
                })
                .ToList();

            project.RecursosDisponiblesJson = cleaned.Count > 0 ? JsonSerializer.Serialize(cleaned) : null;
            await _context.SaveChangesAsync();

            return new ExpenseOperationResult<List<RecursoDisponibleDto>>
            {
                Success = true,
                StatusCode = 200,
                Data = cleaned
            };
        }

        public async Task<ExpenseOperationResult<LiquidacionFinancieraDto>> ObtenerLiquidacionFinancieraAsync(
            string projectUuid,
            ClaimsPrincipal user)
        {
            var project = await _context.InvProyectos
                .AsNoTracking()
                .Include(p => p.InvPresupuestoItems)
                    .ThenInclude(i => i.InvGastos)
                .FirstOrDefaultAsync(p => p.Uuid == projectUuid);

            if (project == null)
            {
                return new ExpenseOperationResult<LiquidacionFinancieraDto> { Success = false, StatusCode = 404, Message = "Proyecto no encontrado." };
            }

            var access = await ResolveAccessAsync(project, user);
            if (!access.HasReadAccess)
            {
                return new ExpenseOperationResult<LiquidacionFinancieraDto> { Success = false, StatusCode = 403, Message = "No tienes permisos para consultar la liquidación financiera." };
            }

            decimal totalPlanificado = project.InvPresupuestoItems.Sum(i => i.ValorTotal);
            decimal totalEjecutado = project.InvPresupuestoItems.SelectMany(i => i.InvGastos).Sum(g => g.Monto);
            decimal desviacion = totalEjecutado - totalPlanificado;
            decimal remanente = Math.Max(0, totalPlanificado - totalEjecutado);
            decimal pctGlobal = totalPlanificado > 0 ? Math.Round((totalEjecutado / totalPlanificado) * 100, 2) : 0;

            string semaforo = CalcularSemaforo(pctGlobal);

            string criterio = pctGlobal >= 70
                ? "CUMPLE SATISFACTORIAMENTE: Nivel óptimo de ejecución presupuestaria para auditoría CACES."
                : (pctGlobal >= 40
                    ? "CUMPLIMIENTO PARCIAL: Ejecución presupuestaria media. Se requiere justificar saldos en informe final."
                    : "ALERTA DE SUBEJECUCIÓN: Menos del 40% del presupuesto ejecutado. Riesgo de observación institucional.");

            var desglose = project.InvPresupuestoItems.Select(i =>
            {
                decimal ejec = i.InvGastos.Sum(g => g.Monto);
                return new PartidaLiquidacionDto
                {
                    Categoria = i.Categoria,
                    IdPartida = i.IdPartida,
                    Detalle = i.Detalle,
                    Planificado = i.ValorTotal,
                    Ejecutado = ejec,
                    SaldoRemanente = i.ValorTotal - ejec,
                    PorcentajeCumplimiento = i.ValorTotal > 0 ? Math.Round((ejec / i.ValorTotal) * 100, 2) : 0
                };
            }).ToList();

            var activos = project.InvPresupuestoItems
                .Where(i => i.EsGastoCapital || i.Categoria.Contains("equipo", StringComparison.OrdinalIgnoreCase) || i.Categoria.Contains("bienes", StringComparison.OrdinalIgnoreCase))
                .Select(i =>
                {
                    var primerGasto = i.InvGastos.OrderBy(g => g.FechaGasto).FirstOrDefault();
                    return new ActivoFijoInventariableDto
                    {
                        IdItem = i.IdItem,
                        Detalle = i.Detalle,
                        Categoria = i.Categoria,
                        Cantidad = i.Cantidad,
                        ValorUnitario = i.ValorUnitario,
                        ValorTotal = i.ValorTotal,
                        NumeroFactura = primerGasto?.NumeroFactura,
                        RucProveedor = primerGasto?.RucProveedor,
                        FechaAdquisicion = primerGasto?.FechaGasto.ToString("yyyy-MM-dd"),
                        EstadoCustodia = "Bienes verificables para Acta Entrega-Recepción ISTPET"
                    };
                }).ToList();

            var liquidacion = new LiquidacionFinancieraDto
            {
                PresupuestoPlanificado = totalPlanificado,
                PresupuestoEjecutado = totalEjecutado,
                DesviacionMonetaria = desviacion,
                RemanenteNoEjecutado = remanente,
                PorcentajeEjecucionGlobal = pctGlobal,
                SemaforoCaces = semaforo,
                CriterioAuditoria = criterio,
                ActivosInventariables = activos,
                DesglosePorPartida = desglose
            };

            return new ExpenseOperationResult<LiquidacionFinancieraDto>
            {
                Success = true,
                StatusCode = 200,
                Data = liquidacion
            };
        }

        public async Task<ExpenseOperationResult<PresupuestoGlobalResumenDto>> ObtenerPresupuestoGlobalAsync(
            string? period,
            string? carrera,
            string? modalidad,
            string? estado,
            ClaimsPrincipal user)
        {
            var userIdRef = user.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!await IsSuperAdminAsync(user, userIdRef))
            {
                return new ExpenseOperationResult<PresupuestoGlobalResumenDto>
                {
                    Success = false,
                    StatusCode = 403,
                    Message = "Solo la administración DIITRA puede consultar el consolidado presupuestario global."
                };
            }

            var proyectosQuery = _context.InvProyectos
                .AsNoTracking()
                .AsSplitQuery()
                .Include(p => p.InvPresupuestoItems)
                .Include(p => p.InvGastos)
                .Include(p => p.IdConvocatoriaNavigation)
                    .ThenInclude(c => c!.IdPeriodoNavigation)
                .Include(p => p.InvProyectosCarreras)
                    .ThenInclude(pc => pc.IdCarreraNavigation)
                .Include(p => p.InvProyectoParticipantes)
                    .ThenInclude(pp => pp.IdUsuarioNavigation)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(modalidad) && !modalidad.Equals("TODAS", StringComparison.OrdinalIgnoreCase))
            {
                proyectosQuery = proyectosQuery.Where(p => p.Modalidad == modalidad);
            }

            if (!string.IsNullOrWhiteSpace(estado) && !estado.Equals("TODOS", StringComparison.OrdinalIgnoreCase))
            {
                proyectosQuery = proyectosQuery.Where(p => p.Estado == estado);
            }

            var proyectos = await proyectosQuery.ToListAsync();

            var filtrados = proyectos.AsEnumerable();
            if (!string.IsNullOrWhiteSpace(period) && !period.Equals("TODOS", StringComparison.OrdinalIgnoreCase))
            {
                filtrados = filtrados.Where(p =>
                    (p.IdConvocatoriaNavigation?.IdPeriodo != null && p.IdConvocatoriaNavigation.IdPeriodo.Equals(period, StringComparison.OrdinalIgnoreCase)) ||
                    (p.IdConvocatoriaNavigation?.IdPeriodoNavigation?.Detalle != null && p.IdConvocatoriaNavigation.IdPeriodoNavigation.Detalle.Contains(period, StringComparison.OrdinalIgnoreCase)));
            }

            if (!string.IsNullOrWhiteSpace(carrera) && !carrera.Equals("TODAS", StringComparison.OrdinalIgnoreCase))
            {
                filtrados = filtrados.Where(p =>
                    p.InvProyectosCarreras.Any(pc => pc.IdCarreraNavigation != null && string.Equals(pc.IdCarreraNavigation.Carrera1, carrera, StringComparison.OrdinalIgnoreCase)));
            }

            var listaFiltrada = filtrados.ToList();

            decimal globalPlanificado = 0;
            decimal globalFinIstpet = 0;
            decimal globalFinContraparte = 0;
            decimal globalFinOtras = 0;
            decimal globalEjecutado = 0;
            decimal globalCapital = 0;
            decimal globalCorriente = 0;
            int totalComprobantes = 0;
            int enEjecucion = 0;

            var filas = new List<PresupuestoGlobalProyectoDto>(listaFiltrada.Count);

            foreach (var p in listaFiltrada)
            {
                decimal plan = p.InvPresupuestoItems.Count > 0
                    ? p.InvPresupuestoItems.Sum(i => i.ValorTotal)
                    : (p.PresupuestoEstimado ?? 0);
                decimal ejec = p.InvGastos.Sum(g => g.Monto);
                decimal capital = p.InvPresupuestoItems.Where(i => i.EsGastoCapital).Sum(i => i.ValorTotal);
                decimal corriente = p.InvPresupuestoItems.Where(i => !i.EsGastoCapital).Sum(i => i.ValorTotal);

                var fins = DeserializeFinanciamientos(p.FinanciamientosJson, p.IdProyecto);
                decimal finIstpet = fins.Where(f => f.EsIstpet == true).Sum(f => f.Monto ?? 0);
                decimal finEmpresa = fins.Where(f => f.EsIstpet != true && !string.IsNullOrWhiteSpace(f.NombreEmpresa)).Sum(f => f.Monto ?? 0);
                decimal finOtras = fins.Where(f => f.EsIstpet != true && string.IsNullOrWhiteSpace(f.NombreEmpresa)).Sum(f => f.Monto ?? 0);
                decimal finTotal = finIstpet + finEmpresa + finOtras;

                decimal pct = plan > 0 ? Math.Round((ejec / plan) * 100, 2) : 0;
                if (string.Equals(p.Estado, "En Ejecución", StringComparison.OrdinalIgnoreCase)) enEjecucion++;

                globalPlanificado += plan;
                globalFinIstpet += finIstpet;
                globalFinContraparte += finEmpresa;
                globalFinOtras += finOtras;
                globalEjecutado += ejec;
                globalCapital += capital;
                globalCorriente += corriente;
                totalComprobantes += p.InvGastos.Count;

                var director = p.InvProyectoParticipantes
                    .FirstOrDefault(pp => pp.EsDirector == true && pp.Activo != false)?.IdUsuarioNavigation?.Nombre;
                var carreraNombre = p.InvProyectosCarreras
                    .Select(pc => pc.IdCarreraNavigation?.Carrera1)
                    .FirstOrDefault(n => !string.IsNullOrWhiteSpace(n));

                filas.Add(new PresupuestoGlobalProyectoDto
                {
                    Uuid = p.Uuid,
                    CodigoInstitucional = p.CodigoInstitucional ?? $"#{p.Uuid[..Math.Min(8, p.Uuid.Length)].ToUpperInvariant()}",
                    Titulo = p.Titulo,
                    Modalidad = p.Modalidad ?? "INVESTIGACION",
                    Estado = p.Estado,
                    Carrera = carreraNombre,
                    Periodo = p.IdConvocatoriaNavigation?.IdPeriodoNavigation?.Detalle ?? p.IdConvocatoriaNavigation?.IdPeriodo,
                    DirectorNombre = director,
                    Planificado = plan,
                    Financiado = finTotal,
                    Ejecutado = ejec,
                    Saldo = plan - ejec,
                    PorcentajeEjecucion = pct,
                    SemaforoCaces = CalcularSemaforo(pct),
                    GastoCapital = capital,
                    GastoCorriente = corriente,
                    TotalPartidas = p.InvPresupuestoItems.Count,
                    TotalComprobantes = p.InvGastos.Count
                });
            }

            decimal pctGlobal = globalPlanificado > 0 ? Math.Round((globalEjecutado / globalPlanificado) * 100, 2) : 0;

            return new ExpenseOperationResult<PresupuestoGlobalResumenDto>
            {
                Success = true,
                StatusCode = 200,
                Data = new PresupuestoGlobalResumenDto
                {
                    TotalPlanificado = globalPlanificado,
                    TotalFinanciadoIstpet = globalFinIstpet,
                    TotalFinanciadoContraparte = globalFinContraparte,
                    TotalFinanciadoOtras = globalFinOtras,
                    TotalFinanciado = globalFinIstpet + globalFinContraparte + globalFinOtras,
                    TotalEjecutado = globalEjecutado,
                    SaldoDisponible = globalPlanificado - globalEjecutado,
                    PorcentajeEjecucionGlobal = pctGlobal,
                    SemaforoCaces = CalcularSemaforo(pctGlobal),
                    TotalGastoCapital = globalCapital,
                    TotalGastoCorriente = globalCorriente,
                    TotalProyectos = filas.Count,
                    ProyectosEnEjecucion = enEjecucion,
                    TotalComprobantes = totalComprobantes,
                    Proyectos = filas.OrderByDescending(f => f.Planificado).ToList()
                }
            };
        }

        private async Task RecalcularValorEjecucionAsync(InvProyecto project)
        {
            var totalEjecutado = await _context.InvGastos
                .Where(g => g.IdProyecto == project.IdProyecto)
                .SumAsync(g => (decimal?)g.Monto) ?? 0;
            project.ValorEjecucion = totalEjecutado;
            await _context.SaveChangesAsync();
        }

        private static string CalcularSemaforo(decimal porcentaje)
        {
            if (porcentaje >= 70) return "VERDE";
            if (porcentaje >= 40) return "AMARILLO";
            return "ROJO";
        }

        private static DateOnly ParseFechaGasto(string? fechaStr)
        {
            if (!string.IsNullOrEmpty(fechaStr) && DateOnly.TryParse(fechaStr, out var parsedDate))
            {
                return parsedDate;
            }
            return DateOnly.FromDateTime(DateTime.UtcNow);
        }

        private static string? ResolveComprobanteUrl(InvGasto gasto, List<string> storageFiles)
        {
            if (!string.IsNullOrWhiteSpace(gasto.IdEvidenciaNavigation?.RutaArchivo))
            {
                return $"/api/storage/{gasto.IdEvidenciaNavigation.RutaArchivo.TrimStart('/')}";
            }

            var match = storageFiles.FirstOrDefault(f =>
                Path.GetFileName(f).Contains($"_{gasto.Uuid}_", StringComparison.OrdinalIgnoreCase));
            return match != null ? $"/api/storage/{match.TrimStart('/')}" : null;
        }

        private static GastoDetalleDto MapGastoToDto(InvGasto gasto, InvPresupuestoItem item, List<string> storageFiles)
        {
            return new GastoDetalleDto
            {
                IdGasto = gasto.IdGasto,
                Uuid = gasto.Uuid.ToString(),
                IdProyecto = gasto.IdProyecto,
                IdItem = gasto.IdItem,
                CategoriaItem = item.Categoria,
                PartidaItem = item.IdPartida,
                DetalleItem = item.Detalle,
                Monto = gasto.Monto,
                FechaGasto = gasto.FechaGasto.ToString("yyyy-MM-dd"),
                NumeroFactura = gasto.NumeroFactura,
                RucProveedor = gasto.RucProveedor,
                ResponsableNombre = gasto.ResponsableNombre,
                Descripcion = gasto.Descripcion,
                IdEvidencia = gasto.IdEvidencia,
                ComprobanteUrl = ResolveComprobanteUrl(gasto, storageFiles)
            };
        }

        private static List<FinanciamientoItemDto> DeserializeFinanciamientos(string? json, int idProyecto)
        {
            if (string.IsNullOrWhiteSpace(json)) return new List<FinanciamientoItemDto>();
            try
            {
                var items = JsonSerializer.Deserialize<List<FinanciamientoItemDto>>(json, JsonOpts) ?? new List<FinanciamientoItemDto>();
                foreach (var i in items) i.IdProyecto = idProyecto;
                return items;
            }
            catch
            {
                return new List<FinanciamientoItemDto>();
            }
        }

        private static List<RecursoDisponibleDto> DeserializeRecursosDisponibles(string? json)
        {
            if (string.IsNullOrWhiteSpace(json)) return new List<RecursoDisponibleDto>();
            try
            {
                return JsonSerializer.Deserialize<List<RecursoDisponibleDto>>(json, JsonOpts) ?? new List<RecursoDisponibleDto>();
            }
            catch
            {
                return new List<RecursoDisponibleDto>();
            }
        }

        private async Task<List<string>> ObtenerEstadosPermitidosEgresosAsync()
        {
            var estados = await _context.InvConfigWorkflows
                .Where(w => w.Activo && w.PermiteRegistroEgresos)
                .Select(w => w.EstadoDestino)
                .Distinct()
                .ToListAsync();

            if (estados == null || !estados.Any())
            {
                estados = new List<string> { "En Ejecución" };
            }

            return estados;
        }

        private sealed class ProjectAccessResult
        {
            public bool IsAdmin { get; init; }
            public bool CanEditBudget { get; init; }
            public bool HasReadAccess { get; init; }
            public bool IsBlindReview { get; init; }
            public string RolAcceso { get; init; } = "LECTURA";
        }

        private async Task<ProjectAccessResult> ResolveAccessAsync(InvProyecto project, ClaimsPrincipal user)
        {
            var userIdRef = user.FindFirstValue(ClaimTypes.NameIdentifier);
            if (await IsSuperAdminAsync(user, userIdRef))
            {
                return new ProjectAccessResult
                {
                    IsAdmin = true,
                    CanEditBudget = true,
                    HasReadAccess = true,
                    RolAcceso = "ADMIN"
                };
            }

            if (string.IsNullOrEmpty(userIdRef) || !int.TryParse(userIdRef, out int idUserInt))
            {
                return new ProjectAccessResult();
            }

            bool isDirector = await _projectOrchestrator.IsProjectDirectorAsync(project.Uuid, userIdRef);
            if (isDirector)
            {
                return new ProjectAccessResult
                {
                    CanEditBudget = true,
                    HasReadAccess = true,
                    RolAcceso = "DIRECTOR"
                };
            }

            var participante = await _context.InvProyectoParticipantes
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.IdProyecto == project.IdProyecto && p.IdUsuario == idUserInt && p.Activo != false);

            if (participante != null)
            {
                bool esEstudiante = string.Equals(participante.TipoParticipante, "Estudiante", StringComparison.OrdinalIgnoreCase);
                return new ProjectAccessResult
                {
                    CanEditBudget = !esEstudiante,
                    HasReadAccess = true,
                    RolAcceso = esEstudiante ? "ESTUDIANTE" : "CO_INVESTIGADOR"
                };
            }

            var revision = await _context.InvRevisionesPares
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.IdProyecto == project.IdProyecto && r.IdRevisor == idUserInt);

            if (revision != null)
            {
                return new ProjectAccessResult
                {
                    CanEditBudget = false,
                    HasReadAccess = true,
                    IsBlindReview = revision.EsDobleCiego,
                    RolAcceso = "REVISOR"
                };
            }

            return new ProjectAccessResult();
        }

        private async Task<bool> IsSuperAdminAsync(ClaimsPrincipal user, string? userIdRef)
        {
            if (user?.Identity == null || !user.Identity.IsAuthenticated) return false;

            var roles = user.FindAll(ClaimTypes.Role)
                .Select(c => c.Value)
                .Union(user.FindAll("roles").Select(c => c.Value))
                .Union(user.FindAll("role").Select(c => c.Value))
                .Distinct()
                .ToList();

            if (roles.Any(diitra_domain.Identity.Enums.RbacRoles.IsAdminCode) ||
                user.FindFirst("es_admin")?.Value == "true" ||
                user.FindFirst("es_super_admin")?.Value == "true")
            {
                return true;
            }

            if (!string.IsNullOrEmpty(userIdRef))
            {
                return await _projectOrchestrator.IsSystemAdminAsync(userIdRef);
            }

            return false;
        }
    }
}
