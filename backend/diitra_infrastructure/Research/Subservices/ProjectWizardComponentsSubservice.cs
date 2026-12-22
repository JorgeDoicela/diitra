using System;
using System.Linq;
using System.Threading.Tasks;
using System.Collections.Generic;
using Diitra.Application.Research.Dtos;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;

namespace diitra_infrastructure.Research.Subservices
{
    public class ProjectWizardComponentsSubservice : IProjectWizardComponentsSubservice
    {
        private readonly DiitraContext _context;
        private readonly IProjectWizardCoreSubservice _coreSubservice;

        public ProjectWizardComponentsSubservice(
            DiitraContext context,
            IProjectWizardCoreSubservice coreSubservice)
        {
            _context = context;
            _coreSubservice = coreSubservice;
        }

        private List<string> ParseObjetivosHtml(List<string>? objetivos)
        {
            var result = new List<string>();
            if (objetivos == null) return result;

            foreach (var item in objetivos)
            {
                if (string.IsNullOrWhiteSpace(item)) continue;

                if (item.Contains("<li") || item.Contains("<p"))
                {
                    string cleaned = item.Replace("<ul>", "").Replace("</ul>", "").Replace("<ol>", "").Replace("</ol>", "");

                    var matches = System.Text.RegularExpressions.Regex.Matches(cleaned, @"<(li|p)[^>]*>(.*?)<\/\1>", System.Text.RegularExpressions.RegexOptions.IgnoreCase, TimeSpan.FromSeconds(2));
                    if (matches.Count > 0)
                    {
                        foreach (System.Text.RegularExpressions.Match match in matches)
                        {
                            var text = System.Text.RegularExpressions.Regex.Replace(match.Groups[2].Value, @"<[^>]*>", "", System.Text.RegularExpressions.RegexOptions.None, TimeSpan.FromSeconds(2)).Trim();
                            text = System.Net.WebUtility.HtmlDecode(text);
                            text = System.Text.RegularExpressions.Regex.Replace(text, @"^[a-zA-Z0-9\-\.\)]+\s*[-–—]?\s*", "", System.Text.RegularExpressions.RegexOptions.None, TimeSpan.FromSeconds(2)).Trim();

                            if (!string.IsNullOrWhiteSpace(text))
                            {
                                result.Add(text);
                            }
                        }
                    }
                    else
                    {
                        var cleanText = System.Text.RegularExpressions.Regex.Replace(item, @"<[^>]*>", "", System.Text.RegularExpressions.RegexOptions.None, TimeSpan.FromSeconds(2)).Trim();
                        cleanText = System.Net.WebUtility.HtmlDecode(cleanText);
                        cleanText = System.Text.RegularExpressions.Regex.Replace(cleanText, @"^[a-zA-Z0-9\-\.\)]+\s*[-–—]?\s*", "", System.Text.RegularExpressions.RegexOptions.None, TimeSpan.FromSeconds(2)).Trim();
                        if (!string.IsNullOrWhiteSpace(cleanText))
                        {
                            result.Add(cleanText);
                        }
                    }
                }
                else
                {
                    var text = System.Text.RegularExpressions.Regex.Replace(item, @"^[a-zA-Z0-9\-\.\)]+\s*[-–—]?\s*", "", System.Text.RegularExpressions.RegexOptions.None, TimeSpan.FromSeconds(2)).Trim();
                    if (!string.IsNullOrWhiteSpace(text))
                    {
                        result.Add(text);
                    }
                }
            }

            return result;
        }

