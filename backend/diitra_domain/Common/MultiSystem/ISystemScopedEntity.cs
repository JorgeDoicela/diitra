namespace diitra_domain.Common.MultiSystem;

/// <summary>
/// Identificadores oficiales de sistemas registrados en la tabla institucional rbac_sistema (sigafi_es).
/// Se inicializan con sus valores estándar y se resuelven dinámicamente desde rbac_sistema al arrancar la API.
/// </summary>
public static class SistemaIds
{
    public static int Dosier { get; private set; } = 9;
    public static int Diitra { get; private set; } = 10;

    public static void ConfigureDosier(int idSistema)
    {
        if (idSistema > 0) Dosier = idSistema;
    }

    public static void ConfigureDiitra(int idSistema)
    {
        if (idSistema > 0) Diitra = idSistema;
    }
}

/// <summary>
/// Contrato para entidades compartidas en tablas doc_* que pertenecen a un sistema específico
/// mediante la columna id_sistema (FK -> rbac_sistema.idSistema).
/// </summary>
public interface ISystemScopedEntity
{
    int IdSistema { get; set; }
}
