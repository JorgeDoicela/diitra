using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;

namespace diitra_infrastructure.Common.Academic;

/// <summary>
/// Implementación centralizada y de solo lectura sobre el directorio de personal de SIGAFI
/// (`profesores`, `contratos`, `departamentos`, `cargo_instituto`, `profesores_carreras_periodos`, `usuarios`).
/// Resuelve múltiples contratos activos de forma determinista y separa limpiamente personal ISTPET
/// de Escuela de Conducción.
/// </summary>
public sealed class SigafiDirectoryService : ISigafiDirectoryService
{
    // IDs reales verificados en `sigafi_es.tipo_funcionario`
    private const int TipoFuncAcademia = 1;
    private const int TipoFuncAdminIstpet = 2;
    private const int TipoFuncServiciosIstpet = 6;
    private const int TipoFuncComisionServicios = 8;

    private static readonly HashSet<int> DrivingSchoolTipoFuncionarioIds = new() { 3, 4, 5, 7 };
    private static readonly HashSet<int> IstpetAdminTipoFuncionarioIds = new()
    {
        TipoFuncAdminIstpet,
        TipoFuncServiciosIstpet,
        TipoFuncComisionServicios
    };

    private static readonly string[] AuthorityDeptKeywords =
    {
        "rector", "vicerrector", "vicerector", "comunicaci", "investiga", "calidad", "vinculaci"
    };

    private static readonly string[] AuthorityCargoKeywords =
    {
        "rector", "vicerrector", "vicerector", "director", "coordinador"
    };

    private static readonly string[] TeachingDeptNames =
    {
        "DOCENCIA", "ACADEMIA"
    };

    private readonly DiitraContext _context;
    private readonly ISigafiAcademicService _sigafiAcademicService;

    public SigafiDirectoryService(
        DiitraContext context,
        ISigafiAcademicService? sigafiAcademicService = null)
    {
        _context = context;
        _sigafiAcademicService = sigafiAcademicService ?? new SigafiAcademicService(context);
    }

    public async Task<IReadOnlyDictionary<string, SigafiContractSummaryDto>> GetPrimaryContractsAsync(
        IEnumerable<string> cedulas,
        CancellationToken ct = default)
    {
        var normalized = new HashSet<string>(
            cedulas.Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => c.Trim()),
            StringComparer.OrdinalIgnoreCase);

        var result = new Dictionary<string, SigafiContractSummaryDto>(StringComparer.OrdinalIgnoreCase);
        if (normalized.Count == 0)
            return result;

        var rawContracts = await _context.Contratos
            .AsNoTracking()
            .Where(c => (c.EsActivo == 1 || c.EsActivo == null) && normalized.Contains(c.IdProfesor))
            .Select(c => new ContractProjection
            {
                IdContrato = c.IdContrato,
                IdProfesor = c.IdProfesor,
                IdInstitucionesInstituto = c.IdInstitucionesInstituto,
                EsActivo = c.EsActivo,
                FechaInicio = c.FechaInicio,
                IdTipoFuncionario = c.CargoInstitutoNavigation != null ? (int?)c.CargoInstitutoNavigation.IdTipoFuncionario : null,
                Departamento = c.DepartamentoNavigation != null ? c.DepartamentoNavigation.NombreDepartamento : null,
                CargoInstituto = c.CargoInstitutoNavigation != null ? c.CargoInstitutoNavigation.Nombre : null,
                TipoContrato = c.TipoContratoNavigation != null ? c.TipoContratoNavigation.Nombre : null
            })
            .ToListAsync(ct);

        foreach (var group in rawContracts.GroupBy(c => c.IdProfesor.Trim(), StringComparer.OrdinalIgnoreCase))
        {
            var primary = SelectPrimaryContract(group);
            if (primary != null)
            {
                result[group.Key] = ToSummary(primary);
            }
        }