        public async Task<List<int>> SyncObjetivosAsync(int projectId, string? objetivoGeneral, List<string>? objetivos)
        {
            var generalOpt = await _context.InvObjetivosProyecto.FirstOrDefaultAsync(o => o.IdProyecto == projectId && o.EsGeneral);

            string descGeneral = !string.IsNullOrWhiteSpace(objetivoGeneral) ? objetivoGeneral : "Objetivo General por definir";
            if (descGeneral.Contains("<"))
            {
                descGeneral = System.Text.RegularExpressions.Regex.Replace(descGeneral, @"<[^>]*>", "", System.Text.RegularExpressions.RegexOptions.None, TimeSpan.FromSeconds(2)).Trim();
                descGeneral = System.Net.WebUtility.HtmlDecode(descGeneral);
            }

            if (generalOpt != null)
            {
                generalOpt.Descripcion = descGeneral;
            }
            else
            {
                generalOpt = new InvObjetivoProyecto
                {
                    IdProyecto = projectId,
                    Descripcion = descGeneral,
                    EsGeneral = true,
                    Orden = 0
                };
                _context.InvObjetivosProyecto.Add(generalOpt);
            }
            await _coreSubservice.SaveChangesWithConcurrencyResolutionAsync();
            int generalId = generalOpt.IdObjetivo;

            var ids = new List<int> { generalId };

            var parsedObjetivos = ParseObjetivosHtml(objetivos);
            if (parsedObjetivos.Count > 0)
            {
                var old = _context.InvObjetivosProyecto.Where(o => o.IdProyecto == projectId && !o.EsGeneral);
                _context.InvObjetivosProyecto.RemoveRange(old);

                int orden = 1;
                foreach (var obj in parsedObjetivos)
                {
                    _context.InvObjetivosProyecto.Add(new InvObjetivoProyecto
                    {
                        IdProyecto = projectId,
                        Descripcion = obj,
                        EsGeneral = false,
                        Orden = orden++
                    });
                }

                await _coreSubservice.SaveChangesWithConcurrencyResolutionAsync();

                var creadosIds = await _context.InvObjetivosProyecto
                    .Where(o => o.IdProyecto == projectId && !o.EsGeneral)
                    .OrderBy(o => o.Orden)
                    .Select(o => o.IdObjetivo)
                    .ToListAsync();

                ids.AddRange(creadosIds);
            }

            return ids;
        }

        public async Task SyncPresupuestoAsync(int projectId, List<RecursoNecesarioDto>? recursos)
        {
            if (recursos == null) return;

            var existing = await _context.InvPresupuestoItems
                .Include(p => p.InvGastos)
                .Where(p => p.IdProyecto == projectId)
                .OrderBy(p => p.IdItem)
                .ToListAsync();

            var matchedExistingIds = new HashSet<int>();

            foreach (var r in recursos)
            {
                if (string.IsNullOrWhiteSpace(r.Descripcion)) continue;

                decimal cantidad = decimal.TryParse(r.Cantidad, out var c) && c > 0 ? c : 1;
                decimal valorTotal = Math.Round(cantidad * r.CostoUnitario, 2);
                string detalle = r.Descripcion.Trim();

                var match = existing.FirstOrDefault(e =>
                    !matchedExistingIds.Contains(e.IdItem) &&
                    string.Equals(e.Detalle.Trim(), detalle, StringComparison.OrdinalIgnoreCase));

                if (match != null)
                {
                    matchedExistingIds.Add(match.IdItem);
                    decimal ejecutado = match.InvGastos.Sum(g => g.Monto);
                    match.Detalle = detalle;
                    match.Cantidad = cantidad;
                    match.ValorUnitario = r.CostoUnitario;
                    match.ValorTotal = Math.Max(valorTotal, ejecutado);
                    if (r.EsGastoCapital.HasValue) match.EsGastoCapital = r.EsGastoCapital.Value;
                    if (!string.IsNullOrWhiteSpace(r.IdPartida)) match.IdPartida = r.IdPartida.Trim();
                }
                else
                {
                    _context.InvPresupuestoItems.Add(new InvPresupuestoItem
                    {
                        IdProyecto = projectId,
                        Categoria = "Otros Gastos Operativos",
                        Detalle = detalle,
                        Cantidad = cantidad,
                        ValorUnitario = r.CostoUnitario,
                        ValorTotal = valorTotal,
                        EsGastoCapital = r.EsGastoCapital ?? false,
                        IdPartida = string.IsNullOrWhiteSpace(r.IdPartida) ? null : r.IdPartida.Trim()
                    });
                }
            }

            foreach (var oldItem in existing)
            {
                if (!matchedExistingIds.Contains(oldItem.IdItem) && oldItem.InvGastos.Count == 0)
                {
                    _context.InvPresupuestoItems.Remove(oldItem);
                }
            }
        }

