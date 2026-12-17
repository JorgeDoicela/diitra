using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.Research;
using diitra_infrastructure.data.models;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

public class GroupsServiceTests
{
    private static DiitraContext CreateInMemoryContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static GroupsWorkflowService CreateWorkflowService(DiitraContext context)
    {
        return new GroupsWorkflowService(
            context,
            new Mock<IAuditService>().Object,
            new Mock<IAuthService>().Object,
            new Mock<IServiceScopeFactory>().Object,
            NullLogger<GroupsWorkflowService>.Instance,
            new Mock<IMediator>().Object,
            new Mock<IGroupCareerResolverService>().Object);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Groups")]
    public async Task GetAllAsync_NoAdminSinUserSigafiId_RetornaVacioFailClosed()
    {
        using var context = CreateInMemoryContext(nameof(GetAllAsync_NoAdminSinUserSigafiId_RetornaVacioFailClosed));
        context.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 1,
            Uuid = Guid.NewGuid().ToString(),
            Nombre = "Grupo Privado",
            Siglas = "GP",
            Estado = "Pendiente",
            Activo = false
        });
        await context.SaveChangesAsync();

        var service = new GroupsQueryService(context);
        var result = await service.GetAllAsync(search: null, userSigafiId: null, isAdmin: false);

        Assert.Empty(result);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Groups")]
    public async Task UpdateAsync_EstadoRechazadoOEnEvaluacion_MantieneActivoFalse()
    {
        using var context = CreateInMemoryContext(nameof(UpdateAsync_EstadoRechazadoOEnEvaluacion_MantieneActivoFalse));
        var uuid = Guid.NewGuid().ToString();
        context.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 2,
            Uuid = uuid,
            Nombre = "Grupo Ejemplo",
            Siglas = "GE",
            TipoGrupo = "Investigación",
            Estado = "Pendiente",
            Activo = false
        });
        await context.SaveChangesAsync();

        var service = CreateWorkflowService(context);

        var updated = await service.UpdateAsync(uuid, new CreateGroupDto
        {
            Nombre = "Grupo Ejemplo",
            Siglas = "GE",
            TipoGrupo = "Investigación",
            Estado = "Rechazado"
        });

        Assert.False(updated.Activo);
        Assert.Equal("Rechazado", updated.Estado);
        Assert.Null(updated.ResolucionAprobacion);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Groups")]
    public async Task UpdateAsync_TipoGrupoOUrlInvalida_Rechaza()
    {
        using var context = CreateInMemoryContext(nameof(UpdateAsync_TipoGrupoOUrlInvalida_Rechaza));
        var uuid = Guid.NewGuid().ToString();
        context.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 3,
            Uuid = uuid,
            Nombre = "Grupo Ejemplo",
            Siglas = "GE",
            TipoGrupo = "Investigación",
            Estado = "Pendiente"
        });
        await context.SaveChangesAsync();

        var service = CreateWorkflowService(context);

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.UpdateAsync(uuid, new CreateGroupDto
        {
            Nombre = "Grupo Ejemplo",
            Siglas = "GE",
            TipoGrupo = "Invalido"
        }));

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.UpdateAsync(uuid, new CreateGroupDto
        {
            Nombre = "Grupo Ejemplo",
            Siglas = "GE",
            TipoGrupo = "Investigación",
            LinkWhatsapp = "javascript:alert(1)"
        }));
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Groups")]
    public async Task StartReviewAndReactivate_ValidanTransicionesDeEstado()
    {
        using var context = CreateInMemoryContext(nameof(StartReviewAndReactivate_ValidanTransicionesDeEstado));
        var uuid = Guid.NewGuid().ToString();
        context.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 4,
            Uuid = uuid,
            Nombre = "Grupo Consolidado",
            Siglas = "GC",
            TipoGrupo = "Investigación",
            Estado = "Aprobado",
            Activo = false
        });
        await context.SaveChangesAsync();

        var service = CreateWorkflowService(context);

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.StartReviewAsync(uuid));

        var reactivated = await service.ReactivateAsync(uuid);
        Assert.True(reactivated);

        var reloaded = await context.InvGruposInvestigacion.SingleAsync(g => g.Uuid == uuid);
        Assert.True(reloaded.Activo);
    }

    [Fact]
    [Trait("Category", "Unit")]
    [Trait("Feature", "Groups")]
    public async Task BuildGroupDocumentDataAsync_ExcluyeMiembrosInactivos()
    {
        using var context = CreateInMemoryContext(nameof(BuildGroupDocumentDataAsync_ExcluyeMiembrosInactivos));
        var uuid = Guid.NewGuid().ToString();
        var activeTeacher = new User { IdUsuario = 70, IdSigafi = "1700000070", Nombre = "Docente Activo", TablaSigafi = "profesor", EmailInstitucional = "activo@ejemplo.edu.ec" };
        var inactiveTeacher = new User { IdUsuario = 71, IdSigafi = "1700000071", Nombre = "Docente Retirado", TablaSigafi = "profesor", EmailInstitucional = "retirado@ejemplo.edu.ec" };
        context.Users.AddRange(activeTeacher, inactiveTeacher);
        context.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 7,
            Uuid = uuid,
            Nombre = "Grupo Documental",
            Siglas = "GD",
            TipoGrupo = "Investigación",
            Estado = "Pendiente",
            InvGruposMiembros = new List<InvGrupoMiembro>
            {
                new() { IdGrupoMiembro = 1, IdUsuario = 70, Rol = "Miembro Docente", Activo = true },
                new() { IdGrupoMiembro = 2, IdUsuario = 71, Rol = "Miembro Docente", Activo = false }
            }
        });
        await context.SaveChangesAsync();

        var orchestrator = new GroupDocumentOrchestrator(
            context,
            new Mock<IDocumentEngine>().Object,
            NullLogger<GroupDocumentOrchestrator>.Instance);

        var data = (Dictionary<string, object>)await orchestrator.BuildGroupDocumentDataAsync(uuid);
        var docentes = (List<object>)data["miembros_docentes"];

        Assert.Single(docentes);
    }
}
