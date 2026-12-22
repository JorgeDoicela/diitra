using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Common.Documents;
using diitra_application.Common.Notifications;
using diitra_application.Research.Dtos;
using diitra_application.Security;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public sealed class ConvocatoriaAndDocWorkflowCoverageTests
{
    private static readonly string[] DocenteRoles = { "DOCENTE" };
    private static readonly string[] AdminRoles = { "ADMIN" };
    private static readonly string[] EstudianteRoles = { "ESTUDIANTE" };

    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    public async Task ConvocatoriaService_StatusDeleteRestorePurgeAndCatalogs_Work()
    {
        await using var ctx = CreateContext(nameof(ConvocatoriaService_StatusDeleteRestorePurgeAndCatalogs_Work));
        ctx.Periodos.Add(new Periodo { IdPeriodo = "2026-I", Detalle = "2026-I", Activo = true });
        ctx.InvRubricas.Add(new InvRubrica { IdRubrica = 1, Nombre = "Rúbrica Estándar", Activo = true });
        ctx.InvLineasInvestigacion.Add(new InvLineaInvestigacion { IdLinea = 1, Uuid = "lin-1", CodigoLinea = "LIN-01", NombreLinea = "IA y Datos", Activo = true });
        ctx.InvTiposConvocatoria.Add(new InvTipoConvocatoria { IdTipoConvocatoria = 1, Nombre = "Ordinaria" });
        await ctx.SaveChangesAsync();

        var notifMock = new Mock<INotificationService>();
        var auditMock = new Mock<IAuditService>();
        var sp = new ServiceCollection().BuildServiceProvider();
        var scopeFactory = sp.GetRequiredService<IServiceScopeFactory>();

        var sut = new ConvocatoriaService(ctx, notifMock.Object, auditMock.Object, NullLogger<ConvocatoriaService>.Instance, scopeFactory);

        var uuid = await sut.CreateAsync(new CreateConvocatoriaDto
        {
            CodigoConvocatoria = "CONV-COV-2026",
            Titulo = "Convocatoria Cobertura",
            IdPeriodo = "2026-I",
            Anio = "2026",
            TiposConvocatoriaIds = new List<int> { 1 },
            FechaApertura = new DateOnly(2026, 2, 1),
            FechaCierre = new DateOnly(2026, 12, 1)
        });

        Assert.NotEmpty(await sut.GetAllAsync());
        Assert.NotNull(await sut.GetActivePeriodsAsync());
        Assert.NotEmpty(await sut.GetCatalogosTiposAsync());
        Assert.NotEmpty(await sut.GetCatalogosRubricasAsync());
        Assert.NotEmpty(await sut.GetCatalogosLineasAsync());

        // Update catalogo tipo
        var updTipo = await sut.UpdateCatalogoTipoAsync(1, new CreateTipoConvocatoriaDto { Nombre = "Ordinaria Editada", Descripcion = "Desc" });
        Assert.NotNull(updTipo);

        // ChangeStatus -> Publicada -> Cerrada
        Assert.True(await sut.ChangeStatusAsync(uuid, "Publicada"));
        Assert.True(await sut.ChangeStatusAsync(uuid, "Cerrada"));

        // PublishWithAudience
        Assert.True(await sut.PublishWithAudienceAsync(uuid, new PublishConvocatoriaRequest { IncluirTodosDocentes = true }));

        // Delete -> Restore -> Delete -> Purge
        Assert.True(await sut.DeleteAsync(uuid, "1700000001"));
        Assert.True(await sut.RestoreAsync(uuid, "1700000001"));
        Assert.True(await sut.DeleteAsync(uuid, "1700000001"));
        Assert.True(await sut.PurgeAsync(uuid, "1700000001"));
        Assert.Null(await sut.GetByUuidAsync(uuid));
    }

    [Fact]
    public async Task DocumentWorkflowService_CustomConfigAndNotFoundPaths_Work()
    {
        await using var ctx = CreateContext(nameof(DocumentWorkflowService_CustomConfigAndNotFoundPaths_Work));

        var customWfJson = """
        {
          "states": ["Borrador", "EnRevision", "Observado", "Aprobado"],
          "transitions": [
            { "from": "Borrador", "to": "EnRevision", "label": "Enviar", "allowedRoles": ["DOCENTE"], "requiresMotivo": false },
            { "from": "EnRevision", "to": "Observado", "label": "Observar", "allowedRoles": ["ADMIN"], "requiresMotivo": true },
            { "from": "EnRevision", "to": "Aprobado", "label": "Aprobar", "allowedRoles": ["ADMIN"], "requiresMotivo": false }
          ]
        }
        """;

        var tpl = DocumentTemplate.Create(
            code: "CUSTOM_WF_TPL",
            name: "Plantilla Custom WF",
            htmlContent: "<div>Doc</div>",
            category: DocumentCategory.InformeAvance,
            requiresSignature: false,
            workflowConfigJson: customWfJson);

        var inst = DocumentInstance.Create("CUSTOM_WF_TPL", 1, "proj-wf-doc-1", "docente");
        ctx.DocumentTemplates.Add(tpl);
        ctx.DocumentInstances.Add(inst);
        await ctx.SaveChangesAsync();

        var svc = new DocumentWorkflowService(ctx);

        // Instancia inexistente
        Assert.Null(await svc.GetCapabilitiesAsync("missing", 1, DocenteRoles));
        Assert.False((await svc.TransitionStateAsync("missing", new TransitionWorkflowRequest("EnRevision"), 1, DocenteRoles)).Success);
        Assert.Null(await svc.AddObservacionAsync("missing", new CreateObservacionRequest("S1", "D1"), 1, AdminRoles));
        Assert.False(await svc.SubsanarObservacionAsync("missing", "obs", new SubsanarObservacionRequest("R")));
        Assert.False(await svc.AprobarObservacionAsync("missing", "obs"));
        Assert.Empty(await svc.GetObservacionesAsync("missing"));
        Assert.Empty(await svc.GetTrazabilidadAsync("missing"));

        // Rol no autorizado para transición Borrador -> EnRevision
        var denied = await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("EnRevision"), 2, EstudianteRoles);
        Assert.False(denied.Success);

        // Docente sí puede enviar a EnRevision
        var ok = await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("EnRevision"), 1, DocenteRoles);
        Assert.True(ok.Success);

        // Observaciones
        var obs = await svc.AddObservacionAsync(inst.Uuid, new CreateObservacionRequest("Resumen", "Ampliar detalle"), 2, AdminRoles);
        Assert.NotNull(obs);
        var obsList = await svc.GetObservacionesAsync(inst.Uuid);
        Assert.Single(obsList);
    }
}