        public async Task SyncMmlAsync(int projectId, List<MmlRowDto>? mml)
        {
            if (mml == null) return;

            var project = await _context.InvProyectos.FindAsync(projectId);
            if (project == null) return;

            var cleaned = mml
                .Where(r => !string.IsNullOrWhiteSpace(r.Resumen))
                .Select(r => new MmlRowDto
                {
                    Nivel = r.Nivel ?? "Desconocido",
                    Resumen = r.Resumen!.Trim(),
                    Indicadores = r.Indicadores,
                    Medios = r.Medios,
                    Supuestos = r.Supuestos
                })
                .ToList();

            project.MmlJson = cleaned.Count > 0
                ? System.Text.Json.JsonSerializer.Serialize(cleaned)
                : null;
        }

        public async Task SyncImpactosAsync(int projectId, ImpactoProyectoDto? impacto)
        {
            if (impacto == null) return;

            var project = await _context.InvProyectos.FindAsync(projectId);
            if (project == null) return;

            bool hasAny = !string.IsNullOrWhiteSpace(impacto.Social)
                || !string.IsNullOrWhiteSpace(impacto.Cientifico)
                || !string.IsNullOrWhiteSpace(impacto.Economico)
                || !string.IsNullOrWhiteSpace(impacto.Politico)
                || !string.IsNullOrWhiteSpace(impacto.Ambiental)
                || !string.IsNullOrWhiteSpace(impacto.Otro);

            project.ImpactosJson = hasAny
                ? System.Text.Json.JsonSerializer.Serialize(impacto)
                : null;
        }

        public async Task SyncProductosAsync(int projectId, List<ProductoEsperadoDto>? productos)
        {
            if (productos == null) return;

            var existing = await _context.InvProductos
                .Where(p => p.IdProyecto == projectId)
                .ToListAsync();

            var newTitulos = productos
                .Where(p => !string.IsNullOrWhiteSpace(p.Tipo))
                .Select(p => p.Tipo!.Trim())
                .ToHashSet();

            var toDelete = existing.Where(e => !newTitulos.Contains(e.Titulo.Trim())).ToList();
            _context.InvProductos.RemoveRange(toDelete);

            var existingTitulos = existing.Select(e => e.Titulo.Trim()).ToHashSet();

            foreach (var p in productos)
            {
                if (string.IsNullOrWhiteSpace(p.Tipo)) continue;
                if (existingTitulos.Contains(p.Tipo.Trim())) continue;

                var cat = await _context.InvCatTipoProductos.FirstOrDefaultAsync(c => c.Nombre == p.Tipo);
                _context.InvProductos.Add(new InvProducto
                {
                    Uuid = Guid.NewGuid().ToString(),
                    IdProyecto = projectId,
                    IdTipoProducto = cat?.IdTipoProducto ?? 1,
                    Titulo = p.Tipo,
                    Cantidad = int.TryParse(p.Cantidad, out var cant) ? cant : 1
                });
            }
        }

