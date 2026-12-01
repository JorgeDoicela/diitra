using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;

namespace diitra_infrastructure.data.models;

public partial class InvRubrica
{
    public int IdRubrica { get; set; }
    public string Nombre { get; set; } = null!;
    public string? Descripcion { get; set; }
    public string Version { get; set; } = "1.0";
    public bool Activo { get; set; } = true;
    public DateTime FechaRegistro { get; set; } = DateTime.Now;
    public string? CriteriosJson { get; set; }

    public List<RubricaCriterioItem> GetCriterios()
    {
        if (string.IsNullOrWhiteSpace(CriteriosJson)) return new List<RubricaCriterioItem>();
        try
        {
            return JsonSerializer.Deserialize<List<RubricaCriterioItem>>(
                CriteriosJson,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }
            ) ?? new List<RubricaCriterioItem>();
        }
        catch
        {
            return new List<RubricaCriterioItem>();
        }
    }

    public void SetCriterios(IEnumerable<RubricaCriterioItem> items)
    {
        var list = items?.ToList() ?? new List<RubricaCriterioItem>();
        CriteriosJson = list.Count > 0 ? JsonSerializer.Serialize(list) : null;
    }
}

public class RubricaCriterioItem
{
    public int IdCriterio { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string? Descripcion { get; set; }
    public decimal PesoPorcentaje { get; set; }
    public int Orden { get; set; }
}
