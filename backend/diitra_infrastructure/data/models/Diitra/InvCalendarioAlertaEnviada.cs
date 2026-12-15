using diitra_domain.Common.MultiSystem;

namespace diitra_infrastructure.data.models;

public partial class InvCalendarioAlertaEnviada : ISystemScopedEntity
{
    public int IdAlerta { get; set; }
    public int IdSistema { get; set; } = SistemaIds.Diitra;
    public string IdEventoCalendario { get; set; } = null!;
    public int IdUsuario { get; set; }
    public DateOnly FechaEvento { get; set; }
    public DateTime FechaEnvio { get; set; }
}