        public async Task SyncCronogramaAsync(int projectId, List<int> objetivosCreadosIds, List<ActividadCronogramaDto>? cronograma)
        {
            if (cronograma == null) return;

            var oldActivities = await _context.InvCronogramas
                .Where(c => c.IdProyecto == projectId)
                .OrderBy(c => c.NumeroActividad)
                .ThenBy(c => c.IdActividad)
                .ToListAsync();

            var matchedOldIds = new HashSet<int>();
            int defaultObjetivoId = objetivosCreadosIds.FirstOrDefault();

            foreach (var act in cronograma)
            {
                if (string.IsNullOrWhiteSpace(act.Actividad)) continue;

                int dbObjetivoId = defaultObjetivoId;
                if (act.IdObjetivo.HasValue && objetivosCreadosIds.Count > 0)
                {
                    int index = act.IdObjetivo.Value;
                    if (index >= 0 && index < objetivosCreadosIds.Count)
                    {
                        dbObjetivoId = objetivosCreadosIds[index];
                    }
                }

                string descTrim = act.Actividad.Trim();
                var match = oldActivities.FirstOrDefault(o =>
                    !matchedOldIds.Contains(o.IdActividad) &&
                    (string.Equals(o.Descripcion.Trim(), descTrim, StringComparison.OrdinalIgnoreCase) ||
                     (act.Numero > 0 && o.NumeroActividad == act.Numero)));

                if (match != null)
                {
                    matchedOldIds.Add(match.IdActividad);
                    match.IdObjetivo = dbObjetivoId;
                    match.NumeroActividad = act.Numero > 0 ? act.Numero : match.NumeroActividad;
                    match.Descripcion = descTrim;
                    match.RecursosNecesarios = act.RecursosNecesarios;
                    match.Responsable = act.Responsable;
                    match.Entregable = act.Entregable;
                    match.Ponderacion = act.Ponderacion;
                    match.EsEntregableCaces = act.EsEntregableCaces ?? false;
                    match.FechaInicioPrevista = ProjectHelper.ParseDateOnly(act.FechaInicioPrevista);
                    match.FechaFinPrevista = ProjectHelper.ParseDateOnly(act.FechaFinPrevista);
                }
                else
                {
                    var nuevaAct = new InvCronograma
                    {
                        IdProyecto = projectId,
                        IdObjetivo = dbObjetivoId,
                        NumeroActividad = act.Numero,
                        Descripcion = descTrim,
                        RecursosNecesarios = act.RecursosNecesarios,
                        Responsable = act.Responsable,
                        Entregable = act.Entregable,
                        Ponderacion = act.Ponderacion,
                        EsEntregableCaces = act.EsEntregableCaces ?? false,
                        FechaInicioPrevista = ProjectHelper.ParseDateOnly(act.FechaInicioPrevista),
                        FechaFinPrevista = ProjectHelper.ParseDateOnly(act.FechaFinPrevista)
                    };
                    _context.InvCronogramas.Add(nuevaAct);
                }
            }

            foreach (var oldAct in oldActivities)
            {
                if (!matchedOldIds.Contains(oldAct.IdActividad) && oldAct.Progreso <= 0)
                {
                    _context.InvCronogramas.Remove(oldAct);
                }
            }
        }

        public async Task SyncBibliografiaAsync(int projectId, List<string>? biblio)
        {
            if (biblio == null) return;

            var project = await _context.InvProyectos.FindAsync(projectId);
            if (project == null) return;

            var cleaned = biblio
                .Where(b => !string.IsNullOrWhiteSpace(b))
                .Select(b => b.Trim())
                .Distinct()
                .ToList();

            project.BibliografiaJson = cleaned.Count > 0
                ? System.Text.Json.JsonSerializer.Serialize(cleaned)
                : null;
        }

        public async Task SyncRecursosDisponiblesAsync(int projectId, List<RecursoDisponibleDto>? recursos)
        {
            if (recursos == null) return;

            var project = await _context.InvProyectos.FindAsync(projectId);
            if (project == null) return;

            var cleaned = recursos
                .Where(r => !string.IsNullOrWhiteSpace(r.Descripcion))
                .Select(r => new RecursoDisponibleDto
                {
                    Descripcion = r.Descripcion!.Trim(),
                    Cantidad = r.Cantidad,
                    Fuente = r.Fuente
                })
                .ToList();

            project.RecursosDisponiblesJson = cleaned.Count > 0
                ? System.Text.Json.JsonSerializer.Serialize(cleaned)
                : null;
        }
    }
}
