using Diitra.Application.Research;
using Diitra.Infrastructure.Common.Documents;
using Diitra.Infrastructure.Research;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_application.Research;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using diitra_infrastructure.Research.Groups.Commands.CreateGroup;
using diitra_infrastructure.Research.Subservices;
using diitra_infrastructure.Security;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

public class BackendNewCodeCoverageTests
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
    [Trait("Feature", "Templates")]
    public void DocumentTemplateRegistry_DevuelvePlantillasPorDefecto()
    {
        var templates = DocumentTemplateRegistry.GetSeedTemplates().ToList();
        Assert.NotEmpty(templates);
        Assert.Contains(templates, t => t.Code == "PROTOCOLO_INVESTIGACION");
        Assert.Contains(templates, t => t.Code == "PLAN_APRENDIZAJE");
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Projects")]
    public async Task ProjectLookupSubservice_ProyectaPeriodoEnListadoYPorUsuario()
    {
        await using var context = CreateInMemoryContext(nameof(ProjectLookupSubservice_ProyectaPeriodoEnListadoYPorUsuario));

        context.Periodos.Add(new Periodo { IdPeriodo = "2026-I", Detalle = "2026-I", EsInstituto = 1, Periodoactivoinstituto = 1 });
        context.InvConvocatorias.Add(new InvConvocatoria
        {
            IdConvocatoria = 1,
            Uuid = "conv-1",
            CodigoConvocatoria = "CONV-01",
            Titulo = "Convocatoria 2026",
            Anio = "2026",
            IdPeriodo = "2026-I"
        });
        context.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 1,
            Uuid = "proj-uuid-1",
            Titulo = "Proyecto Demo",
            Modalidad = "INVESTIGACION",
            Estado = "Borrador",
            IdConvocatoria = 1
        });
        context.Users.Add(new User
        {
            IdUsuario = 10,
            IdSigafi = "1700000001",
            TablaSigafi = "profesor",
            Nombre = "Docente Ejemplo"
        });
        context.InvProyectoParticipantes.Add(new InvProyectoParticipante
        {
            IdProyecto = 1,
            IdUsuario = 10,
            Rol = "DIRECTOR",
            Activo = true
        });
        await context.SaveChangesAsync();

        var sut = new ProjectLookupSubservice(context);
        var all = await sut.GetAllProjectsAsync("INVESTIGACION");
        var byUser = await sut.GetMyProjectsAsync("1700000001", "INVESTIGACION");

        Assert.Single(all);
        Assert.Equal("2026-I", all[0].IdPeriodo);
        Assert.Equal("2026-I", all[0].PeriodoDetalle);

        Assert.Single(byUser);
        Assert.Equal("2026-I", byUser[0].IdPeriodo);
        Assert.Equal("2026-I", byUser[0].PeriodoDetalle);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "PeerReview")]
    public async Task PeerReviewQuerySubservice_ResuelveArbitrajesYCarrerasDocente()
    {
        await using var context = CreateInMemoryContext(nameof(PeerReviewQuerySubservice_ResuelveArbitrajesYCarrerasDocente));

        context.Periodos.Add(new Periodo { IdPeriodo = "2026-I", Detalle = "2026-I", EsInstituto = 1, Periodoactivoinstituto = 1 });
        context.Carreras.Add(new Carrera { IdCarrera = 5, Carrera1 = "Desarrollo de Software" });
        context.ProfesoresCarrerasPeriodos.Add(new ProfesoresCarrerasPeriodo
        {
            IdProfesoresCarrerasPeriodos = 1,
            IdProfesor = "1700000001",
            IdPeriodo = "2026-I",
            IdCarrera = 5,
            EsActivo = 1
        });
        context.Users.Add(new User
        {
            IdUsuario = 20,
            IdSigafi = "1700000001",
            TablaSigafi = "profesor",
            Nombre = "Arbitro Ejemplo"
        });
        context.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 2,
            Uuid = "proj-rev-2",
            Titulo = "Proyecto en Arbitraje",
            Estado = "En Revisión"
        });
        context.InvRubricas.Add(new InvRubrica
        {
            IdRubrica = 1,
            Nombre = "Rúbrica Base",
            Activo = true,
            CriteriosJson = "[{\"nombre\":\"Pertinencia\",\"pesoPorcentaje\":100,\"orden\":1}]"
        });
        context.Set<InvRevisionesPares>().Add(new InvRevisionesPares
        {
            IdRevision = 1,
            IdProyecto = 2,
            IdRevisor = 20,
            Estado = "Pendiente",
            FechaAsignacion = DateTime.UtcNow
        });
        await context.SaveChangesAsync();

        var sutDefault = new PeerReviewQuerySubservice(context);
        var active = (await sutDefault.GetArbitrajesActivosAsync()).ToList();

        Assert.Single(active);
        Assert.Single(active[0].Revisiones);
        Assert.Equal("Arbitro Ejemplo", active[0].Revisiones[0].RevisorNombre);

        var periodSvc = new AcademicPeriodService(context);
        var sigafiSvc = new SigafiAcademicService(context, periodSvc);
        var sutInjected = new PeerReviewQuerySubservice(context, periodSvc, sigafiSvc);
        var stats = await sutInjected.GetArbitrajeStatsAsync();
        Assert.Equal(1, stats.ProyectosEnRevision);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Groups")]
    public async Task GroupsQueryService_ResuelveCarrerasDeCoordinadorYMiembros()
    {
        await using var context = CreateInMemoryContext(nameof(GroupsQueryService_ResuelveCarrerasDeCoordinadorYMiembros));

        context.Periodos.Add(new Periodo { IdPeriodo = "2026-I", Detalle = "2026-I", EsInstituto = 1, Periodoactivoinstituto = 1 });
        context.Carreras.Add(new Carrera { IdCarrera = 8, Carrera1 = "Marketing Digital" });
        context.ProfesoresCarrerasPeriodos.Add(new ProfesoresCarrerasPeriodo
        {
            IdProfesoresCarrerasPeriodos = 10,
            IdProfesor = "1700000003",
            IdPeriodo = "2026-I",
            IdCarrera = 8,
            EsActivo = 1
        });
        context.Users.Add(new User
        {
            IdUsuario = 30,
            IdSigafi = "1700000003",
            TablaSigafi = "profesor",
            Nombre = "Coordinador Ejemplo"
        });
        context.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 5,
            Uuid = "grp-uuid-5",
            Nombre = "Grupo Innovación",
            Estado = "ACTIVO",
            IdCoordinador = 30
        });
        context.InvGruposMiembros.Add(new InvGrupoMiembro
        {
            IdGrupo = 5,
            IdUsuario = 30,
            Rol = "COORDINADOR"
        });
        await context.SaveChangesAsync();

        var sutDefault = new GroupsQueryService(context);
        var dto = await sutDefault.GetByUuidAsync("grp-uuid-5");

        Assert.NotNull(dto);
        Assert.Equal("Marketing Digital", dto!.CarreraCoordinador);

        var periodSvc = new AcademicPeriodService(context);
        var sigafiSvc = new SigafiAcademicService(context, periodSvc);
        var sutInjected = new GroupsQueryService(context, periodSvc, sigafiSvc);
        Assert.NotNull(await sutInjected.GetByUuidAsync("grp-uuid-5"));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "AcademicServices")]
    public void ServiciosConDependenciasSigafi_SoportanConstructoresPorDefectoEInyectados()
    {
        using var context = CreateInMemoryContext(nameof(ServiciosConDependenciasSigafi_SoportanConstructoresPorDefectoEInyectados));
        var periodSvc = new AcademicPeriodService(context);
        var sigafiSvc = new SigafiAcademicService(context, periodSvc);

        var audit = new Mock<IAuditService>().Object;
        var auth = new Mock<IAuthService>().Object;
        var notif = new Mock<INotificationService>().Object;
        var rbac = new Mock<IRbacService>().Object;
        var scopeFactory = new Mock<IServiceScopeFactory>().Object;
        var mediator = new Mock<IMediator>().Object;
        var lookup = new Mock<IProjectLookupSubservice>().Object;
        var teamChange = new Mock<IProjectTeamChangeService>().Object;
        var teamSync = new Mock<IProjectTeamSyncService>().Object;

        Assert.NotNull(new AdminService(context, audit, rbac));
        Assert.NotNull(new AdminService(context, audit, rbac, periodSvc, sigafiSvc));

        var careerResolver = new GroupCareerResolverService(context, periodSvc, sigafiSvc);

        Assert.NotNull(new GroupsWorkflowService(context, audit, auth, scopeFactory, NullLogger<GroupsWorkflowService>.Instance, mediator));
        Assert.NotNull(new GroupsWorkflowService(context, audit, auth, scopeFactory, NullLogger<GroupsWorkflowService>.Instance, mediator, careerResolver));

        Assert.NotNull(new PeerReviewerManagementSubservice(context, audit));
        Assert.NotNull(new PeerReviewerManagementSubservice(context, audit, periodSvc, sigafiSvc));

        Assert.NotNull(new CreateGroupCommandHandler(context, audit, auth, scopeFactory, NullLogger<CreateGroupCommandHandler>.Instance));
        Assert.NotNull(new CreateGroupCommandHandler(context, audit, auth, scopeFactory, NullLogger<CreateGroupCommandHandler>.Instance, careerResolver));

        Assert.NotNull(new ProjectDashboardSubservice(context));
        Assert.NotNull(new ProjectDashboardSubservice(context, periodSvc, sigafiSvc));

        Assert.NotNull(new ProjectDetailSubservice(context, lookup));
        Assert.NotNull(new ProjectDetailSubservice(context, lookup, periodSvc, sigafiSvc));

        Assert.NotNull(new ProjectTeamService(context, auth, audit, notif, teamChange, teamSync, NullLogger<ProjectTeamService>.Instance));
        Assert.NotNull(new ProjectTeamService(context, auth, audit, notif, teamChange, teamSync, NullLogger<ProjectTeamService>.Instance, periodSvc, sigafiSvc));

        Assert.NotNull(new ProjectTeamSyncService(context, auth, notif, NullLogger<ProjectTeamSyncService>.Instance));
        Assert.NotNull(new ProjectTeamSyncService(context, auth, notif, NullLogger<ProjectTeamSyncService>.Instance, sigafiSvc));

        Assert.NotNull(new WorkflowEngineService(context, audit, notif, scopeFactory));
        Assert.NotNull(new WorkflowEngineService(context, audit, notif, scopeFactory, periodSvc, sigafiSvc));
    }
}
