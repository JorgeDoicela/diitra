using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace diitra_application.Common.Academic;

/// <summary>
/// Categorías institucionales canónicas de personal SIGAFI para el módulo DIITRA.
/// </summary>
public enum SigafiDirectoryScope
{
    /// <summary>Todo el personal activo del ISTPET (excluye personal exclusivo de Escuela de Conducción).</summary>
    AllIstpet = 0,
    /// <summary>Planta docente activa del ISTPET.</summary>
    Docentes = 1,
    /// <summary>Personal administrativo, de gestión y autoridades activas del ISTPET.</summary>
    Administrativos = 2,
    /// <summary>Autoridades y departamentos estratégicos (Rectorado, Vicerrectorado, Comunicación, Calidad, Directores/Coordinadores).</summary>
    AutoridadesYDepartamentos = 3,
    /// <summary>Docentes activos del ISTPET con horas efectivas (> 0) de investigación en el periodo.</summary>
    DocentesConHorasInvestigacion = 4
}

/// <summary>
/// Resumen determinista del contrato vigente principal de una persona en SIGAFI.
/// </summary>
public sealed class SigafiContractSummaryDto
{
    public int IdContrato { get; init; }
    public string IdProfesor { get; init; } = string.Empty;
    public int? IdInstitucionesInstituto { get; init; }
    public int? IdTipoFuncionario { get; init; }
    public string? Departamento { get; init; }
    public string? CargoInstituto { get; init; }
    public string? TipoContrato { get; init; }
    public bool EsEscuelaConduccion { get; init; }
}

/// <summary>
/// Perfil deduplicado por cédula de una persona en el directorio institucional SIGAFI.
/// </summary>
public sealed class SigafiDirectoryPersonDto
{
    public string IdProfesor { get; init; } = string.Empty;
    public int? IdUsuario { get; init; }
    public string NombreCompleto { get; init; } = string.Empty;
    public string Email { get; init; } = string.Empty;
    public string? Departamento { get; init; }
    public string? CargoInstituto { get; init; }
    public string? TipoContrato { get; init; }
    public bool EsDocenteIstpet { get; init; }
    public bool EsAdministrativoIstpet { get; init; }
    public bool EsAutoridadOGestion { get; init; }
    public decimal HorasInvestigacion { get; init; }
    public bool TieneHorasInvestigacion => HorasInvestigacion > 0m;
}

/// <summary>
/// Fuente única de verdad (solo lectura sobre SIGAFI) para resolver el directorio institucional:
/// clasificación determinista Docente / Administrativo / Autoridad, selección de contrato principal
/// ante múltiples contratos activos, exclusión de Escuela de Conducción y resolución de email.
/// </summary>
public interface ISigafiDirectoryService
{
    /// <summary>ID de institución correspondiente al ISTPET en `instituciones_instituto`.</summary>
    const int IstpetInstitutionId = 1;

    /// <summary>ID de institución correspondiente a Escuela de Conducción en `instituciones_instituto`.</summary>
    const int DrivingSchoolInstitutionId = 2;

    /// <summary>
    /// Resuelve de forma determinista el contrato vigente principal por cédula
    /// (priorizando contratos del ISTPET, `esActivo = 1`, completitud y fecha más reciente).
    /// </summary>
    Task<IReadOnlyDictionary<string, SigafiContractSummaryDto>> GetPrimaryContractsAsync(
        IEnumerable<string> cedulas,
        CancellationToken ct = default);

    /// <summary>
    /// Devuelve el directorio institucional deduplicado por cédula para el alcance solicitado,
    /// excluyendo automáticamente personal exclusivo de Escuela de Conducción.
    /// </summary>
    Task<IReadOnlyList<SigafiDirectoryPersonDto>> GetInstitutionalDirectoryAsync(
        SigafiDirectoryScope scope,
        string? periodId = null,
        CancellationToken ct = default);

    /// <summary>
    /// Resuelve de forma canónica el correo de contacto priorizando correo institucional válido.
    /// </summary>
    string ResolveContactEmail(
        string? profEmailInstitucional,
        string? profEmailPersonal,
        string? userEmailInstitucional);
}
