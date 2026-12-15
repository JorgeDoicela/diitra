using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace diitra_infrastructure.data.models;

[Table("contratos")]
public class Contrato
{
    [Key]
    [Column("idContratos")]
    public int IdContrato { get; set; }

    [Column("idProfesor")]
    public string IdProfesor { get; set; } = string.Empty;

    [Column("idInstitucionesInstituto")]
    public int? IdInstitucionesInstituto { get; set; }

    [Column("idTiposContratos")]
    public int? IdTiposContratos { get; set; }

    [Column("fecha_inicio")]
    public DateOnly? FechaInicio { get; set; }

    [Column("esActivo")]
    public sbyte? EsActivo { get; set; }

    [Column("iddepartamentos")]
    public int? Iddepartamentos { get; set; }

    [Column("idCargoInstituto")]
    public int? IdCargoInstituto { get; set; }

    [ForeignKey("IdTiposContratos")]
    public virtual TiposContrato? TipoContratoNavigation { get; set; }

    [ForeignKey("Iddepartamentos")]
    public virtual Departamento? DepartamentoNavigation { get; set; }

    [ForeignKey("IdCargoInstituto")]
    public virtual CargoInstituto? CargoInstitutoNavigation { get; set; }
}
