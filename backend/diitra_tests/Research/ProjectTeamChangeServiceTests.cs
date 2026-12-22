using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using Diitra.Domain.Common.Documents;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_domain.Research;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
[Trait("Feature", "ProjectTeamChange")]
public class ProjectTeamChangeServiceTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new DiitraContext(options);
    }

    private static (
        ProjectTeamChangeService Sut,
        Mock<IAuthService> AuthMock,
        Mock<IAuditService> AuditMock,
        Mock<IProjectQueryService> QueryMock,
        Mock<IProjectSecurityService> SecurityMock,
        Mock<IProjectTeamSyncService> SyncMock,
        Mock<IProjectTeamValidator> ValidatorMock)
        CreateSut(DiitraContext ctx)
    {
        var authMock = new Mock<IAuthService>();
        var auditMock = new Mock<IAuditService>();
        var queryMock = new Mock<IProjectQueryService>();
        queryMock.Setup(q => q.ResolveCanonicalUuidAsync(It.IsAny<string>()))
            .ReturnsAsync((string u) => u);
        var securityMock = new Mock<IProjectSecurityService>();
        var syncMock = new Mock<IProjectTeamSyncService>();
        var validatorMock = new Mock<IProjectTeamValidator>();

        var sut = new ProjectTeamChangeService(
            ctx,
            authMock.Object,
            auditMock.Object,
            queryMock.Object,
            securityMock.Object,
            syncMock.Object,
            NullLogger<ProjectTeamChangeService>.Instance,
            validatorMock.Object);

        return (sut, authMock, auditMock, queryMock, securityMock, syncMock, validatorMock);
    }

    [Fact]
    public async Task CreateTeamChangeRequestAsync_ValidaReglasYRegistraSolicitud()
    {
        await using var ctx = CreateContext(nameof(CreateTeamChangeRequestAsync_ValidaReglasYRegistraSolicitud));
        ctx.Users.Add(new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Docente Solicitante" });
        ctx.InvProyectos.AddRange(
            new InvProyecto { IdProyecto = 1, Uuid = "proj-ind", Titulo = "Individual", TieneGrupo = false },
            new InvProyecto { IdProyecto = 2, Uuid = "proj-grp", Titulo = "De Grupo", TieneGrupo = true, IdGrupo = 10 }
        );
        await ctx.SaveChangesAsync();

        var (sut, _, auditMock, _, _, _, _) = CreateSut(ctx);

        // Proyecto inexistente
        var notFound = await sut.CreateTeamChangeRequestAsync("nope", "1700000001", new TeamChangeRequestDto { Tipo = "ALTA", Motivo = "M", CedulaObjetivo = "1700000002" });
        Assert.False(notFound.Success);

        // Motivo vacío
        var noReason = await sut.CreateTeamChangeRequestAsync("proj-ind", "1700000001", new TeamChangeRequestDto { Tipo = "ALTA", Motivo = "" });
        Assert.False(noReason.Success);

        // Tipo inválido
        var badType = await sut.CreateTeamChangeRequestAsync("proj-ind", "1700000001", new TeamChangeRequestDto { Tipo = "OTRO", Motivo = "Motivo", CedulaObjetivo = "1700000002" });
        Assert.False(badType.Success);

        // Grupo formal bloquea ALTA/BAJA
        var groupBlocked = await sut.CreateTeamChangeRequestAsync("proj-grp", "1700000001", new TeamChangeRequestDto { Tipo = "ALTA", Motivo = "Motivo", CedulaObjetivo = "1700000002" });
        Assert.False(groupBlocked.Success);
        Assert.Contains("Grupo Formal", groupBlocked.Message);

        // Falta cédula objetivo
        var noCedula = await sut.CreateTeamChangeRequestAsync("proj-ind", "1700000001", new TeamChangeRequestDto { Tipo = "ALTA", Motivo = "Motivo" });
        Assert.False(noCedula.Success);

        // Solicitante inexistente
        var noRequester = await sut.CreateTeamChangeRequestAsync("proj-ind", "9999999999", new TeamChangeRequestDto { Tipo = "ALTA", Motivo = "Motivo", CedulaObjetivo = "1700000002" });
        Assert.False(noRequester.Success);

        // Registro exitoso
        var ok = await sut.CreateTeamChangeRequestAsync("proj-ind", "1700000001", new TeamChangeRequestDto
        {
            Tipo = "ALTA",
            Motivo = "Incorporación de co-investigador",
            CedulaObjetivo = "1700000002",
            RolPropuesto = "Co-Investigador"
        });
        Assert.True(ok.Success);
        Assert.False(string.IsNullOrWhiteSpace(ok.Uuid));
        auditMock.Verify(a => a.LogActionAsync(1, "SOLICITUD_CAMBIO_EQUIPO", It.IsAny<string>(), "INVESTIGACION", null, It.IsAny<string>()), Times.Once);

        // GetTeamChangeRequestsAsync
        var list = await sut.GetTeamChangeRequestsAsync("proj-ind");
        Assert.Single(list);
        Assert.Equal("PENDIENTE", list[0].Estado);
        Assert.Empty(await sut.GetTeamChangeRequestsAsync("inexistente"));
    }

    [Fact]
    public async Task ReviewTeamChangeRequestAsync_EjecutaAltaBajaCambioDirectorYCambioGrupo()
    {
        await using var ctx = CreateContext(nameof(ReviewTeamChangeRequestAsync_EjecutaAltaBajaCambioDirectorYCambioGrupo));
        var adminUser = new User { IdUsuario = 100, IdSigafi = "1700000100", Nombre = "Admin Ejemplo" };
        var doc1 = new User { IdUsuario = 1, IdSigafi = "1700000001", TablaSigafi = "profesor", Nombre = "Director Uno", EmailInstitucional = "dir1@ejemplo.edu.ec" };
        var doc2 = new User { IdUsuario = 2, IdSigafi = "1700000002", TablaSigafi = "profesor", Nombre = "Docente Dos", EmailInstitucional = "doc2@ejemplo.edu.ec" };
        var est1 = new User { IdUsuario = 3, IdSigafi = "1700000003", TablaSigafi = "alumno", Nombre = "Estudiante Ejemplo", EmailInstitucional = "est@ejemplo.edu.ec" };

        ctx.Users.AddRange(adminUser, doc1, doc2, est1);
        ctx.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 7,
            Uuid = "grp-7",
            Nombre = "Grupo Innovación",
            Estado = "Aprobado",
            Activo = true
        });

        var initialMeta = JsonSerializer.Serialize(new ProyectoDto
        {
            Uuid = "proj-exec",
            DirectorProyecto = "Director Uno",
            Investigadores = new List<InvestigadorDto>
            {
                new() { Cedula = "1700000001", Nombre = "Director Uno", Rol = ResearchRoles.Project.Director, Activo = true, EsDirector = true }
            }
        });
        ctx.InvProyectos.Add(new InvProyecto
        {
            IdProyecto = 10,
            Uuid = "proj-exec",
            Titulo = "Proyecto Ejecución",
            TieneGrupo = false,
            MetadataCacesJson = initialMeta
        });
        var docInst = DocumentInstance.Create("PROTOCOLO_INVESTIGACION", 1, "proj-exec", "1700000001");
        docInst.UpdateDataSnapshot(JsonSerializer.Serialize(new { Titulo = "Proyecto Ejecución" }));
        ctx.DocumentInstances.Add(docInst);
        await ctx.SaveChangesAsync();

        var (sut, authMock, _, _, securityMock, syncMock, _) = CreateSut(ctx);
        securityMock.Setup(s => s.IsSystemAdminAsync("1700000100")).ReturnsAsync(true);
        securityMock.Setup(s => s.IsSystemAdminAsync("1700000001")).ReturnsAsync(false);
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000002")).ReturnsAsync(doc2);
        authMock.Setup(a => a.GetOrProvisionUserByCedulaAsync("1700000003")).ReturnsAsync(est1);
        syncMock.Setup(s => s.BuildProjectInvestigadoresFromGroupAsync(7, 10, It.IsAny<List<InvestigadorDto>?>()))
            .ReturnsAsync(new List<InvestigadorDto>
            {
                new() { Cedula = "1700000002", Nombre = "Docente Dos", Rol = ResearchRoles.Project.Director, Activo = true, EsDirector = true }
            });

        // No admin rechazado
        var notAdmin = await sut.ReviewTeamChangeRequestAsync("proj-exec", "req-x", "1700000001", new TeamChangeReviewDto { Aprobar = true });
        Assert.False(notAdmin.Success);

        // 1. ALTA y ejecutar
        var reqAlta = await sut.CreateTeamChangeRequestAsync("proj-exec", "1700000001", new TeamChangeRequestDto
        {
            Tipo = "ALTA",
            CedulaObjetivo = "1700000002",
            Motivo = "Sumar docente"
        });
        var resAlta = await sut.ReviewTeamChangeRequestAsync("proj-exec", reqAlta.Uuid!, "1700000100", new TeamChangeReviewDto
        {
            Aprobar = true,
            Ejecutar = true,
            ResolucionAprobacion = "RES-001"
        });
        Assert.True(resAlta.Success);

        // Reprocesar ya ejecutada falla
        var resDup = await sut.ReviewTeamChangeRequestAsync("proj-exec", reqAlta.Uuid!, "1700000100", new TeamChangeReviewDto { Aprobar = false });
        Assert.False(resDup.Success);

        // 2. CAMBIO_DIRECTOR a alumno debe fallar
        var reqDirEst = await sut.CreateTeamChangeRequestAsync("proj-exec", "1700000001", new TeamChangeRequestDto
        {
            Tipo = "CAMBIO_DIRECTOR",
            CedulaObjetivo = "1700000003",
            Motivo = "Intento inválido"
        });
        var resDirEst = await sut.ReviewTeamChangeRequestAsync("proj-exec", reqDirEst.Uuid!, "1700000100", new TeamChangeReviewDto { Aprobar = true, Ejecutar = true });
        Assert.False(resDirEst.Success);

        // 3. CAMBIO_DIRECTOR a docente existente
        var reqDirDoc = await sut.CreateTeamChangeRequestAsync("proj-exec", "1700000001", new TeamChangeRequestDto
        {
            Tipo = "CAMBIO_DIRECTOR",
            CedulaObjetivo = "1700000002",
            Motivo = "Relevo de dirección"
        });
        var resDirDoc = await sut.ReviewTeamChangeRequestAsync("proj-exec", reqDirDoc.Uuid!, "1700000100", new TeamChangeReviewDto { Aprobar = true, Ejecutar = true });
        Assert.True(resDirDoc.Success);

        // 4. BAJA de integrante no existente falla; BAJA de existente funciona
        var reqBajaNo = await sut.CreateTeamChangeRequestAsync("proj-exec", "1700000001", new TeamChangeRequestDto
        {
            Tipo = "BAJA",
            CedulaObjetivo = "1700000003",
            Motivo = "No existe"
        });
        Assert.False((await sut.ReviewTeamChangeRequestAsync("proj-exec", reqBajaNo.Uuid!, "1700000100", new TeamChangeReviewDto { Aprobar = true, Ejecutar = true })).Success);

        // Rechazo limpio de una solicitud pendiente
        var reqRechazar = await sut.CreateTeamChangeRequestAsync("proj-exec", "1700000001", new TeamChangeRequestDto
        {
            Tipo = "BAJA",
            CedulaObjetivo = "1700000003",
            Motivo = "Solicitud para rechazar"
        });
        var resRechazo = await sut.ReviewTeamChangeRequestAsync("proj-exec", reqRechazar.Uuid!, "1700000100", new TeamChangeReviewDto { Aprobar = false, ObservacionRevision = "No procede" });
        Assert.True(resRechazo.Success);

        // 5. CAMBIO_GRUPO exitoso
        var reqGrupo = await sut.CreateTeamChangeRequestAsync("proj-exec", "1700000001", new TeamChangeRequestDto
        {
            Tipo = "CAMBIO_GRUPO",
            CedulaObjetivo = "grp-7",
            Motivo = "Adscripción formal"
        });
        var resGrupo = await sut.ReviewTeamChangeRequestAsync("proj-exec", reqGrupo.Uuid!, "1700000100", new TeamChangeReviewDto { Aprobar = true, Ejecutar = true });
        Assert.True(resGrupo.Success);

        var updatedProject = await ctx.InvProyectos.SingleAsync(p => p.IdProyecto == 10);
        Assert.True(updatedProject.TieneGrupo);
        Assert.Equal(7, updatedProject.IdGrupo);
        Assert.Equal("GRUPO", updatedProject.ModalidadEquipo);
    }
}
