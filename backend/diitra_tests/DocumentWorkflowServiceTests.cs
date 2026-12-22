using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using Diitra.Infrastructure.Common.Documents;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace diitra_tests
{
    [Trait("Category", "Unit")]
    public class DocumentWorkflowServiceTests
    {
        private static readonly string[] DocenteRoles = { "DOCENTE" };
        private static readonly string[] AdminRoles = { "ADMIN" };
        private static readonly string[] CoordinadorRoles = { "COORDINADOR" };

        private static DiitraContext CreateInMemoryContext()
        {
            var options = new DbContextOptionsBuilder<DiitraContext>()
                .UseInMemoryDatabase($"diitra_fase3_{Guid.NewGuid()}")
                .Options;
            return new DiitraContext(options);
        }

        [Fact]
        public async Task WorkflowService_DefaultTransitionsAndTrazabilidad_WorkEndToEnd()
        {
            await using var ctx = CreateInMemoryContext();
            var tpl = DocumentTemplate.Create(
                code: "ACTA_GENERICA",
                name: "Acta Genérica",
                htmlContent: "<div>Acta</div>",
                category: DocumentCategory.ActaAprobacion,
                requiresSignature: true);
            var inst = DocumentInstance.Create("ACTA_GENERICA", 1, "proj-1", "docente");
            ctx.DocumentTemplates.Add(tpl);
            ctx.DocumentInstances.Add(inst);
            await ctx.SaveChangesAsync();

            var svc = new DocumentWorkflowService(ctx);

            // Transición inválida Borrador -> Aprobado debe fallar
            var invalid = await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("Aprobado"), 1, DocenteRoles);
            Assert.False(invalid.Success);

            // Borrador -> EnRevision
            var toReview = await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("EnRevision"), 1, DocenteRoles);
            Assert.True(toReview.Success);
            Assert.Equal("EnRevision", toReview.NewState);

            // EnRevision -> Observado sin motivo debe fallar
            var obsNoMotivo = await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("Observado"), 2, AdminRoles);
            Assert.False(obsNoMotivo.Success);

            // EnRevision -> Observado con motivo
            var obsOk = await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("Observado", "Completar anexos"), 2, AdminRoles);
            Assert.True(obsOk.Success);

            // Observado -> EnRevision -> Aprobado
            Assert.True((await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("EnRevision"), 1, DocenteRoles)).Success);
            var approved = await svc.TransitionStateAsync(inst.Uuid, new TransitionWorkflowRequest("Aprobado", "Conforme"), 2, AdminRoles);
            Assert.True(approved.Success);

            var traz = await svc.GetTrazabilidadAsync(inst.Uuid);
            Assert.Equal(4, traz.Count);
            Assert.Equal("Aprobado", traz[0].EstadoNuevo);
        }

        [Fact]
        public async Task WorkflowService_DeclarativeSignaturePolicyAndObservations_WorkCorrectly()
        {
            await using var ctx = CreateInMemoryContext();
            var sigPolicyJson = """
            {
              "requiredSlots": [
                { "roleCode": "DIRECTOR", "label": "Director de Proyecto", "order": 1, "allowedAppRoles": ["DOCENTE"] },
                { "roleCode": "COORD_INV", "label": "Coordinador de Investigación", "order": 2, "allowedAppRoles": ["COORDINADOR"] }
              ]
            }
            """;

            var tpl = DocumentTemplate.Create(
                code: "FICHA_VINCULACION",
                name: "Ficha de Vinculación",
                htmlContent: "<div>Ficha</div>",
                category: DocumentCategory.Protocolo,
                requiresSignature: true,
                signaturePolicyJson: sigPolicyJson);
            var inst = DocumentInstance.Create("FICHA_VINCULACION", 1, "proj-2", "docente");
            ctx.DocumentTemplates.Add(tpl);
            ctx.DocumentInstances.Add(inst);
            await ctx.SaveChangesAsync();

            var svc = new DocumentWorkflowService(ctx);

            var obs = await svc.AddObservacionAsync(inst.Uuid, new CreateObservacionRequest("Objetivos", "Clarificar alcance"), 5, CoordinadorRoles);
            Assert.NotNull(obs);
            Assert.Equal("Pendiente", obs!.Estado);

            var capsDocente = await svc.GetCapabilitiesAsync(inst.Uuid, 1, DocenteRoles);
            Assert.NotNull(capsDocente);
            Assert.Equal(2, capsDocente!.FirmasRequeridas);
            Assert.Equal("Director de Proyecto", capsDocente.SuggestedSignerRole);
            Assert.Equal(1, capsDocente.PendingObservationsCount);

            var capsCoord = await svc.GetCapabilitiesAsync(inst.Uuid, 5, CoordinadorRoles);
            Assert.Equal("Coordinador de Investigación", capsCoord!.SuggestedSignerRole);

            Assert.True(await svc.SubsanarObservacionAsync(inst.Uuid, obs.Uuid, new SubsanarObservacionRequest("Corregido")));
            Assert.True(await svc.AprobarObservacionAsync(inst.Uuid, obs.Uuid));

            var capsAfter = await svc.GetCapabilitiesAsync(inst.Uuid, 1, DocenteRoles);
            Assert.Equal(0, capsAfter!.PendingObservationsCount);
        }
    }
}
