namespace diitra_domain.Identity.Enums;

/// <summary>
/// Catálogo canónico de permisos (modulo:operacion) del sistema DIITRA en el RBAC de SIGAFI.
/// Convención institucional SIGAFI: módulos y operaciones en minúsculas (proyectos:ver, configuracion:editar, etc.).
/// </summary>
public static class Permissions
{
    // Módulo de Investigación y Proyectos
    public const string CrearProyecto = "proyectos:crear";
    public const string PostularProyecto = "proyectos:postular";
    public const string LiderarEquipo = "proyectos:editar";
    public const string GestionarPresupuesto = "proyectos:gestionar";
    public const string DescargarCertificados = "proyectos:reportes";
    public const string RegistrarBitacora = "proyectos:editar";

    // Módulo de Seguimiento
    public const string SubirInformeAvance = "proyectos:editar";
    public const string RegistrarProducto = "proyectos:editar";

    // Gestión Departamental (Administrador DIITRA)
    public const string CrearConvocatoria = "convocatorias:crear";
    public const string DecidirProyecto = "proyectos:aprobar";
    public const string AsignarRevisores = "proyectos:asignar";
    public const string SupervisarGlobal = "configuracion:ver";
    public const string FirmarDigitalmente = "proyectos:aprobar";
    public const string GenerarReporteCaces = "configuracion:reportes";

    // Evaluación por Pares (Revisores)
    public const string AccederAnonimo = "proyectos:ver";
    public const string CompletarRubrica = "proyectos:editar";
    public const string EmitirDictamen = "proyectos:aprobar";

    // Administración y TI
    public const string GestionarUsuarios = "usuarios:ver";
    public const string ConfigurarPeriodos = "configuracion:editar";
    public const string GestionarRespaldos = "configuracion:editar";
}
