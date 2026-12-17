using System;
using diitra_domain.Identity.Entities;

namespace diitra_infrastructure.data.models;

/// <summary>
/// Solicitudes formales de cambio de equipo de un proyecto (ALTA, BAJA, CAMBIO_DIRECTOR, CAMBIO_GRUPO).
/// Desacoplado de InvTrazabilidadProyectos para preservar la inmutabilidad del hash-chain.
/// </summary>
public partial class InvProyectoCambioEquipo
{
    public int IdCambioEquipo { get; set; }
    public string Uuid { get; set; } = null!;
    public int IdProyecto { get; set; }
    public string Tipo { get; set; } = null!;
    public string Estado { get; set; } = "PENDIENTE";
    public string? CedulaObjetivo { get; set; }
    public string? RolPropuesto { get; set; }
    public string Motivo { get; set; } = null!;
    public string? ResolucionReferencia { get; set; }
    public string? ResolucionAprobacion { get; set; }
    public string? Observacion { get; set; }
    public string? ObservacionRevision { get; set; }
    public int IdSolicitante { get; set; }
    public int? IdRevisor { get; set; }
    public DateTime FechaSolicitud { get; set; }
    public DateTime? FechaRevision { get; set; }
    public DateTime? FechaEfectiva { get; set; }

    public virtual InvProyecto IdProyectoNavigation { get; set; } = null!;
    public virtual User IdSolicitanteNavigation { get; set; } = null!;
    public virtual User? IdRevisorNavigation { get; set; }
}
