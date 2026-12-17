using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_domain.Research;
using diitra_infrastructure.Research;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

public class ProjectTeamServiceTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static (ProjectTeamValidator Validator, Mock<IAuthService> AuthMock, Mock<ISigafiAcademicService> SigafiMock)
        CreateValidator(DiitraContext context, Dictionary<string, decimal> teacherHours)
    {
        var authMock = new Mock<IAuthService>();
        var periodMock = new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AcademicPeriodDto { IdPeriodo = "2026-1", Detalle = "2026-I" });

        var sigafiMock = new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeachersWithResearchHoursAsync("2026-1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(teacherHours);

        var syncMock = new Mock<IProjectTeamSyncService>();
        syncMock.Setup(s => s.GetEstadosConCargaHorariaAsync())
            .ReturnsAsync(new List<string> { "Enviado", "En Revisión", "Aprobado", "En Ejecución" });

        var validator = new ProjectTeamValidator(
            context,
            authMock.Object,
            periodMock.Object,
            sigafiMock.Object,
            syncMock.Object);

        return (validator, authMock, sigafiMock);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public void ResolveAndValidateModalidad_ModalidadInvalida_RechazaConError()
    {
        using var context = CreateInMemoryContext(nameof(ResolveAndValidateModalidad_ModalidadInvalida_RechazaConError));
        var (validator, _, _) = CreateValidator(context, new Dictionary<string, decimal>());

        var resolved = validator.ResolveAndValidateModalidad("INNOVACION", false, null, 1, out var error);

        Assert.Null(resolved);
        Assert.NotNull(error);
        Assert.Contains("inválida", error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task ValidateTeamAsync_ModalidadIndividualConDosIntegrantes_Rechaza()
    {
        using var context = CreateInMemoryContext(nameof(ValidateTeamAsync_ModalidadIndividualConDosIntegrantes_Rechaza));
        var (validator, _, _) = CreateValidator(context, new Dictionary<string, decimal>());

        var team = new List<InvestigadorDto>
        {
            new() { Cedula = "1700000001", Nombre = "Docente Uno", Rol = ResearchRoles.Project.Director, Activo = true },
            new() { Cedula = "1700000002", Nombre = "Docente Dos", Rol = ResearchRoles.Project.CoInvestigador, Activo = true }
        };

        var result = await validator.ValidateTeamAsync(1, "INDIVIDUAL", team);

        Assert.NotNull(result);
        Assert.False(result!.Success);
        Assert.Contains("Individual", result.Message);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task ValidateTeamAsync_GrupoFormal_DocenteSinHorasDistributivo_Rechaza()
    {
        using var context = CreateInMemoryContext(nameof(ValidateTeamAsync_GrupoFormal_DocenteSinHorasDistributivo_Rechaza));
        var (validator, authMock, _) = CreateValidator(context, new Dictionary<string, decimal> { ["1700000010"] = 0m });

        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000010"))
            .ReturnsAsync(new User { IdUsuario = 10, IdSigafi = "1700000010", Nombre = "Docente Grupo", TablaSigafi = "profesor" });

        var team = new List<InvestigadorDto>
        {
            new() { Cedula = "1700000010", Nombre = "Docente Grupo", Rol = ResearchRoles.Project.Director, HorasSemanales = 4, Activo = true }
        };

        var result = await validator.ValidateTeamAsync(1, "GRUPO", team);

        Assert.NotNull(result);
        Assert.False(result!.Success);
        Assert.Contains("distributivo", result.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task ValidateTeamAsync_GrupoFormal_DocenteExcedeHorasDisponibles_Rechaza()
    {
        using var context = CreateInMemoryContext(nameof(ValidateTeamAsync_GrupoFormal_DocenteExcedeHorasDisponibles_Rechaza));
        var (validator, authMock, _) = CreateValidator(context, new Dictionary<string, decimal> { ["1700000011"] = 6m });

        var user = new User { IdUsuario = 11, IdSigafi = "1700000011", Nombre = "Docente Ejemplo", TablaSigafi = "profesor", Activo = true };
        var otherProject = new InvProyecto { IdProyecto = 99, Uuid = Guid.NewGuid().ToString(), Titulo = "Proyecto Previo", Estado = "En Ejecución", Activo = true };
        context.Users.Add(user);
        context.InvProyectos.Add(otherProject);
        context.InvProyectoParticipantes.Add(new InvProyectoParticipante
        {
            IdProyecto = 99,
            IdUsuario = 11,
            TipoParticipante = "Docente",
            Rol = ResearchRoles.Project.CoInvestigador,
            HorasSemanales = 4m,
            Activo = true
        });
        await context.SaveChangesAsync();

        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000011")).ReturnsAsync(user);

        var team = new List<InvestigadorDto>
        {
            new() { Cedula = "1700000011", Nombre = "Docente Ejemplo", Rol = ResearchRoles.Project.Director, HorasSemanales = 5m, Activo = true }
        };

        var result = await validator.ValidateTeamAsync(1, "GRUPO", team);

        Assert.NotNull(result);
        Assert.False(result!.Success);
        Assert.Contains("excede el límite", result.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task ValidateTeamAsync_EstudianteComoDirector_Rechaza()
    {
        using var context = CreateInMemoryContext(nameof(ValidateTeamAsync_EstudianteComoDirector_Rechaza));
        var (validator, authMock, _) = CreateValidator(context, new Dictionary<string, decimal>());

        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000020"))
            .ReturnsAsync(new User { IdUsuario = 20, IdSigafi = "1700000020", Nombre = "Estudiante Ejemplo", TablaSigafi = "alumno" });

        var team = new List<InvestigadorDto>
        {
            new() { Cedula = "1700000020", Nombre = "Estudiante Ejemplo", Rol = ResearchRoles.Project.Director, EsDirector = true, Activo = true }
        };

        var result = await validator.ValidateTeamAsync(1, "EQUIPO", team);

        Assert.NotNull(result);
        Assert.False(result!.Success);
        Assert.Contains("no puede ser asignado como Director", result.Message);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task ValidateTeamAsync_EquipoValidoConDocenteYEstudianteMatriculado_RetornaNull()
    {
        using var context = CreateInMemoryContext(nameof(ValidateTeamAsync_EquipoValidoConDocenteYEstudianteMatriculado_RetornaNull));
        var (validator, authMock, _) = CreateValidator(context, new Dictionary<string, decimal> { ["1700000030"] = 10m });

        context.Matriculas.Add(new Matricula { IdMatricula = 1, IdAlumno = "1700000031", IdPeriodo = "2026-1", Valida = 1, Retirado = false });
        await context.SaveChangesAsync();

        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000030"))
            .ReturnsAsync(new User { IdUsuario = 30, IdSigafi = "1700000030", Nombre = "Docente Ejemplo", TablaSigafi = "profesor" });
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000031"))
            .ReturnsAsync(new User { IdUsuario = 31, IdSigafi = "1700000031", Nombre = "Estudiante Ejemplo", TablaSigafi = "alumno" });

        var team = new List<InvestigadorDto>
        {
            new() { Cedula = "1700000030", Nombre = "Docente Ejemplo", Rol = ResearchRoles.Project.Director, HorasSemanales = 6m, Activo = true },
            new() { Cedula = "1700000031", Nombre = "Estudiante Ejemplo", Rol = ResearchRoles.Project.Semillerista, HorasSemanales = 4m, Activo = true }
        };

        var result = await validator.ValidateTeamAsync(1, "EQUIPO", team);

        Assert.Null(result);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task SyncInvestigadoresAsync_EstudianteConRolDirectorNoConsumeCupoDeDirector()
    {
        using var context = CreateInMemoryContext(nameof(SyncInvestigadoresAsync_EstudianteConRolDirectorNoConsumeCupoDeDirector));
        var student = new User { IdUsuario = 40, IdSigafi = "1700000040", Nombre = "Estudiante Ejemplo", TablaSigafi = "alumno" };
        var teacher = new User { IdUsuario = 41, IdSigafi = "1700000041", Nombre = "Docente Ejemplo", TablaSigafi = "profesor" };
        var project = new InvProyecto { IdProyecto = 4, Uuid = Guid.NewGuid().ToString(), Titulo = "Proyecto Prueba", Estado = "Borrador", Activo = true };
        context.Users.AddRange(student, teacher);
        context.InvProyectos.Add(project);
        await context.SaveChangesAsync();

        var authMock = new Mock<IAuthService>();
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000040")).ReturnsAsync(student);
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000041")).ReturnsAsync(teacher);

        var notifMock = new Mock<INotificationService>();
        var syncService = new ProjectTeamSyncService(context, authMock.Object, notifMock.Object, NullLogger<ProjectTeamSyncService>.Instance);

        var input = new List<InvestigadorDto>
        {
            new() { Cedula = "1700000040", Nombre = student.Nombre, Rol = ResearchRoles.Project.Director, EsDirector = true, Activo = true },
            new() { Cedula = "1700000041", Nombre = teacher.Nombre, Rol = ResearchRoles.Project.Director, EsDirector = true, Activo = true }
        };

        await syncService.SyncInvestigadoresAsync(4, input, isFromWizard: false);
        await context.SaveChangesAsync();

        var participants = await context.InvProyectoParticipantes.Where(p => p.IdProyecto == 4).ToListAsync();
        var savedStudent = participants.Single(p => p.IdUsuario == 40);
        var savedTeacher = participants.Single(p => p.IdUsuario == 41);

        Assert.False(savedStudent.EsDirector);
        Assert.Equal(ResearchRoles.Project.Semillerista, savedStudent.Rol);
        Assert.True(savedTeacher.EsDirector);
        Assert.Equal(ResearchRoles.Project.Director, savedTeacher.Rol);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task CreateTeamChangeRequestAsync_ProyectoConGrupoFormal_RechazaAltaYBajaSinMutarTrazabilidad()
    {
        using var context = CreateInMemoryContext(nameof(CreateTeamChangeRequestAsync_ProyectoConGrupoFormal_RechazaAltaYBajaSinMutarTrazabilidad));
        var uuid = Guid.NewGuid().ToString();
        context.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 50,
            Uuid = uuid,
            Titulo = "Proyecto Asociativo",
            Estado = "En Ejecución",
            TieneGrupo = true,
            IdGrupo = 7,
            Activo = true
        });
        context.Users.Add(new User { IdUsuario = 50, IdSigafi = "1700000050", Nombre = "Docente Solicitante", TablaSigafi = "profesor" });
        await context.SaveChangesAsync();

        var queryMock = new Mock<IProjectQueryService>();
        queryMock.Setup(q => q.ResolveCanonicalUuidAsync(uuid)).ReturnsAsync(uuid);

        var service = new ProjectTeamChangeService(
            context,
            new Mock<IAuthService>().Object,
            new Mock<IAuditService>().Object,
            queryMock.Object,
            new Mock<IProjectSecurityService>().Object,
            new Mock<IProjectTeamSyncService>().Object,
            NullLogger<ProjectTeamChangeService>.Instance);

        var altaRes = await service.CreateTeamChangeRequestAsync(uuid, "1700000050", new TeamChangeRequestDto
        {
            Tipo = "ALTA",
            CedulaObjetivo = "1700000099",
            Motivo = "Intentar alta directa en proyecto de grupo formal"
        });

        Assert.False(altaRes.Success);
        Assert.Contains("/grupos", altaRes.Message);
        Assert.Empty(await context.InvProyectoCambiosEquipo.ToListAsync());
        Assert.Empty(await context.InvTrazabilidadProyectos.ToListAsync());
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "ProjectTeam")]
    public async Task CreateTeamChangeRequestAsync_EquipoInformal_GuardaEnTablaDedicadaSinTocarTrazabilidad()
    {
        using var context = CreateInMemoryContext(nameof(CreateTeamChangeRequestAsync_EquipoInformal_GuardaEnTablaDedicadaSinTocarTrazabilidad));
        var uuid = Guid.NewGuid().ToString();
        context.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 60,
            Uuid = uuid,
            Titulo = "Proyecto Informal",
            Estado = "En Ejecución",
            TieneGrupo = false,
            Activo = true
        });
        context.Users.Add(new User { IdUsuario = 60, IdSigafi = "1700000060", Nombre = "Docente Solicitante", TablaSigafi = "profesor" });
        await context.SaveChangesAsync();

        var queryMock = new Mock<IProjectQueryService>();
        queryMock.Setup(q => q.ResolveCanonicalUuidAsync(uuid)).ReturnsAsync(uuid);

        var service = new ProjectTeamChangeService(
            context,
            new Mock<IAuthService>().Object,
            new Mock<IAuditService>().Object,
            queryMock.Object,
            new Mock<IProjectSecurityService>().Object,
            new Mock<IProjectTeamSyncService>().Object,
            NullLogger<ProjectTeamChangeService>.Instance);

        var res = await service.CreateTeamChangeRequestAsync(uuid, "1700000060", new TeamChangeRequestDto
        {
            Tipo = "ALTA",
            CedulaObjetivo = "1700000061",
            RolPropuesto = "Co-Investigador",
            Motivo = "Incorporación por carga técnica"
        });

        Assert.True(res.Success);
        var saved = await context.InvProyectoCambiosEquipo.SingleAsync();
        Assert.Equal("PENDIENTE", saved.Estado);
        Assert.Equal("ALTA", saved.Tipo);
        Assert.Empty(await context.InvTrazabilidadProyectos.ToListAsync());
    }
}
