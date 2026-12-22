using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;

namespace Diitra.Infrastructure.Common.Documents.Providers
{
    /// <summary>
    /// Proveedor de Datos para el Informe Final de Investigación.
    /// Consolida toda la trazabilidad del proyecto: Planificación inicial vs Ejecución real.
    /// </summary>
    public class FinalReportDataProvider : IDocumentDataProvider
    {
        private static readonly System.Text.Json.JsonSerializerOptions CaseInsensitiveJsonOptions = new() { PropertyNameCaseInsensitive = true };
        private readonly DiitraContext _db;

        public FinalReportDataProvider(DiitraContext db)
        {
            _db = db;
        }

        public bool CanHandle(string entityType) => entityType == "INFORME_FINAL_INVESTIGACION" || entityType == "InformeFinal";

        public async Task<object> GetDocumentDataAsync(string entityUuid, CancellationToken ct = default)
        {
            // En este caso, entityUuid es el Uuid del PROYECTO al que pertenece el informe
            var proyecto = await _db.InvProyectos
                .AsSplitQuery()
                .Include(p => p.InvProyectoParticipantes).ThenInclude(pp => pp.IdUsuarioNavigation)
                .Include(p => p.InvObjetivosProyecto)
                .Include(p => p.InvPresupuestoItems)
                .Include(p => p.InvCronogramas)
                .Include(p => p.InvGastos)
                .Include(p => p.InvProductos)
                .FirstOrDefaultAsync(p => p.Uuid == entityUuid, ct)
                ?? throw new System.Collections.Generic.KeyNotFoundException($"Proyecto no encontrado para el informe: {entityUuid}");

            // Cálculos de Consolidación Presupuestaria
            decimal planificado = proyecto.InvPresupuestoItems.Sum(i => i.ValorTotal);
            decimal ejecutado = proyecto.InvGastos.Sum(g => g.Monto);
            decimal contrapartePlanificada = 0;
            if (!string.IsNullOrWhiteSpace(proyecto.FinanciamientosJson))
            {
                try
                {
                    var fins = System.Text.Json.JsonSerializer.Deserialize<System.Collections.Generic.List<Diitra.Application.Research.Dtos.FinanciamientoItemDto>>(
                        proyecto.FinanciamientosJson,
                        CaseInsensitiveJsonOptions);
                    if (fins != null)
                    {
                        contrapartePlanificada = fins
                            .Where(f => f.EsIstpet != true)
                            .Sum(f => f.Monto ?? 0);
                    }
                }
                catch { }
            }
            
            // Cálculos de Avance
            double progresoPromedio = proyecto.InvCronogramas.Any() 
                ? (double)proyecto.InvCronogramas.Average(c => c.Progreso) 
                : 0;

            var director = proyecto.InvProyectoParticipantes.FirstOrDefault(p => p.EsDirector == true && p.Activo != false && p.TipoParticipante == "Docente");

            return new
            {
                Titulo = proyecto.Titulo,
                Codigo = proyecto.CodigoInstitucional,
                FechaInicio = proyecto.FechaInicio?.ToString("dd/MM/yyyy") ?? "N/A",
                FechaFin = proyecto.FechaFin?.ToString("dd/MM/yyyy") ?? "N/A",
                LineaInvestigacion = "Línea de Prueba Institutional", // TODO: Link with actual line name
                
                NombreDirector = director?.IdUsuarioNavigation?.Nombre ?? "DIRECTOR NO ASIGNADO",
                CedulaDirector = director?.IdUsuarioNavigation?.IdSigafi ?? "__________",
                
                CumplimientoCronograma = (int)progresoPromedio,
                TrlAlcanzado = proyecto.TrlActual ?? 1,
                ProductosGenerados = proyecto.InvProductos.Count(),

                // Datos Presupuestarios Consolidados
                PresupuestoPlanificado = planificado,
                PresupuestoEjecutado = ejecutado,
                PresupuestoDiferencia = planificado - ejecutado,
                
                ContrapartePlanificada = contrapartePlanificada,
                ContraparteEjecutada = 0,
                ContraparteDiferencia = contrapartePlanificada,
                
                TotalPlanificado = planificado,
                TotalEjecutado = ejecutado,
                TotalDiferencia = planificado - ejecutado,

                // Trazabilidad de Objetivos
                Objetivos = proyecto.InvObjetivosProyecto.OrderBy(o => o.Orden).Select(o => new {
                    o.Descripcion,
                    EsGeneral = o.EsGeneral
                })
            };
        }
    }
}
