using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
using diitra_domain.Common.MultiSystem;

namespace diitra_infrastructure.data.models.Cowork
{
    /// <summary>
    /// Metadatos de secciones de un documento colaborativo.
    /// Permite rastrear el estado de cada sección de un informe o proyecto.
    /// </summary>
    [Table("doc_documentos_secciones_metadata")]
    public class InvDocumentoSeccionMetadata : ISystemScopedEntity
    {
        [Key]
        [Column("idMetadata")]
        [JsonPropertyName("idMetadata")]
        public int IdMetadata { get; set; }

        [Column("id_sistema")]
        public int IdSistema { get; set; } = SistemaIds.Diitra;

        [Column("instanceUuid", TypeName = "varchar(100)")]
        [Required, MaxLength(100)]
        [JsonPropertyName("documentoUuid")]
        public string DocumentoUuid { get; set; } = string.Empty;

        [Column("sectionName")]
        [Required, MaxLength(100)]
        [JsonPropertyName("seccionNombre")]
        public string SeccionNombre { get; set; } = string.Empty;

        [Column("status")]
        [Required, MaxLength(50)]
        [JsonPropertyName("estado")]
        public string Estado { get; set; } = "Borrador";

        [Column("lastUserUuid", TypeName = "varchar(36)")]
        [MaxLength(36)]
        [JsonPropertyName("ultimoUsuarioUuid")]
        public string? UltimoUsuarioUuid { get; set; }

        /// <summary>Nombre legible del último usuario que actualizó esta sección.</summary>
        [Column("lastUserName")]
        [MaxLength(255)]
        [JsonPropertyName("ultimoNombreUsuario")]
        public string? UltimoNombreUsuario { get; set; }

        [Column("actualizadoEn")]
        public DateTime ActualizadoEn { get; set; } = DateTime.UtcNow;
    }

    [Table("doc_collaboration_comments")]
    public class InvCollaborationComment : ISystemScopedEntity
    {
        [Key]
        [Column("idComment")]
        [JsonPropertyName("idComentario")]
        public int IdComentario { get; set; }

        [Column("id_sistema")]
        public int IdSistema { get; set; } = SistemaIds.Diitra;

        [Column("instanceUuid", TypeName = "varchar(100)")]
        [Required, MaxLength(100)]
        [JsonPropertyName("documentoUuid")]
        public string DocumentoUuid { get; set; } = string.Empty;

        [Column("userUuid", TypeName = "varchar(36)")]
        [Required, MaxLength(36)]
        [JsonPropertyName("usuarioUuid")]
        public string UsuarioUuid { get; set; } = string.Empty;

        [Column("userName")]
        [Required, MaxLength(255)]
        [JsonPropertyName("nombreUsuario")]
        public string NombreUsuario { get; set; } = string.Empty;

        [Column("content", TypeName = "text")]
        [Required]
        [JsonPropertyName("contenido")]
        public string Contenido { get; set; } = string.Empty;

        [Column("parentId")]
        [JsonPropertyName("idPadre")]
        public int? IdPadre { get; set; }

        [Column("lecturas", TypeName = "json")]
        [JsonPropertyName("lecturasJson")]
        public string? LecturasJson { get; set; }

        [NotMapped]
        [JsonPropertyName("lecturas")]
        public List<CollaborationCommentReadItem> Lecturas
        {
            get
            {
                if (string.IsNullOrWhiteSpace(LecturasJson)) return new List<CollaborationCommentReadItem>();
                try
                {
                    return System.Text.Json.JsonSerializer.Deserialize<List<CollaborationCommentReadItem>>(LecturasJson) 
                           ?? new List<CollaborationCommentReadItem>();
                }
                catch
                {
                    return new List<CollaborationCommentReadItem>();
                }
            }
            set
            {
                LecturasJson = value != null ? System.Text.Json.JsonSerializer.Serialize(value) : null;
            }
        }

        [Column("creadoEn")]
        [JsonPropertyName("creadoEn")]
        public DateTime CreadoEn { get; set; } = DateTime.UtcNow;

        [ForeignKey(nameof(IdPadre))]
        public virtual InvCollaborationComment? Padre { get; set; }
    }

    public class CollaborationCommentReadItem
    {
        [JsonPropertyName("usuarioUuid")]
        public string UsuarioUuid { get; set; } = string.Empty;

        [JsonPropertyName("nombreUsuario")]
        public string NombreUsuario { get; set; } = string.Empty;

        [JsonPropertyName("leidoEn")]
        public DateTime LeidoEn { get; set; } = DateTime.UtcNow;
    }
}
