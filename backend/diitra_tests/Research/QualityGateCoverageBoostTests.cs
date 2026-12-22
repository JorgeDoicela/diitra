using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Claims;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Certificates;
using Diitra.Application.Common.Documents;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using Diitra.Domain.Common.Documents;
using diitra_api.Controllers;
using diitra_application.Common.Academic;
using diitra_application.Common.Notifications;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using diitra_application.Research.Groups.Commands.CreateGroup;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using diitra_infrastructure.Research.Groups.Commands.CreateGroup;
using diitra_infrastructure.Research.Subservices;
using MediatR;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public sealed class QualityGateCoverageBoostTests
{
    private static readonly int[] OneLineIds = { 1 };
    private static readonly int[] OneCareerIds = { 1 };
    private static readonly byte[] DummyPdf = { 0x25, 0x50, 0x44, 0x46 };

    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new DiitraContext(options);
    }

    private static ClaimsPrincipal BuildPrincipal(string id, string role, bool isSuperAdmin = false, string? tablaSigafi = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, id),
            new(ClaimTypes.Name, "Usuario Prueba"),
            new(ClaimTypes.Role, role)
        };
        if (isSuperAdmin) claims.Add(new Claim("es_super_admin", "true"));
        if (!string.IsNullOrEmpty(tablaSigafi)) claims.Add(new Claim("tabla_sigafi", tablaSigafi));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    [Fact]
    public async Task GroupsQueryService_AllQueriesAndPublicSanitization_Covered()
    {
        await using var ctx = CreateContext(nameof(GroupsQueryService_AllQueriesAndPublicSanitization_Covered));

        var coord = new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Coord Grupo", TablaSigafi = "profesor", Activo = true };
        var alum = new User { IdUsuario = 2, IdSigafi = "1700000002", Nombre = "Alum Grupo", TablaSigafi = "alumno", Activo = true };
        ctx.Users.AddRange(coord, alum);
        ctx.Profesores.Add(new Profesore { IdProfesor = "1700000001", Celular = "991234567" });
        ctx.Alumnos.Add(new Alumno { IdAlumno = "1700000002", Celular = "987654321" });
        ctx.InvUsuariosMetadata.Add(new InvUsuarioMetadata { IdUsuario = 1, Uuid = Guid.NewGuid(), OrcidId = "0000-0001", Version = 1 });

        var grupo = new InvGrupoInvestigacion
        {
            IdGrupo = 10,
            Uuid = "grp-q-10",
            Nombre = "Grupo Inteligencia Artificial",
            Siglas = "GIA",
            TipoGrupo = "Investigación",
            IdCoordinador = 1,
            Estado = "Aprobado",
            Activo = true,
            LinkWhatsapp = "https://chat.whatsapp.com/abc"
        };
        ctx.InvGruposInvestigacion.Add(grupo);
        ctx.InvGruposMiembros.AddRange(
            new InvGrupoMiembro { IdGrupoMiembro = 101, IdGrupo = 10, IdUsuario = 1, Rol = "Investigador", Activo = true },
            new InvGrupoMiembro { IdGrupoMiembro = 102, IdGrupo = 10, IdUsuario = 2, Rol = "Semillerista", Activo = true });
        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 50,
            Uuid = "proj-grp-50",
            Titulo = "Proyecto IA",
            Estado = "En Ejecución",
            IdGrupo = 10,
            Activo = true,
            InvProyectoParticipantes = new List<InvProyectoParticipante>
            {
                new() { IdProyecto = 50, IdUsuario = 2, TipoParticipante = "Alumno", Activo = true }
            }
        });
        await ctx.SaveChangesAsync();

        var periodMock = new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodIdAsync(It.IsAny<CancellationToken>())).ReturnsAsync("2026-I");
        var sigafiMock = new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeacherCareersAsync(It.IsAny<IEnumerable<string>>(), "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TeacherCareerLinkDto> { new() { IdProfesor = "1700000001", NombreCarrera = "Software" } });
        var resolverMock = new Mock<IGroupCareerResolverService>();
        resolverMock.Setup(r => r.ResolveStudentCareerNamesByCedulaAsync(It.IsAny<IEnumerable<string>>(), "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { ["1700000002"] = "Redes" });

        var svc = new GroupsQueryService(ctx, periodMock.Object, sigafiMock.Object, resolverMock.Object);

        // Non-admin sin cedula -> vacío
        Assert.Empty(await svc.GetAllAsync(isAdmin: false, userSigafiId: null));

        // Non-admin con cédula + search + memberCedula
        var filtered = (await svc.GetAllAsync("GIA", "1700000001", isAdmin: false, memberCedula: "1700000001")).ToList();
        Assert.Single(filtered);

        // GetByUuidAsync completo
        var detail = await svc.GetByUuidAsync("grp-q-10");
        Assert.NotNull(detail);
        Assert.Equal(2, detail!.Miembros.Count);
        Assert.Single(detail.Proyectos);
        Assert.Equal("Software", detail.CarreraCoordinador);

        // Public endpoints sanitizan PII
        var pubList = (await svc.GetPublicGroupsAsync("GIA")).ToList();
        Assert.Single(pubList);
        Assert.Null(pubList[0].LinkWhatsapp);

        var pubDetail = await svc.GetPublicGroupByUuidAsync("grp-q-10");
        Assert.NotNull(pubDetail);
        Assert.Null(pubDetail!.LinkWhatsapp);
        Assert.All(pubDetail.Miembros, m => Assert.Null(m.Cedula));

        Assert.Equal("grp-q-10", await svc.GetGroupUuidByMemberIdAsync(101));
    }

    [Fact]
    public async Task CreateGroupCommandHandler_And_GroupsWorkflowService_FullLifecycleCovered()
    {
        await using var ctx = CreateContext(nameof(CreateGroupCommandHandler_And_GroupsWorkflowService_FullLifecycleCovered));
        var coord = new User { IdUsuario = 1, IdSigafi = "1700000010", Nombre = "Coord Ejemplo", Activo = true };
        var memberUser = new User { IdUsuario = 2, IdSigafi = "1700000011", Nombre = "Miembro Ejemplo", Activo = true };
        ctx.Users.AddRange(coord, memberUser);
        ctx.InvLineasInvestigacion.Add(new InvLineaInvestigacion { IdLinea = 1, Uuid = "lin-grp-1", CodigoLinea = "LIN-G1", NombreLinea = "Software", Activo = true });
        ctx.Carreras.Add(new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", EsInstituto = 1 });
        await ctx.SaveChangesAsync();

        var auditMock = new Mock<IAuditService>();
        var authMock = new Mock<IAuthService>();
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000010")).ReturnsAsync(coord);
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000011")).ReturnsAsync(memberUser);
        var notifMock = new Mock<INotificationService>();
        var resolverMock = new Mock<IGroupCareerResolverService>();
        resolverMock.Setup(r => r.ResolveCareerIdsForCedulasAsync(It.IsAny<IEnumerable<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new HashSet<int>(OneCareerIds));

        var services = new ServiceCollection();
        services.AddSingleton(notifMock.Object);
        var sp = services.BuildServiceProvider();
        var scopeFactory = sp.GetRequiredService<IServiceScopeFactory>();

        var handler = new CreateGroupCommandHandler(ctx, auditMock.Object, authMock.Object, scopeFactory, NullLogger<CreateGroupCommandHandler>.Instance, resolverMock.Object);

        // Validaciones de creación
        await Assert.ThrowsAsync<InvalidOperationException>(() => handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "" }), CancellationToken.None));
        await Assert.ThrowsAsync<InvalidOperationException>(() => handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "G", Siglas = "" }), CancellationToken.None));
        await Assert.ThrowsAsync<InvalidOperationException>(() => handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "G", Siglas = "G1", TipoGrupo = "Invalido" }), CancellationToken.None));
        await Assert.ThrowsAsync<InvalidOperationException>(() => handler.Handle(new CreateGroupCommand(new CreateGroupDto { Nombre = "G", Siglas = "G1", LinkWhatsapp = "ftp://bad" }), CancellationToken.None));

        var created = await handler.Handle(new CreateGroupCommand(new CreateGroupDto
        {
            Nombre = "Grupo Innovación",
            Siglas = "GIN",
            TipoGrupo = "Semillero",
            IdProfesorCoordinador = "1700000010",
            Estado = "Pendiente",
            LinkWhatsapp = "https://chat.whatsapp.com/valid",
            LineasIds = new List<int>(OneLineIds),
            CarrerasIds = new List<int>(OneCareerIds),
            Miembros = new List<GroupMemberDto> { new() { Cedula = "1700000011", Rol = "Investigador" } }
        }, "Solicitante Uno"), CancellationToken.None);

        Assert.Equal("Pendiente", created.Estado);

        var mediatorMock = new Mock<IMediator>();
        mediatorMock.Setup(m => m.Send(It.IsAny<CreateGroupCommand>(), It.IsAny<CancellationToken>())).ReturnsAsync(created);
        var wf = new GroupsWorkflowService(ctx, auditMock.Object, authMock.Object, scopeFactory, NullLogger<GroupsWorkflowService>.Instance, mediatorMock.Object, resolverMock.Object);

        // Update validaciones + edición
        await Assert.ThrowsAsync<InvalidOperationException>(() => wf.UpdateAsync(created.Uuid, new CreateGroupDto { Nombre = "" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => wf.UpdateAsync(created.Uuid, new CreateGroupDto { Nombre = "X", TipoGrupo = "Bad" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() => wf.UpdateAsync(created.Uuid, new CreateGroupDto { Nombre = "X", LinkWhatsapp = "not-a-url" }));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => wf.UpdateAsync("missing", new CreateGroupDto { Nombre = "X" }));

        var updated = await wf.UpdateAsync(created.Uuid, new CreateGroupDto
        {
            Nombre = "Grupo Innovación Editado",
            Siglas = "GIN",
            TipoGrupo = "Investigación",
            IdProfesorCoordinador = "1700000010",
            Estado = "Pendiente",
            LineasIds = new List<int>(OneLineIds),
            CarrerasIds = new List<int>(OneCareerIds)
        });
        Assert.Equal("Grupo Innovación Editado", updated.Nombre);

        // StartReview / CancelReview / ReviewGroup (aprobar y rechazar) / Deactivate / Reactivate
        Assert.True(await wf.StartReviewAsync(created.Uuid));
        Assert.True(await wf.StartReviewAsync(created.Uuid)); // idempotente
        Assert.True(await wf.CancelReviewAsync(created.Uuid));
        Assert.True(await wf.CancelReviewAsync(created.Uuid)); // idempotente

        // Reactivate en Pendiente falla
        await Assert.ThrowsAsync<InvalidOperationException>(() => wf.ReactivateAsync(created.Uuid));

        Assert.True(await wf.ReviewGroupAsync(created.Uuid, aprobado: true, resolucion: "RES-2026-01"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => wf.StartReviewAsync(created.Uuid));
        await Assert.ThrowsAsync<InvalidOperationException>(() => wf.CancelReviewAsync(created.Uuid));

        Assert.True(await wf.DeactivateAsync(created.Uuid));
        Assert.True(await wf.ReactivateAsync(created.Uuid));

        // AddMember / RemoveMember / Delete / Restore / Purge
        Assert.True(await wf.AddMemberAsync(created.Uuid, new GroupMemberDto { Cedula = "1700000011", Rol = "Co-Investigador" })); // ya existe
        var memberEntity = await ctx.InvGruposMiembros.FirstAsync(m => m.IdUsuario == 2);
        Assert.True(await wf.RemoveMemberAsync(memberEntity.IdGrupoMiembro, "Graduación"));
        Assert.True(await wf.AddMemberAsync(created.Uuid, new GroupMemberDto { IdUsuario = 2, Rol = "Co-Investigador" })); // re-agregar

        Assert.True(await wf.ReviewGroupAsync(created.Uuid, aprobado: false, resolucion: null));
        Assert.True(await wf.DeleteAsync(created.Uuid, "1700000010"));
        Assert.True(await wf.RestoreAsync(created.Uuid, "1700000010"));
        Assert.True(await wf.PurgeAsync(created.Uuid, "1700000010"));
    }

    [Fact]
    public async Task ProjectTeamSyncService_SyncAndBuildFromGroup_Covered()
    {
        await using var ctx = CreateContext(nameof(ProjectTeamSyncService_SyncAndBuildFromGroup_Covered));
        var doc1 = new User { IdUsuario = 1, IdSigafi = "1700000021", Nombre = "Doc Uno", TablaSigafi = "profesor", EmailInstitucional = "d1@istpet.edu.ec", Activo = true };
        var doc2 = new User { IdUsuario = 2, IdSigafi = "1700000022", Nombre = "Doc Dos", TablaSigafi = "profesor", EmailInstitucional = "d2@istpet.edu.ec", Activo = true };
        var est1 = new User { IdUsuario = 3, IdSigafi = "1700000023", Nombre = "Est Uno", TablaSigafi = "alumno", EmailInstitucional = "e1@istpet.edu.ec", Activo = true };
        ctx.Users.AddRange(doc1, doc2, est1);
        ctx.InvProyectos.Add(new InvProyecto { IdProyecto = 1, Uuid = "p-sync-1", Titulo = "Proj Sync", Estado = "Borrador" });
        ctx.InvGruposInvestigacion.Add(new InvGrupoInvestigacion { IdGrupo = 1, Uuid = "g-sync-1", Nombre = "Grupo Sync", IdCoordinador = 1, Estado = "Aprobado", Activo = true });
        ctx.InvGruposMiembros.Add(new InvGrupoMiembro { IdGrupoMiembro = 1, IdGrupo = 1, IdUsuario = 3, Rol = "Semillerista", Activo = true });
        await ctx.SaveChangesAsync();

        var authMock = new Mock<IAuthService>();
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000021")).ReturnsAsync(doc1);
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000022")).ReturnsAsync(doc2);
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000023")).ReturnsAsync(est1);
        var notifMock = new Mock<INotificationService>();
        var sigafiMock = new Mock<ISigafiAcademicService>();

        var svc = new ProjectTeamSyncService(ctx, authMock.Object, notifMock.Object, NullLogger<ProjectTeamSyncService>.Instance, sigafiMock.Object);

        // Build from group
        var built = await svc.BuildProjectInvestigadoresFromGroupAsync(1, 1, new List<InvestigadorDto>
        {
            new() { Cedula = "1700000021", HorasSemanales = 5m, Carrera = "Software" },
            new() { Cedula = "1700000023", HorasSemanales = 4m, Carrera = "Software" }
        });
        Assert.Equal(2, built.Count);

        // Sync 1: estudiante intentando ser director + doble director docente -> normalizado
        await svc.SyncInvestigadoresAsync(1, new List<InvestigadorDto>
        {
            new() { Cedula = "1700000023", Rol = "Director", EsDirector = true, NivelAcademico = "Pregrado" },
            new() { Cedula = "1700000021", Rol = "Director", EsDirector = true, HorasSemanales = 4m },
            new() { Cedula = "1700000022", Rol = "Director", EsDirector = true, HorasSemanales = 3m }
        }, isFromWizard: false);
        await ctx.SaveChangesAsync();

        var activeParts = await ctx.InvProyectoParticipantes.Where(p => p.IdProyecto == 1 && p.Activo != false).ToListAsync();
        Assert.Equal(3, activeParts.Count);
        Assert.Single(activeParts, p => p.EsDirector == true);

        // Sync 2: retirar doc2 y desactivar est1, luego reactivar desde wizard
        await svc.SyncInvestigadoresAsync(1, new List<InvestigadorDto>
        {
            new() { Cedula = "1700000021", Rol = "Co-Investigador", HorasSemanales = 6m },
            new() { Cedula = "1700000023", Rol = "Semillerista", Activo = false }
        }, isFromWizard: false);
        await ctx.SaveChangesAsync();

        await svc.SyncInvestigadoresAsync(1, new List<InvestigadorDto>
        {
            new() { Cedula = "1700000021", Rol = "Director", EsDirector = true, HorasSemanales = 6m, NivelAcademico = "Cuarto Nivel" },
            new() { Cedula = "1700000023", Rol = "Semillerista", NivelAcademico = "Pregrado", HorasSemanales = 2m }
        }, isFromWizard: true);
        await ctx.SaveChangesAsync();

        Assert.Equal(2, await ctx.InvProyectoParticipantes.CountAsync(p => p.IdProyecto == 1 && p.Activo == true));
    }

    [Fact]
    public async Task PeerReviewerManagementSubservice_SearchRegisterAndList_Covered()
    {
        await using var ctx = CreateContext(nameof(PeerReviewerManagementSubservice_SearchRegisterAndList_Covered));
        var extRole = new Role { IdRol = 1, CodigoRol = RbacRoles.RevisorExterno, Nombre = "Revisor Externo", EsActivo = true };
        var author = new User { IdUsuario = 1, IdSigafi = "1700000031", Nombre = "Autor", Activo = true, TablaSigafi = "profesor" };
        var existingExt = new User { IdUsuario = 2, IdSigafi = "ext@uni.edu", Nombre = "Externo Uno", Activo = true, TablaSigafi = "otros", EmailInstitucional = "ext@uni.edu" };
        ctx.Roles.Add(extRole);
        ctx.Users.AddRange(author, existingExt);
        ctx.UserRoles.Add(new UserRole { IdUsuario = 2, IdRol = 1, Role = extRole, EsActivo = true });
        ctx.InvUsuariosMetadata.Add(new InvUsuarioMetadata { IdUsuario = 2, Uuid = Guid.NewGuid(), Configuracion = """{"institucion":"EPN"}""", Version = 1 });
        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 1,
            Uuid = "proj-pr-1",
            Titulo = "Proj PR",
            InvProyectoParticipantes = new List<InvProyectoParticipante> { new() { IdProyecto = 1, IdUsuario = 1 } }
        });
        await ctx.SaveChangesAsync();

        var auditMock = new Mock<IAuditService>();
        var periodMock = new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodIdAsync(It.IsAny<CancellationToken>())).ReturnsAsync("2026-I");
        var sigafiMock = new Mock<ISigafiAcademicService>();
        sigafiMock.Setup(s => s.GetTeacherCareersAsync(It.IsAny<IEnumerable<string>>(), "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TeacherCareerLinkDto> { new() { IdProfesor = "1700000032", NombreCarrera = "Software" } });
        var dirMock = new Mock<ISigafiDirectoryService>();
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.DocentesConHorasInvestigacion, "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<SigafiDirectoryPersonDto>
            {
                new() { IdProfesor = "1700000031", NombreCompleto = "Autor", Email = "autor@istpet.edu.ec" },
                new() { IdProfesor = "1700000032", NombreCompleto = "Docente Par", Email = "par@istpet.edu.ec" }
            });

        var svc = new PeerReviewerManagementSubservice(ctx, auditMock.Object, periodMock.Object, sigafiMock.Object, dirMock.Object);

        // Search externos + internos (excluye autor y auto-provisiona docente par)
        var found = (await svc.SearchRevisoresAsync("", soloExternos: false, projectUuid: "proj-pr-1")).ToList();
        Assert.Equal(2, found.Count);
        Assert.Contains(found, r => r.EsExterno && r.Institucion == "EPN");
        Assert.Contains(found, r => !r.EsExterno && r.Carrera == "Software");

        // Register nuevo externo + re-registro sobre existente
        var uuid1 = await svc.RegisterRevisorExternoAsync(new RegistrarRevisorExternoDto
        {
            Cedula = "1700000099",
            Nombres = "Carlos",
            Apellidos = "Externo",
            Email = "carlos@ext.edu",
            Institucion = "ESPE",
            GradoAcademico = "PhD",
            Especialidad = "Redes"
        }, directorId: 1);
        Assert.False(string.IsNullOrWhiteSpace(uuid1));

        var uuid2 = await svc.RegisterRevisorExternoAsync(new RegistrarRevisorExternoDto
        {
            Cedula = "1700000099",
            Nombres = "Carlos",
            Apellidos = "Externo",
            Email = "carlos@ext.edu",
            Institucion = "ESPE"
        }, directorId: 1);
        Assert.Equal(uuid1, uuid2);

        var externos = (await svc.GetRevisoresExternosAsync()).ToList();
        Assert.Equal(2, externos.Count);
    }

    [Fact]
    public async Task DocumentInstancesController_MaintenanceAndUiConfig_Covered()
    {
        await using var ctx = CreateContext(nameof(DocumentInstancesController_MaintenanceAndUiConfig_Covered));
        var rubrica = new InvRubrica
        {
            IdRubrica = 1,
            Nombre = "Rúbrica Oficial",
            Activo = true,
            CriteriosJson = """[{"IdCriterio":1,"Nombre":"Pertinencia","PesoPorcentaje":50,"Orden":1},{"IdCriterio":2,"Nombre":"Metodología","PesoPorcentaje":50,"Orden":2}]"""
        };
        ctx.InvRubricas.Add(rubrica);

        var instRubrica = DocumentInstance.Create("RUBRICA_EVALUACION", 1, "1", "revisor");
        var instOficio = DocumentInstance.Create("OFICIO_APROBACION", 1, "proj-1", "admin");
        ctx.DocumentInstances.AddRange(instRubrica, instOficio);
        await ctx.SaveChangesAsync();

        var blocksJson = """[{"id":"sec1","type":"rich_text","title":"Resumen","isActive":true,"config":{"fieldName":"resumen"}}]""";
        var blocksB64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(blocksJson));

        var tplDynamic = DocumentTemplate.Create("TPL_DYN", "Dinámica", $"<!-- DIITRA_SECTIONS_JSON: {blocksB64} --><p>Ok</p>", DocumentCategory.Protocolo);
        var tplOficio = DocumentTemplate.Create("OFICIO_APROBACION", "Oficio", "<p>Oficio</p>", DocumentCategory.ActaAprobacion);
        var tplRubrica = DocumentTemplate.Create("RUBRICA_EVALUACION", "Rúbrica", "<p>Rubrica</p>", DocumentCategory.Protocolo);
        var tplNative = DocumentTemplate.Create("NATIVA", "Nativa", "<p>Nativa</p>", DocumentCategory.Protocolo);

        var engineMock = new Mock<IDocumentEngine>();
        engineMock.Setup(e => e.GetAvailableTemplatesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<DocumentTemplate> { tplDynamic, tplOficio, tplRubrica, tplNative });

        var instSvcMock = new Mock<IDocumentInstanceService>();
        instSvcMock.Setup(s => s.GetObsoleteDocumentDiagnosisAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(Array.Empty<object>());
        instSvcMock.Setup(s => s.PurgeAllObsoleteDocumentFilesAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(3);
        instSvcMock.Setup(s => s.PurgeObsoleteFileByUuidAsync("ok-uuid", It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        instSvcMock.Setup(s => s.PurgeObsoleteFileByUuidAsync("miss-uuid", It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);

        var envMock = new Mock<IHostEnvironment>();
        envMock.SetupGet(e => e.ContentRootPath).Returns(Path.GetTempPath());

        var controller = new DocumentInstancesController(
            instSvcMock.Object,
            engineMock.Object,
            new Mock<IDocumentDataOrchestrator>().Object,
            ctx,
            Array.Empty<IDocumentBlockProvider>(),
            envMock.Object)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = BuildPrincipal("1", RbacRoles.Docente, isSuperAdmin: false) }
            }
        };

        // UI Configs
        Assert.IsType<NotFoundObjectResult>(await controller.GetUiConfig("NO_EXISTE", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetUiConfig("TPL_DYN", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetUiConfig("OFICIO_APROBACION", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetUiConfig("NATIVA", CancellationToken.None));

        Assert.IsType<NotFoundObjectResult>(await controller.GetInstanceUiConfig("no-existe", CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetInstanceUiConfig(instRubrica.Uuid, CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.GetInstanceUiConfig(instOficio.Uuid, CancellationToken.None));

        // Maintenance: non-superadmin -> Forbid
        Assert.IsType<ForbidResult>(await controller.DiagnoseObsolete(CancellationToken.None));
        Assert.IsType<ForbidResult>(await controller.PurgeAllObsolete(CancellationToken.None));
        Assert.IsType<ForbidResult>(await controller.PurgeObsoleteFile("ok-uuid", CancellationToken.None));

        // Maintenance: superadmin -> Ok / NotFound
        controller.ControllerContext.HttpContext.User = BuildPrincipal("1", RbacRoles.Admin, isSuperAdmin: true);
        Assert.IsType<OkObjectResult>(await controller.DiagnoseObsolete(CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.PurgeAllObsolete(CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.PurgeObsoleteFile("ok-uuid", CancellationToken.None));
        Assert.IsType<NotFoundObjectResult>(await controller.PurgeObsoleteFile("miss-uuid", CancellationToken.None));
    }

    [Fact]
    public async Task ProjectsController_CoreEndpointsAndPermissions_Covered()
    {
        await using var ctx = CreateContext(nameof(ProjectsController_CoreEndpointsAndPermissions_Covered));
        var proj = new InvProyecto { IdProyecto = 1, Uuid = "proj-ctrl-1", Titulo = "Proj Ctrl", Estado = "En Ejecución" };
        ctx.InvProyectos.Add(proj);
        ctx.InvProyectoParticipantes.Add(new InvProyectoParticipante { IdProyecto = 1, IdUsuario = 1, Activo = true });
        var docInf = DocumentInstance.Create("INFORME_FINAL_INVESTIGACION", 1, "proj-ctrl-1", "doc");
        docInf.TransitionTo(DocumentState.Signed);
        ctx.DocumentInstances.Add(docInf);
        await ctx.SaveChangesAsync();

        var orchMock = new Mock<IProjectOrchestrator>();
        orchMock.Setup(o => o.IsSystemAdminAsync("1")).ReturnsAsync(true);
        orchMock.Setup(o => o.GetUserInternalIdBySigafiIdAsync("1")).ReturnsAsync(1);
        orchMock.Setup(o => o.GetAllProjectsAsync(It.IsAny<string?>())).ReturnsAsync(new List<ProyectoResumenDto>());
        orchMock.Setup(o => o.GetMyProjectsAsync(It.IsAny<string>(), It.IsAny<string?>())).ReturnsAsync(new List<ProyectoResumenDto>());
        orchMock.Setup(o => o.GetProjectDetailAsync("proj-ctrl-1")).ReturnsAsync(new ProyectoDto { Uuid = "proj-ctrl-1" });
        orchMock.Setup(o => o.SyncProjectWizardDataAsync(It.IsAny<ProyectoDto>(), It.IsAny<string?>()))
            .ReturnsAsync(new SyncResult { Success = true, Uuid = "proj-ctrl-1" });

        var signMock = new Mock<IProjectSigningService>();
        signMock.Setup(s => s.GeneratePdfAsync(It.IsAny<ProyectoDto>(), It.IsAny<bool>(), It.IsAny<bool>(), It.IsAny<string?>()))
            .ReturnsAsync(new DocumentResult { PdfBytes = DummyPdf, FileName = "doc.pdf" });
        signMock.Setup(s => s.SignDocumentAsync(It.IsAny<byte[]?>(), It.IsAny<string?>(), "proj-ctrl-1", It.IsAny<ClaimsPrincipal>(), It.IsAny<string?>(), It.IsAny<string?>()))
            .ReturnsAsync(new ProjectSignResult { Success = true, PdfBytes = DummyPdf, FileName = "signed.pdf" });
        signMock.Setup(s => s.SignDocumentAsync(It.IsAny<byte[]?>(), It.IsAny<string?>(), "fail", It.IsAny<ClaimsPrincipal>(), It.IsAny<string?>(), It.IsAny<string?>()))
            .ReturnsAsync(new ProjectSignResult { Success = false, StatusCode = 400, ErrorMessage = "Error" });

        var controller = new ProjectsController(
            orchMock.Object,
            signMock.Object,
            new Mock<IProjectExpensesService>().Object,
            new Mock<IProjectScheduleService>().Object,
            new Mock<IProjectPublishingService>().Object)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = BuildPrincipal("1", RbacRoles.Admin, isSuperAdmin: true) }
            }
        };

        Assert.IsType<FileContentResult>(await controller.GeneratePdf(new ProyectoDto()));
        Assert.IsType<FileContentResult>(await controller.GeneratePdfBlindReview(new ProyectoDto()));
        Assert.IsType<OkObjectResult>(controller.CreateDraft(new ProyectoDto()));
        Assert.IsType<FileContentResult>(await controller.SignDocument(null, null, "proj-ctrl-1"));
        Assert.Equal(400, Assert.IsType<ObjectResult>(await controller.SignDocument(null, null, "fail")).StatusCode);
        Assert.IsType<OkObjectResult>(await controller.UpdateSection("proj-ctrl-1", new Dictionary<string, object>()));

        var wfMock = new Mock<IWorkflowEngineService>();
        wfMock.Setup(w => w.TransicionarEstadoAsync("proj-ctrl-1", "Finalizado", 1, "Obs", It.IsAny<DateOnly?>())).ReturnsAsync(true);
        wfMock.Setup(w => w.GetTrazabilidadAsync("proj-ctrl-1")).ReturnsAsync(Array.Empty<object>());
        Assert.IsType<OkObjectResult>(await controller.TransitionState("proj-ctrl-1", "Finalizado", "Obs", "2026-12-01", wfMock.Object));
        Assert.IsType<OkObjectResult>(await controller.GetTraceability("proj-ctrl-1", wfMock.Object));

        var notifMock = new Mock<INotificationService>();
        Assert.IsType<OkObjectResult>(await controller.DevolverInformeFinal("proj-ctrl-1", "Ajustar conclusiones", "2026-11-30", ctx, notifMock.Object));

        var certMock = new Mock<ICertificateIssuanceService>();
        certMock.Setup(c => c.IssueProjectCompletionCertificatesAsync(1, It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<IssuedCertificateResultDto> { new() });
        Assert.IsType<OkObjectResult>(await controller.IssueProjectCertificatesByUuid("proj-ctrl-1", ctx, certMock.Object));

        Assert.IsType<BadRequestObjectResult>(await controller.SavePreviewData(new ProyectoDto { Uuid = "" }));
        Assert.IsType<OkObjectResult>(await controller.SavePreviewData(new ProyectoDto { Uuid = "proj-ctrl-1" }));
        Assert.IsType<OkObjectResult>(await controller.List());
        Assert.IsType<OkObjectResult>(await controller.GetMyProjects());
        Assert.IsType<OkObjectResult>(await controller.GetDetail("proj-ctrl-1"));

        // Estudiante no puede crear borrador
        controller.ControllerContext.HttpContext.User = BuildPrincipal("2", RbacRoles.Estudiante, isSuperAdmin: false, tablaSigafi: "alumno");
        Assert.Equal(403, Assert.IsType<ObjectResult>(controller.CreateDraft(new ProyectoDto())).StatusCode);
    }
}
