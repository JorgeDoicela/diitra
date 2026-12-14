using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace diitra_infrastructure.data.models;

/// <summary>
/// Perfil de firma institucional compartido entre DIITRA y DOSIER (1 por usuario).
/// Mapeado a: doc_user_signature_profiles
/// </summary>
[Table("doc_user_signature_profiles")]
public class DocUserSignaturePerfil
{
    [Key]
    [Column("idPerfil")]
    public int IdPerfil { get; set; }

    [Column("uuid")]
    public string Uuid { get; set; } = Guid.NewGuid().ToString();

    [Column("idUsuario")]
    public int IdUsuario { get; set; }

    /// <summary>Data URI PNG en Base64 del trazo de firma (o ruta legada en disco).</summary>
    [Column("firma_imagen_b64")]
    public string? FirmaImagenB64 { get; set; }

    [Column("iniciales")]
    public string? Iniciales { get; set; }

    [Column("cargo")]
    public string? Cargo { get; set; }

    [Column("departamento")]
    public string? Departamento { get; set; }

    [Column("tipo_sello")]
    public string TipoSello { get; set; } = "completo";

    [Column("es_configurado")]
    public bool EsConfigurado { get; set; } = false;

    [Column("creado_en")]
    public DateTime CreadoEn { get; set; } = DateTime.UtcNow;

    [Column("actualizado_en")]
    public DateTime ActualizadoEn { get; set; } = DateTime.UtcNow;
}