        return result;
    }

    public async Task<IReadOnlyList<SigafiDirectoryPersonDto>> GetInstitutionalDirectoryAsync(
        SigafiDirectoryScope scope,
        string? periodId = null,
        CancellationToken ct = default)
    {
        // 1. Horas de investigación del periodo (1 consulta indexada desde la SSOT)
        var researchHoursByCedula = await _sigafiAcademicService.GetTeachersWithResearchHoursAsync(periodId, ct);

        // Atajo eficiente cuando solo se piden docentes con horas de investigación
        if (scope == SigafiDirectoryScope.DocentesConHorasInvestigacion && researchHoursByCedula.Count == 0)
        {
            return Array.Empty<SigafiDirectoryPersonDto>();
        }

        // 2. Profesores activos (filtrados a las cédulas con horas si el scope es DocentesConHorasInvestigacion)
        IQueryable<Profesore> profQuery = _context.Profesores.AsNoTracking().Where(p => p.Activo == 1);
        if (scope == SigafiDirectoryScope.DocentesConHorasInvestigacion)
        {
            var cedulasConHoras = researchHoursByCedula.Keys.ToList();
            profQuery = profQuery.Where(p => cedulasConHoras.Contains(p.IdProfesor));
        }

        var activeProfs = await profQuery
            .Select(p => new
            {
                p.IdProfesor,
                p.PrimerNombre,
                p.SegundoNombre,
                p.PrimerApellido,
                p.SegundoApellido,
                p.EmailInstitucional,
                p.Email,
                p.Tipo,
                p.FechaRetiro
            })
            .ToListAsync(ct);

        if (activeProfs.Count == 0)
            return Array.Empty<SigafiDirectoryPersonDto>();

        var profCedulas = activeProfs
            .Select(p => p.IdProfesor.Trim())
            .Where(c => !string.IsNullOrEmpty(c))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        // 3. Contratos activos, carreras vinculadas y cuentas de usuario en 3 consultas batch (cero N+1)
        var contracts = await _context.Contratos
            .AsNoTracking()
            .Where(c => (c.EsActivo == 1 || c.EsActivo == null) && profCedulas.Contains(c.IdProfesor))
            .Select(c => new ContractProjection
            {
                IdContrato = c.IdContrato,
                IdProfesor = c.IdProfesor,
                IdInstitucionesInstituto = c.IdInstitucionesInstituto,
                EsActivo = c.EsActivo,
                FechaInicio = c.FechaInicio,
                IdTipoFuncionario = c.CargoInstitutoNavigation != null ? (int?)c.CargoInstitutoNavigation.IdTipoFuncionario : null,
                Departamento = c.DepartamentoNavigation != null ? c.DepartamentoNavigation.NombreDepartamento : null,
                CargoInstituto = c.CargoInstitutoNavigation != null ? c.CargoInstitutoNavigation.Nombre : null,
                TipoContrato = c.TipoContratoNavigation != null ? c.TipoContratoNavigation.Nombre : null
            })
            .ToListAsync(ct);

        var careerLinks = await _context.ProfesoresCarrerasPeriodos
            .AsNoTracking()
            .Where(pc => (pc.EsActivo == 1 || pc.EsActivo == null) && profCedulas.Contains(pc.IdProfesor))
            .Select(pc => new
            {
                IdProfesor = pc.IdProfesor,
                EsInstituto = pc.IdCarreraNavigation != null ? pc.IdCarreraNavigation.EsInstituto : null
            })
            .ToListAsync(ct);

        var linkedUsers = await _context.Users
            .AsNoTracking()
            .Where(u => u.Activo
                        && u.IdSigafi != null
                        && (u.TablaSigafi == null || u.TablaSigafi != "alumno")
                        && profCedulas.Contains(u.IdSigafi))
            .Select(u => new
            {
                u.IdUsuario,
                u.IdSigafi,
                u.EmailInstitucional,
                u.Administrador
            })
            .ToListAsync(ct);

        var contractsByCedula = contracts
            .GroupBy(c => c.IdProfesor.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);

        var careersByCedula = careerLinks
            .GroupBy(c => c.IdProfesor.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);

        var usersByCedula = linkedUsers
            .GroupBy(u => u.IdSigafi!.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(
                g => g.Key,
                g => g.OrderByDescending(u => u.Administrador).ThenBy(u => u.IdUsuario).First(),
                StringComparer.OrdinalIgnoreCase);

        var directory = new List<SigafiDirectoryPersonDto>();

        foreach (var prof in activeProfs
            .GroupBy(p => p.IdProfesor.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .OrderBy(p => p.PrimerApellido)
            .ThenBy(p => p.PrimerNombre))
        {
            var cedula = prof.IdProfesor.Trim();
            contractsByCedula.TryGetValue(cedula, out var personContracts);
            personContracts ??= new List<ContractProjection>();

            careersByCedula.TryGetValue(cedula, out var personCareers);
            usersByCedula.TryGetValue(cedula, out var linkedUser);
            var researchHours = researchHoursByCedula.GetValueOrDefault(cedula, 0m);

            var hasIstpetContract = personContracts.Any(c => !IsDrivingSchoolContract(c));
            var hasDrivingSchoolContract = personContracts.Any(IsDrivingSchoolContract);
            var hasIstpetCareer = personCareers?.Any(c => c.EsInstituto == null || c.EsInstituto == 1) ?? false;
            var hasDrivingSchoolCareer = personCareers?.Any(c => c.EsInstituto == 0) ?? false;
            var isDrivingSchoolInstructorType = string.Equals(prof.Tipo?.Trim(), "I", StringComparison.OrdinalIgnoreCase);

            // Exclusión estricta: si solo pertenece a Escuela de Conducción sin ningún vínculo ISTPET, queda fuera de DIITRA
            var isOnlyDrivingSchool =
                (hasDrivingSchoolContract || hasDrivingSchoolCareer || isDrivingSchoolInstructorType) &&
                !hasIstpetContract &&
                !hasIstpetCareer &&
                researchHours <= 0m;

            if (isOnlyDrivingSchool)
            {
                continue;
            }

            // Exclusión de personal retirado que no conserva contrato activo ni horas de investigación vigentes
            if (personContracts.Count == 0 && prof.FechaRetiro.HasValue && researchHours <= 0m)
            {
                continue;
            }

            var istpetContracts = personContracts.Where(c => !IsDrivingSchoolContract(c)).ToList();
            var primaryContract = SelectPrimaryContract(istpetContracts);

            var hasTeachingContract = istpetContracts.Any(IsTeachingContract);
            var hasAdminContract = istpetContracts.Any(IsAdministrativeContract);
            var isAuthority = istpetContracts.Any(IsAuthorityOrManagementContract);

            var esDocenteIstpet = hasTeachingContract || hasIstpetCareer || researchHours > 0m;
            var esAdministrativoIstpet = hasAdminContract || isAuthority;

            // No promover automáticamente a Administrativos a cuentas sin contrato activo, sin vínculo docente y sin rol administrador
            if (!esDocenteIstpet && !esAdministrativoIstpet)
            {
                continue;
            }

            var matchesScope = scope switch
            {
                SigafiDirectoryScope.AllIstpet => true,
                SigafiDirectoryScope.Docentes => esDocenteIstpet,
                SigafiDirectoryScope.Administrativos => esAdministrativoIstpet,
                SigafiDirectoryScope.AutoridadesYDepartamentos => isAuthority,
                SigafiDirectoryScope.DocentesConHorasInvestigacion => researchHours > 0m,
                _ => true
            };

            if (!matchesScope)
                continue;

            var displayContract = scope switch
            {
                SigafiDirectoryScope.Administrativos =>
                    SelectPrimaryContract(istpetContracts.Where(IsAdministrativeContract)) ?? primaryContract,
                SigafiDirectoryScope.AutoridadesYDepartamentos =>
                    SelectPrimaryContract(istpetContracts.Where(IsAuthorityOrManagementContract)) ?? primaryContract,
                SigafiDirectoryScope.Docentes or SigafiDirectoryScope.DocentesConHorasInvestigacion =>
                    SelectPrimaryContract(istpetContracts.Where(IsTeachingContract)) ?? primaryContract,
                _ => primaryContract
            };

            var fullName = string.Join(" ", new[]
            {
                prof.PrimerNombre,
                prof.SegundoNombre,
                prof.PrimerApellido,
                prof.SegundoApellido
            }.Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => s!.Trim()));

            directory.Add(new SigafiDirectoryPersonDto
            {
                IdProfesor = cedula,
                IdUsuario = linkedUser?.IdUsuario,
                NombreCompleto = fullName,
                Email = ResolveContactEmail(prof.EmailInstitucional, prof.Email, linkedUser?.EmailInstitucional),
                Departamento = displayContract?.Departamento,
                CargoInstituto = displayContract?.CargoInstituto,
                TipoContrato = displayContract?.TipoContrato,
                EsDocenteIstpet = esDocenteIstpet,
                EsAdministrativoIstpet = esAdministrativoIstpet,
                EsAutoridadOGestion = isAuthority,
                HorasInvestigacion = researchHours
            });
        }

        return directory;
    }

    public string ResolveContactEmail(
        string? profEmailInstitucional,
        string? profEmailPersonal,
        string? userEmailInstitucional)
    {
        static string? Clean(string? value)
        {
            if (string.IsNullOrWhiteSpace(value)) return null;
            var trimmed = value.Trim();
            return trimmed.Contains('@') ? trimmed : null;
        }

        return Clean(userEmailInstitucional)
            ?? Clean(profEmailInstitucional)
            ?? Clean(profEmailPersonal)
            ?? string.Empty;
    }

    private static bool IsDrivingSchoolContract(ContractProjection c)
    {
        if (c.IdInstitucionesInstituto == ISigafiDirectoryService.DrivingSchoolInstitutionId)
            return true;

        if (c.IdTipoFuncionario.HasValue && DrivingSchoolTipoFuncionarioIds.Contains(c.IdTipoFuncionario.Value))
            return true;

        if (!string.IsNullOrWhiteSpace(c.CargoInstituto) &&
            c.CargoInstituto.Contains("conducci", StringComparison.OrdinalIgnoreCase))
            return true;

        if (!string.IsNullOrWhiteSpace(c.Departamento) &&
            c.Departamento.Contains("conducci", StringComparison.OrdinalIgnoreCase))
            return true;

        return false;
    }

    private static bool IsTeachingContract(ContractProjection c)
    {
        if (IsDrivingSchoolContract(c)) return false;

        // Personal con tipo_funcionario administrativo/servicios/comisión nunca es contrato docente aunque esté en ACADEMIA
        if (c.IdTipoFuncionario.HasValue && IstpetAdminTipoFuncionarioIds.Contains(c.IdTipoFuncionario.Value))
            return false;

        if (c.IdTipoFuncionario == TipoFuncAcademia)
        {
            // Vicerrector/a está bajo tipo_funcionario=Academia en SIGAFI, pero es autoridad/gestión
            if (!string.IsNullOrWhiteSpace(c.CargoInstituto) &&
                c.CargoInstituto.Contains("vicerrector", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }
            return true;
        }

        if (!string.IsNullOrWhiteSpace(c.Departamento) &&
            TeachingDeptNames.Any(d => c.Departamento.Equals(d, StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }

        if (!string.IsNullOrWhiteSpace(c.CargoInstituto) &&
            (c.CargoInstituto.Contains("profesor", StringComparison.OrdinalIgnoreCase) ||
             c.CargoInstituto.Contains("docente", StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }

        return false;
    }

    private static bool IsAdministrativeContract(ContractProjection c)
    {
        if (IsDrivingSchoolContract(c)) return false;

        if (c.IdTipoFuncionario.HasValue && IstpetAdminTipoFuncionarioIds.Contains(c.IdTipoFuncionario.Value))
            return true;

        if (IsAuthorityOrManagementContract(c))
            return true;

        // Profesores puros (tipo_funcionario=Academia sin cargo de autoridad) no son administrativos aunque su departamento diga SERVICIOS
        if (c.IdTipoFuncionario == TipoFuncAcademia)
            return false;

        // Fallback cuando el contrato no tiene tipo_funcionario definido: departamento institucional distinto de docencia
        if (!string.IsNullOrWhiteSpace(c.Departamento) &&
            !TeachingDeptNames.Any(d => c.Departamento.Equals(d, StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }

        return false;
    }

    private static bool IsAuthorityOrManagementContract(ContractProjection c)
    {
        if (IsDrivingSchoolContract(c)) return false;

        if (!string.IsNullOrWhiteSpace(c.Departamento) &&
            AuthorityDeptKeywords.Any(k => c.Departamento.Contains(k, StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }

        if (!string.IsNullOrWhiteSpace(c.CargoInstituto) &&
            AuthorityCargoKeywords.Any(k => c.CargoInstituto.Contains(k, StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }

        return false;
    }

    private static ContractProjection? SelectPrimaryContract(IEnumerable<ContractProjection> contracts)
    {
        return contracts
            .OrderByDescending(c => !IsDrivingSchoolContract(c))
            .ThenByDescending(c => c.EsActivo == 1)
            .ThenByDescending(c => !string.IsNullOrWhiteSpace(c.Departamento) && !string.IsNullOrWhiteSpace(c.CargoInstituto))
            .ThenByDescending(c => c.FechaInicio ?? DateOnly.MinValue)
            .ThenByDescending(c => c.IdContrato)
            .FirstOrDefault();
    }

    private static SigafiContractSummaryDto ToSummary(ContractProjection c) => new()
    {
        IdContrato = c.IdContrato,
        IdProfesor = c.IdProfesor.Trim(),
        IdInstitucionesInstituto = c.IdInstitucionesInstituto,
        IdTipoFuncionario = c.IdTipoFuncionario,
        Departamento = c.Departamento,
        CargoInstituto = c.CargoInstituto,
        TipoContrato = c.TipoContrato,
        EsEscuelaConduccion = IsDrivingSchoolContract(c)
    };

    private sealed class ContractProjection
    {
        public int IdContrato { get; init; }
        public string IdProfesor { get; init; } = string.Empty;
        public int? IdInstitucionesInstituto { get; init; }
        public sbyte? EsActivo { get; init; }
        public DateOnly? FechaInicio { get; init; }
        public int? IdTipoFuncionario { get; init; }
        public string? Departamento { get; init; }
        public string? CargoInstituto { get; init; }
        public string? TipoContrato { get; init; }
    }
}
