using System;
using diitra_domain.Common.MultiSystem;

namespace diitra_infrastructure.data.models
{
    public partial class InvEmailTemplate : ISystemScopedEntity
    {
        public int IdEmailTemplate { get; set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;
        public string Uuid { get; set; } = null!;
        public string Codigo { get; set; } = null!;
        public string Nombre { get; set; } = null!;
        public string? Descripcion { get; set; }
        public string Asunto { get; set; } = null!;
        public string CuerpoHtml { get; set; } = null!;
        public bool Activo { get; set; } = true;
        public DateTime FechaCreado { get; set; } = DateTime.UtcNow;
        public DateTime FechaActualizado { get; set; } = DateTime.UtcNow;
    }
}
