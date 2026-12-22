using System;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace diitra_tests.Common.Academic;

public class SigafiDirectoryServiceTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiDirectory")]
    public async Task GetPrimaryContractsAsync_MultiplesContratosActivos_PriorizaIstpetYMasReciente()
    {
        await using var context = CreateInMemoryContext(nameof(GetPrimaryContractsAsync_MultiplesContratosActivos_PriorizaIstpetYMasReciente));

        context.Departamentos.AddRange(
            new Departamento { Iddepartamentos = 1, NombreDepartamento = "DOCENCIA" },
            new Departamento { Iddepartamentos = 2, NombreDepartamento = "ESCUELA DE CONDUCCIÓN" },
            new Departamento { Iddepartamentos = 3, NombreDepartamento = "INVESTIGACIÓN" }
        );
        context.Set<CargoInstituto>().AddRange(
            new CargoInstituto { IdCargoInstituto = 1, Nombre = "PROFESOR", IdTipoFuncionario = 1 },
            new CargoInstituto { IdCargoInstituto = 2, Nombre = "DOCENTE ESC. COND", IdTipoFuncionario = 4 },
            new CargoInstituto { IdCargoInstituto = 3, Nombre = "DIRECTOR DE INVESTIGACIÓN", IdTipoFuncionario = 2 }
        );
        context.Set<TiposContrato>().Add(new TiposContrato { IdTiposContratos = 1, Nombre = "TIEMPO COMPLETO" });

        context.Contratos.AddRange(
            // Contrato de Escuela de Conducción con fecha más nueva: debe perder frente a contratos del ISTPET
            new Contrato
            {
                IdContrato = 103,
                IdProfesor = "1700000001",
                IdInstitucionesInstituto = ISigafiDirectoryService.DrivingSchoolInstitutionId,
                EsActivo = 1,
                FechaInicio = new DateOnly(2026, 5, 1),
                Iddepartamentos = 2,
                IdCargoInstituto = 2,
                IdTiposContratos = 1
            },
            // Contrato ISTPET más antiguo
            new Contrato
            {
                IdContrato = 101,
                IdProfesor = "1700000001",
                IdInstitucionesInstituto = ISigafiDirectoryService.IstpetInstitutionId,
                EsActivo = 1,
                FechaInicio = new DateOnly(2024, 1, 15),
                Iddepartamentos = 1,
                IdCargoInstituto = 1,
                IdTiposContratos = 1
            },
            // Contrato ISTPET más reciente y completo: debe ganar deterministamente
            new Contrato
            {
                IdContrato = 102,
                IdProfesor = "1700000001",
                IdInstitucionesInstituto = ISigafiDirectoryService.IstpetInstitutionId,
                EsActivo = 1,
                FechaInicio = new DateOnly(2026, 2, 1),
                Iddepartamentos = 3,
                IdCargoInstituto = 3,
                IdTiposContratos = 1
            }
        );
        await context.SaveChangesAsync();

        var sut = new SigafiDirectoryService(context);
        var contracts = await sut.GetPrimaryContractsAsync(["1700000001"]);

        Assert.Single(contracts);
        var primary = contracts["1700000001"];
        Assert.Equal(102, primary.IdContrato);
        Assert.Equal("INVESTIGACIÓN", primary.Departamento);
        Assert.Equal("DIRECTOR DE INVESTIGACIÓN", primary.CargoInstituto);
        Assert.False(primary.EsEscuelaConduccion);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiDirectory")]
    public async Task GetInstitutionalDirectoryAsync_ExcluyeExclusivosEscuelaConduccionYConservaMixtos()
    {
        await using var context = CreateInMemoryContext(nameof(GetInstitutionalDirectoryAsync_ExcluyeExclusivosEscuelaConduccionYConservaMixtos));

        context.Departamentos.AddRange(
            new Departamento { Iddepartamentos = 1, NombreDepartamento = "ACADEMIA" },
            new Departamento { Iddepartamentos = 2, NombreDepartamento = "ESCUELA DE CONDUCCIÓN" }
        );
        context.Set<CargoInstituto>().AddRange(
            new CargoInstituto { IdCargoInstituto = 1, Nombre = "PROFESOR", IdTipoFuncionario = 1 },
            new CargoInstituto { IdCargoInstituto = 2, Nombre = "DOCENTE", IdTipoFuncionario = 4 },
            new CargoInstituto { IdCargoInstituto = 3, Nombre = "INSTRUCTOR", IdTipoFuncionario = 5 }
        );

        context.Profesores.AddRange(
            new Profesore
            {
                IdProfesor = "1700000010",
                PrimerNombre = "Solo",
                PrimerApellido = "Conduccion",
                EmailInstitucional = "solo.conduccion@ejemplo.edu.ec",
                Activo = 1
            },
            new Profesore
            {
                IdProfesor = "1700000011",
                PrimerNombre = "Docente",
                PrimerApellido = "Mixto",
                EmailInstitucional = "docente.mixto@ejemplo.edu.ec",
                Activo = 1
            }
        );

        context.Contratos.AddRange(
            // Solo Escuela de Conducción (cargo "DOCENTE" con tipo_funcionario = 4)
            new Contrato
            {
                IdContrato = 201,
                IdProfesor = "1700000010",
                IdInstitucionesInstituto = ISigafiDirectoryService.DrivingSchoolInstitutionId,
                EsActivo = 1,
                Iddepartamentos = 2,
                IdCargoInstituto = 2
            },
            // Persona mixta: tiene contrato de Conducción y contrato en ACADEMIA (ISTPET)
            new Contrato
            {
                IdContrato = 202,
                IdProfesor = "1700000011",
                IdInstitucionesInstituto = ISigafiDirectoryService.DrivingSchoolInstitutionId,
                EsActivo = 1,
                Iddepartamentos = 2,
                IdCargoInstituto = 3
            },
            new Contrato
            {
                IdContrato = 203,
                IdProfesor = "1700000011",
                IdInstitucionesInstituto = ISigafiDirectoryService.IstpetInstitutionId,
                EsActivo = 1,
                Iddepartamentos = 1,
                IdCargoInstituto = 1
            }
        );
        await context.SaveChangesAsync();

        var sut = new SigafiDirectoryService(context);
        var docentes = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Docentes);
        var allIstpet = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.AllIstpet);

        Assert.Single(docentes);
        Assert.Equal("1700000011", docentes[0].IdProfesor);
        Assert.Equal("ACADEMIA", docentes[0].Departamento);
        Assert.DoesNotContain(allIstpet, p => p.IdProfesor == "1700000010");
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiDirectory")]
    public async Task GetInstitutionalDirectoryAsync_ClasificaScopesYRespetaDobleRolSinDuplicados()
    {
        await using var context = CreateInMemoryContext(nameof(GetInstitutionalDirectoryAsync_ClasificaScopesYRespetaDobleRolSinDuplicados));

        context.Periodos.Add(new Periodo
        {
            IdPeriodo = "2026-II",
            Detalle = "Octubre 2026 - Marzo 2027",
            EsInstituto = 1,
            Periodoactivoinstituto = 1
        });
        context.SubcategoriasActividades.Add(new SubcategoriasActividade
        {
            IdSubcategoria = 7,
            Subcategoria = "Investigación"
        });
        context.Departamentos.AddRange(
            new Departamento { Iddepartamentos = 1, NombreDepartamento = "DOCENCIA" },
            new Departamento { Iddepartamentos = 2, NombreDepartamento = "TALENTO HUMANO" },
            new Departamento { Iddepartamentos = 3, NombreDepartamento = "VICERRECTORADO" }
        );
        context.Set<CargoInstituto>().AddRange(
            new CargoInstituto { IdCargoInstituto = 1, Nombre = "PROFESOR", IdTipoFuncionario = 1 },
            new CargoInstituto { IdCargoInstituto = 2, Nombre = "ANALISTA ADMINISTRATIVO", IdTipoFuncionario = 2 },
            new CargoInstituto { IdCargoInstituto = 3, Nombre = "VICERRECTOR/A", IdTipoFuncionario = 1 }
        );

        context.Profesores.AddRange(
            new Profesore { IdProfesor = "1700000021", PrimerNombre = "Ana", PrimerApellido = "Docente", Email = "ana.personal@ejemplo.com", Activo = 1 },
            new Profesore { IdProfesor = "1700000022", PrimerNombre = "Luis", PrimerApellido = "Admin", EmailInstitucional = "luis.admin@ejemplo.edu.ec", Activo = 1 },
            new Profesore { IdProfesor = "1700000023", PrimerNombre = "Maria", PrimerApellido = "Autoridad", EmailInstitucional = "maria.autoridad@ejemplo.edu.ec", Activo = 1 }
        );

        context.Users.Add(new User
        {
            IdUsuario = 501,
            IdSigafi = "1700000021",
            Nombre = "Ana Docente",
            EmailInstitucional = "ana.docente@ejemplo.edu.ec",
            TablaSigafi = "profesor",
            Activo = true
        });

        context.Contratos.AddRange(
            new Contrato { IdContrato = 301, IdProfesor = "1700000021", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 1, IdCargoInstituto = 1 },
            new Contrato { IdContrato = 302, IdProfesor = "1700000022", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 2, IdCargoInstituto = 2 },
            new Contrato { IdContrato = 303, IdProfesor = "1700000023", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 3, IdCargoInstituto = 3 }
        );

        // Tanto Ana (docente) como Maria (vicerrectora) tienen horas de investigación en el periodo
        context.ProfesoresActividades.AddRange(
            new ProfesoresActividade { IdProfesor = "1700000021", IdSubcategoria = 7, IdPeriodo = "2026-II", HorasSemana = 6 },
            new ProfesoresActividade { IdProfesor = "1700000023", IdSubcategoria = 7, IdPeriodo = "2026-II", HorasSemana = 4 }
        );
        await context.SaveChangesAsync();

        var sut = new SigafiDirectoryService(context);

        var docentes = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Docentes, "2026-II");
        var admins = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Administrativos, "2026-II");
        var autoridades = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.AutoridadesYDepartamentos, "2026-II");
        var conHoras = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.DocentesConHorasInvestigacion, "2026-II");

        // Ana (docente) y Maria (autoridad con horas de investigación) están en Docentes y DocentesConHorasInvestigacion
        Assert.Equal(2, docentes.Count);
        Assert.Equal(2, conHoras.Count);
        Assert.DoesNotContain(docentes, p => p.IdProfesor == "1700000022");

        // Luis (admin) y Maria (autoridad) están en Administrativos; Ana (docente puro) no
        Assert.Equal(2, admins.Count);
        Assert.Contains(admins, p => p.IdProfesor == "1700000022");
        Assert.Contains(admins, p => p.IdProfesor == "1700000023");
        Assert.DoesNotContain(admins, p => p.IdProfesor == "1700000021");

        // Solo Maria es autoridad estratégica
        Assert.Single(autoridades);
        Assert.Equal("1700000023", autoridades[0].IdProfesor);

        // Resolución de email canónico: prioriza User.EmailInstitucional sobre Profesore.Email
        var ana = Assert.Single(docentes, p => p.IdProfesor == "1700000021");
        Assert.Equal("ana.docente@ejemplo.edu.ec", ana.Email);
        Assert.Equal(6m, ana.HorasInvestigacion);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiDirectory")]
    public void ResolveContactEmail_PriorizaInstitucionalYDescartaInvalidos()
    {
        using var context = CreateInMemoryContext(nameof(ResolveContactEmail_PriorizaInstitucionalYDescartaInvalidos));
        var sut = new SigafiDirectoryService(context);

        Assert.Equal(
            "usuario@istpet.edu.ec",
            sut.ResolveContactEmail("prof@istpet.edu.ec", "personal@ejemplo.com", "usuario@istpet.edu.ec"));

        Assert.Equal(
            "prof@istpet.edu.ec",
            sut.ResolveContactEmail("prof@istpet.edu.ec", "personal@ejemplo.com", "no-es-correo"));

        Assert.Equal(
            "personal@ejemplo.com",
            sut.ResolveContactEmail("", " personal@ejemplo.com ", null));

        Assert.Equal(
            string.Empty,
            sut.ResolveContactEmail(null, "sin-arroba", "   "));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiDirectory")]
    public async Task GetInstitutionalDirectoryAsync_RespetaTipoFuncionarioSobreDepartamentoMezclado()
    {
        await using var context = CreateInMemoryContext(nameof(GetInstitutionalDirectoryAsync_RespetaTipoFuncionarioSobreDepartamentoMezclado));

        context.Departamentos.AddRange(
            new Departamento { Iddepartamentos = 1, NombreDepartamento = "ACADEMIA" },
            new Departamento { Iddepartamentos = 2, NombreDepartamento = "SERVICIOS" },
            new Departamento { Iddepartamentos = 3, NombreDepartamento = "ESCUELA DE CONDUCCIÓN" }
        );
        context.Set<CargoInstituto>().AddRange(
            new CargoInstituto { IdCargoInstituto = 1, Nombre = "GESTOR ACADEMICO", IdTipoFuncionario = 2 },
            new CargoInstituto { IdCargoInstituto = 2, Nombre = "PROFESOR", IdTipoFuncionario = 1 }
        );

        context.Profesores.AddRange(
            new Profesore { IdProfesor = "1700000031", PrimerNombre = "Admin", PrimerApellido = "EnAcademia", Activo = 1 },
            new Profesore { IdProfesor = "1700000032", PrimerNombre = "Profesor", PrimerApellido = "EnServicios", Activo = 1 },
            new Profesore { IdProfesor = "1700000033", PrimerNombre = "SinCargo", PrimerApellido = "Conduccion", Activo = 1 }
        );

        context.Contratos.AddRange(
            // Administrativo (tipo_func=2) en departamento ACADEMIA -> solo Administrativo
            new Contrato { IdContrato = 401, IdProfesor = "1700000031", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 1, IdCargoInstituto = 1 },
            // Profesor (tipo_func=1) en departamento SERVICIOS -> solo Docente
            new Contrato { IdContrato = 402, IdProfesor = "1700000032", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 2, IdCargoInstituto = 2 },
            // Contrato sin institución ni cargo pero en departamento ESCUELA DE CONDUCCIÓN -> excluido
            new Contrato { IdContrato = 403, IdProfesor = "1700000033", IdInstitucionesInstituto = null, EsActivo = 1, Iddepartamentos = 3, IdCargoInstituto = null }
        );
        await context.SaveChangesAsync();

        var sut = new SigafiDirectoryService(context);
        var docentes = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Docentes);
        var admins = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Administrativos);
        var todos = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.AllIstpet);

        Assert.Single(docentes);
        Assert.Equal("1700000032", docentes[0].IdProfesor);

        Assert.Single(admins);
        Assert.Equal("1700000031", admins[0].IdProfesor);

        Assert.DoesNotContain(todos, p => p.IdProfesor == "1700000033");
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiDirectory")]
    public async Task GetInstitutionalDirectoryAsync_ExcluyeRetiradosEInstructoresSinContratoYRespetaContratoPorScope()
    {
        await using var context = CreateInMemoryContext(nameof(GetInstitutionalDirectoryAsync_ExcluyeRetiradosEInstructoresSinContratoYRespetaContratoPorScope));

        context.Departamentos.AddRange(
            new Departamento { Iddepartamentos = 1, NombreDepartamento = "TICS" },
            new Departamento { Iddepartamentos = 2, NombreDepartamento = "DOCENCIA" }
        );
        context.Set<CargoInstituto>().AddRange(
            new CargoInstituto { IdCargoInstituto = 1, Nombre = "AUXILIAR DE DESARROLLO", IdTipoFuncionario = 2 },
            new CargoInstituto { IdCargoInstituto = 2, Nombre = "PROFESOR", IdTipoFuncionario = 1 }
        );

        context.Profesores.AddRange(
            // Doble rol real: contrato indefinido administrativo (2024) + contrato temporal docente más reciente (2026)
            new Profesore { IdProfesor = "1700000041", PrimerNombre = "Doble", PrimerApellido = "Rol", Activo = 1, Tipo = "P" },
            // Retirado sin contrato activo pero con usuario activo -> debe quedar fuera
            new Profesore { IdProfesor = "1700000042", PrimerNombre = "Ex", PrimerApellido = "Empleado", Activo = 1, Tipo = "P", FechaRetiro = new DateOnly(2024, 5, 1) },
            // Instructor de conducción (Tipo = I) sin contrato activo pero con usuario activo -> debe quedar fuera
            new Profesore { IdProfesor = "1700000043", PrimerNombre = "Instructor", PrimerApellido = "SinContrato", Activo = 1, Tipo = "I" },
            // Usuario activo sin contrato ni carrera ni rol administrador -> no debe inflar Administrativos
            new Profesore { IdProfesor = "1700000044", PrimerNombre = "Sin", PrimerApellido = "Contrato", Activo = 1, Tipo = "P" }
        );

        context.Users.AddRange(
            new User { IdUsuario = 41, IdSigafi = "1700000041", Nombre = "Doble Rol", Contrasenia = "x", Activo = true, Administrador = false },
            new User { IdUsuario = 42, IdSigafi = "1700000042", Nombre = "Ex Empleado", Contrasenia = "x", Activo = true, Administrador = false },
            new User { IdUsuario = 43, IdSigafi = "1700000043", Nombre = "Instructor SinContrato", Contrasenia = "x", Activo = true, Administrador = false },
            new User { IdUsuario = 44, IdSigafi = "1700000044", Nombre = "Sin Contrato", Contrasenia = "x", Activo = true, Administrador = false }
        );

        context.Contratos.AddRange(
            new Contrato { IdContrato = 501, IdProfesor = "1700000041", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 1, IdCargoInstituto = 1, FechaInicio = new DateOnly(2024, 5, 1) },
            new Contrato { IdContrato = 502, IdProfesor = "1700000041", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 2, IdCargoInstituto = 2, FechaInicio = new DateOnly(2026, 5, 4) }
        );
        await context.SaveChangesAsync();

        var sut = new SigafiDirectoryService(context);
        var admins = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Administrativos);
        var docentes = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Docentes);

        // Solo el doble rol aparece en Administrativos y muestra su departamento/cargo administrativo (TICS / AUXILIAR DE DESARROLLO)
        var admin = Assert.Single(admins);
        Assert.Equal("1700000041", admin.IdProfesor);
        Assert.Equal("TICS", admin.Departamento);
        Assert.Equal("AUXILIAR DE DESARROLLO", admin.CargoInstituto);

        // Y en Docentes muestra su departamento/cargo docente (DOCENCIA / PROFESOR)
        var docente = Assert.Single(docentes);
        Assert.Equal("1700000041", docente.IdProfesor);
        Assert.Equal("DOCENCIA", docente.Departamento);
        Assert.Equal("PROFESOR", docente.CargoInstituto);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "SigafiDirectory")]
    public async Task GetInstitutionalDirectoryAsync_NoPromueveFlagAdministradorTecnicoNiExponeCargoDeConduccion()
    {
        await using var context = CreateInMemoryContext(nameof(GetInstitutionalDirectoryAsync_NoPromueveFlagAdministradorTecnicoNiExponeCargoDeConduccion));

        context.Departamentos.Add(new Departamento { Iddepartamentos = 1, NombreDepartamento = "DOCENCIA" });
        context.Set<CargoInstituto>().AddRange(
            new CargoInstituto { IdCargoInstituto = 1, Nombre = "PROFESOR", IdTipoFuncionario = 1 },
            new CargoInstituto { IdCargoInstituto = 2, Nombre = "INSTRUCTOR PRACTICO CONDUCCION", IdTipoFuncionario = 5 }
        );
        context.Carreras.Add(new Carrera { IdCarrera = 10, Carrera1 = "GASTRONOMIA", EsInstituto = 1 });

        context.Profesores.AddRange(
            // Docente puro cuyo usuario tiene flag técnico Administrador=true -> sigue siendo solo Docente
            new Profesore { IdProfesor = "1700000051", PrimerNombre = "Docente", PrimerApellido = "AdminTecnico", Activo = 1, Tipo = "P" },
            // Alumno con flag Administrador=true y fila residual en profesores sin contrato -> excluido
            new Profesore { IdProfesor = "1700000052", PrimerNombre = "Alumno", PrimerApellido = "AdminResidual", Activo = 1, Tipo = "P" },
            // Mixto: contrato de Escuela de Conducción + carrera activa ISTPET -> entra a Docentes sin cargo de conducción
            new Profesore { IdProfesor = "1700000053", PrimerNombre = "Mixto", PrimerApellido = "Gastronomia", Activo = 1, Tipo = "P" }
        );

        context.Users.AddRange(
            new User { IdUsuario = 51, IdSigafi = "1700000051", TablaSigafi = "profesor", Nombre = "Docente AdminTecnico", Contrasenia = "x", Activo = true, Administrador = true },
            new User { IdUsuario = 52, IdSigafi = "1700000052", TablaSigafi = "alumno", Nombre = "Alumno AdminResidual", Contrasenia = "x", Activo = true, Administrador = true }
        );

        context.Contratos.AddRange(
            new Contrato { IdContrato = 601, IdProfesor = "1700000051", IdInstitucionesInstituto = 1, EsActivo = 1, Iddepartamentos = 1, IdCargoInstituto = 1 },
            new Contrato { IdContrato = 602, IdProfesor = "1700000053", IdInstitucionesInstituto = 2, EsActivo = 1, Iddepartamentos = 1, IdCargoInstituto = 2 }
        );

        context.ProfesoresCarrerasPeriodos.Add(new ProfesoresCarrerasPeriodo
        {
            IdProfesoresCarrerasPeriodos = 701,
            IdProfesor = "1700000053",
            IdCarrera = 10,
            IdPeriodo = "OCT2026",
            EsActivo = 1
        });
        await context.SaveChangesAsync();

        var sut = new SigafiDirectoryService(context);
        var admins = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Administrativos);
        var docentes = await sut.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Docentes);

        Assert.Empty(admins);
        Assert.Equal(2, docentes.Count);
        Assert.Contains(docentes, d => d.IdProfesor == "1700000051");

        var mixto = Assert.Single(docentes, d => d.IdProfesor == "1700000053");
        Assert.Null(mixto.CargoInstituto);
        Assert.Null(mixto.Departamento);
    }
}
