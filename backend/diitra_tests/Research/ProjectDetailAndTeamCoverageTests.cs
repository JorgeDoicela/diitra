using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using Diitra.Domain.Common.Documents;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using diitra_application.Research.Groups.Commands.CreateGroup;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_domain.Research;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using diitra_infrastructure.Research.Groups.Commands.CreateGroup;
using diitra_infrastructure.Research.Subservices;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public sealed class ProjectDetailAndTeamCoverageTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    public async Task ProjectDetailSubservice_ReturnsLightDtoForPrepropuestaAndFullDtoForActiveProject()
    {
        await using var ctx = CreateContext(nameof(ProjectDetailSubservice_ReturnsLightDtoForPrepropuestaAndFullDtoForActiveProject));
        var carrera = new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS" };
        var docente = new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Docente Director", EmailInstitucional = "dir@istpet.edu.ec", TablaSigafi = "profesor", Activo = true };
        var alumno = new User { IdUsuario = 2, IdSigafi = "1700000002", Nombre = "Estudiante Semillerista", TablaSigafi = "alumno", Activo = true };

        ctx.Carreras.Add(carrera);
        ctx.Users.AddRange(docente, alumno);
        ctx.Alumnos.Add(new Alumno { IdAlumno = "1700000002", IdNivel = 5, PrimerNombre = "Est", ApellidoPaterno = "Sem" });
        ctx.Cursos.Add(new Curso { IdNivel = 5, IdCarrera = 1 });

        var pre = new InvProyecto
        {
            IdProyecto = 1,
            Uuid = "proj-pre-1",
            Titulo = "Idea Inicial",
            Estado = "Prepropuesta",
            Modalidad = "INVESTIGACION",
            PresupuestoEstimado = 500m,
            MetadataCacesJson = """{"descripcionProyecto":"Descripción desde metadata"}"""
        };
        var full = new InvProyecto
        {
            IdProyecto = 2,
            Uuid = "proj-full-2",
            Titulo = "Proyecto Activo",
            Estado = "En Ejecución",
            Modalidad = "INVESTIGACION",
            PresupuestoEstimado = 1200m,
            MetadataCacesJson = """{"titulo":"Proyecto Activo","antecedentes":"Antecedentes"}"""
        };

        ctx.InvProyectos.AddRange(pre, full);
        ctx.InvProyectosCarreras.AddRange(
            new InvProyectoCarrera { IdProyecto = 1, IdCarrera = 1, Modalidad = "PRINCIPAL" },
            new InvProyectoCarrera { IdProyecto = 2, IdCarrera = 1, Modalidad = "PRINCIPAL" });
        ctx.InvProyectoParticipantes.AddRange(
            new InvProyectoParticipante { IdProyecto = 1, IdUsuario = 1, TipoParticipante = "Docente", Rol = "Director", EsDirector = true, Activo = true },
            new InvProyectoParticipante { IdProyecto = 2, IdUsuario = 1, TipoParticipante = "Docente", Rol = "Director", EsDirector = true, Activo = true, HorasSemanales = 6m },
            new InvProyectoParticipante { IdProyecto = 2, IdUsuario = 2, TipoParticipante = "Alumno", Rol = "Semillerista", EsDirector = false, Activo = true });
        await ctx.SaveChangesAsync();

        var lookupMock = new Mock<IProjectLookupSubservice>();
        lookupMock.Setup(l => l.ResolveCanonicalUuidAsync("proj-pre-1")).ReturnsAsync("proj-pre-1");
        lookupMock.Setup(l => l.ResolveCanonicalUuidAsync("proj-full-2")).ReturnsAsync("proj-full-2");
        lookupMock.Setup(l => l.ResolveCanonicalUuidAsync("missing")).ReturnsAsync((string?)null);

        var periodMock = new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AcademicPeriodDto { IdPeriodo = "2026-I", Detalle = "2026-I" });

        var sigafiMock = new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeacherResearchHoursAsync(It.IsAny<IEnumerable<string>>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, decimal> { ["1700000001"] = 10m });
        var sut = new ProjectDetailSubservice(ctx, lookupMock.Object, periodMock.Object, sigafiMock.Object);

        Assert.Null(await sut.GetProjectDetailAsync("missing"));

        var preDto = await sut.GetProjectDetailAsync("proj-pre-1");
        Assert.NotNull(preDto);
        Assert.Equal("Descripción desde metadata", preDto!.DescripcionProyecto);
        Assert.Equal("Desarrollo de Software", preDto.Carrera);

        var fullDto = await sut.GetProjectDetailAsync("proj-full-2");
        Assert.NotNull(fullDto);
        Assert.Equal("Proyecto Activo", fullDto!.Titulo);
        Assert.NotNull(fullDto!.Investigadores);
        Assert.NotEmpty(fullDto.Investigadores!);
    }

    [Fact]
    public async Task ProjectTeamService_UpdateTeamAndTransferDirector_Work()
    {
        await using var ctx = CreateContext(nameof(ProjectTeamService_UpdateTeamAndTransferDirector_Work));
        var dir1 = new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Director Uno", EmailInstitucional = "d1@istpet.edu.ec", TablaSigafi = "profesor", Activo = true };
        var dir2 = new User { IdUsuario = 2, IdSigafi = "1700000002", Nombre = "Director Dos", EmailInstitucional = "d2@istpet.edu.ec", TablaSigafi = "profesor", Activo = true };
        var proj = new InvProyecto
        {
            IdProyecto = 10,
            Uuid = "proj-team-10",
            Titulo = "Proyecto Equipo",
            Estado = "Borrador",
            ModalidadEquipo = "EQUIPO",
            MetadataCacesJson = """{"titulo":"Proyecto Equipo","investigadores":[]}"""
        };
        var docInst = DocumentInstance.Create("PROTOCOLO_INVESTIGACION", 1, "proj-team-10", "docente");
        docInst.UpdateDataSnapshot("""{"Titulo":"Proyecto Equipo"}""");

        ctx.Users.AddRange(dir1, dir2);
        ctx.InvProyectos.Add(proj);
        ctx.DocumentInstances.Add(docInst);
        ctx.InvProyectoParticipantes.Add(new InvProyectoParticipante
        {
            IdProyecto = 10,
            IdUsuario = 1,
            TipoParticipante = "Docente",
            Rol = ResearchRoles.Project.Director,
            EsDirector = true,
            Activo = true,
            HorasSemanales = 4m
        });
        await ctx.SaveChangesAsync();

        var authMock = new Mock<IAuthService>();
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000001")).ReturnsAsync(dir1);
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000002")).ReturnsAsync(dir2);

        var auditMock = new Mock<IAuditService>();
        var notifMock = new Mock<INotificationService>();
        var changeMock = new Mock<IProjectTeamChangeService>();
        var periodMock = new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AcademicPeriodDto { IdPeriodo = "2026-I", Detalle = "2026-I" });

        var sigafiMock = new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeachersWithResearchHoursAsync("2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, decimal> { ["1700000001"] = 10m, ["1700000002"] = 10m });
        sigafiMock.Setup(s => s.GetTeacherCareersAsync(It.IsAny<IEnumerable<string>>(), "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TeacherCareerLinkDto>());

        var syncSvc = new ProjectTeamSyncService(ctx, authMock.Object, notifMock.Object, NullLogger<ProjectTeamSyncService>.Instance, sigafiMock.Object);
        var validator = new ProjectTeamValidator(ctx, authMock.Object, periodMock.Object, sigafiMock.Object, syncSvc);

        var teamSvc = new ProjectTeamService(
            ctx,
            authMock.Object,
            auditMock.Object,
            notifMock.Object,
            changeMock.Object,
            syncSvc,
            NullLogger<ProjectTeamService>.Instance,
            periodMock.Object,
            sigafiMock.Object,
            validator);

        var updateRes = await teamSvc.UpdateProjectTeamAsync(
            "proj-team-10",
            new List<InvestigadorDto>
            {
                new() { Cedula = "1700000001", Nombre = "Director Uno", Rol = ResearchRoles.Project.Director, EsDirector = true, Activo = true, HorasSemanales = 4m },
                new() { Cedula = "1700000002", Nombre = "Director Dos", Rol = ResearchRoles.Project.CoInvestigador, EsDirector = false, Activo = true, HorasSemanales = 3m }
            },
            null,
            false,
            "EQUIPO");
        Assert.True(updateRes.Success);

        var transferRes = await teamSvc.TransferDirectorAsync("proj-team-10", new TransferDirectorRequest
        {
            NuevoDirectorCedula = "1700000002",
            Motivo = "Relevo por comisión académica"
        });
        Assert.True(transferRes.Success);
    }

    [Fact]
    public async Task CreateGroupCommandHandler_ValidatesInputs()
    {
        await using var ctx = CreateContext(nameof(CreateGroupCommandHandler_ValidatesInputs));
        var auditMock = new Mock<IAuditService>();
        var authMock = new Mock<IAuthService>();
        var sp = new ServiceCollection().BuildServiceProvider();
        var scopeFactory = sp.GetRequiredService<IServiceScopeFactory>();

        var handler = new CreateGroupCommandHandler(ctx, auditMock.Object, authMock.Object, scopeFactory, NullLogger<CreateGroupCommandHandler>.Instance);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "", Siglas = "G1" }, "Admin"), CancellationToken.None));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "Grupo", Siglas = "" }, "Admin"), CancellationToken.None));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "Grupo", Siglas = "G1", TipoGrupo = "Invalido" }, "Admin"), CancellationToken.None));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "Grupo", Siglas = "G1", TipoGrupo = "Semillero", LinkWhatsapp = "ftp://mal" }, "Admin"), CancellationToken.None));
    }
}
