using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using diitra_domain.Common.MultiSystem;

namespace diitra_infrastructure.data.models
{
    [Table("doc_config_general")]
    public class InvConfigGeneral : ISystemScopedEntity
    {
        [Column("id_sistema")]
        public int IdSistema { get; set; } = SistemaIds.Diitra;

        [MaxLength(100)]
        public string Clave { get; set; } = null!;

        [Required]
        public string Valor { get; set; } = null!;

        [MaxLength(255)]
        public string? Descripcion { get; set; }
    }
}
