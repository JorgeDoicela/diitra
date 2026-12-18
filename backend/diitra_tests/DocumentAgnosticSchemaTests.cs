using Diitra.Domain.Common.Documents;
using diitra_domain.Common.MultiSystem;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace diitra_tests
{
    public class DocumentAgnosticSchemaTests
    {
        [Fact]
        public void DocumentTemplate_DefaultsAndDeclarativeConfig_WorkCorrectly()
        {
            var template = DocumentTemplate.Create(
                code: "ACTA_PRUEBA",
                name: "Acta de Prueba",
                htmlContent: "<div>Acta</div>",
                category: DocumentCategory.ActaAprobacion);

            Assert.Equal(SistemaIds.Diitra, template.IdSistema);
            Assert.Equal("PROYECTO", template.ScopeType);
            Assert.Equal("SINGLE", template.Cardinality);
            Assert.Null(template.WorkflowConfigJson);

            template.UpdateDeclarativeConfig(
                scopeType: "grupo",
                cardinality: "multiple",
                workflowConfigJson: "{\"stages\":[\"Borrador\",\"Aprobado\"]}",
                signaturePolicyJson: "{\"slots\":[\"DIRECTOR\"]}",
                inheritanceConfigJson: "{\"sourceTemplateCode\":\"PROTOCOLO_INVESTIGACION\"}",
                filenamePattern: "{code}_{periodo}",
                updatedBy: "admin");

            Assert.Equal("GRUPO", template.ScopeType);
            Assert.Equal("MULTIPLE", template.Cardinality);
            Assert.Contains("Borrador", template.WorkflowConfigJson);
            Assert.Contains("DIRECTOR", template.SignaturePolicyJson);
            Assert.Contains("PROTOCOLO_INVESTIGACION", template.InheritanceConfigJson);

            var snapshot = DocDocumentTemplateVersion.FromTemplate(template, "admin");
            Assert.Equal(template.Code, snapshot.TemplateCode);
            Assert.Equal(template.Version, snapshot.Version);
            Assert.Equal(template.WorkflowConfigJson, snapshot.WorkflowConfigJson);
            Assert.Equal(template.SignaturePolicyJson, snapshot.SignaturePolicyJson);
        }

        [Fact]
        public void DocumentInstance_DefaultsAndWorkflowTransitions_WorkCorrectly()
        {
            var instance = DocumentInstance.Create(
                templateCode: "INFORME_AVANCE",
                templateVersion: 20,
                entityUuid: "proj-uuid-1",
                createdBy: "docente",
                sequenceNumber: 2,
                idPeriodo: "ABR2026",
                idCarrera: 5);

            Assert.Equal("PROYECTO", instance.ScopeType);
            Assert.Equal(2, instance.SequenceNumber);
            Assert.Equal("Borrador", instance.WorkflowState);
            Assert.Equal(1, instance.ContentVersion);
            Assert.Null(instance.ApprovedAt);

            instance.UpdateDataSnapshot("{\"resumen\":\"v1\"}");
            Assert.Equal(2, instance.ContentVersion);

            // Sin cambio real no debe incrementar ContentVersion
            instance.UpdateDataSnapshot("{\"resumen\":\"v1\"}");
            Assert.Equal(2, instance.ContentVersion);

            instance.TransitionWorkflowState("Aprobado", DocumentState.Signed, markApproved: true);
            Assert.Equal("Aprobado", instance.WorkflowState);
            Assert.Equal(DocumentState.Signed, instance.State);
            Assert.NotNull(instance.ApprovedAt);
        }

        [Fact]
        public void AgnosticEntities_StateAndSystemScope_AreConsistent()
        {
            var obs = DocDocumentoObservacion.Create("inst-1", "Metodologia", "Ajustar muestra", 10, "REVISOR");
            Assert.Equal("Pendiente", obs.Estado);
            obs.Subsanar("Muestra ajustada");
            Assert.Equal("Subsanada", obs.Estado);
            Assert.NotNull(obs.FechaSubsanacion);
            obs.Aprobar();
            Assert.Equal("Aprobada", obs.Estado);

            var traz = DocDocumentoTrazabilidad.Create("inst-1", "Borrador", "EnRevision", "ENVIO", "Listo", 10, "DIRECTOR");
            Assert.Equal("EnRevision", traz.EstadoNuevo);
            Assert.Equal(SistemaIds.Diitra, traz.IdSistema);

            var rel = DocDocumentoRelacion.Create("parent-1", "child-1", 3);
            Assert.Equal("DERIVED_FROM", rel.RelationType);
            Assert.Equal(3, rel.SourceContentVersion);
            rel.MarkSynced(4);
            Assert.Equal(4, rel.SourceContentVersion);

            var colab = DocDocumentoColaborador.Create("inst-1", "1700000000", "coautor", 10);
            Assert.Equal("COAUTOR", colab.RolColaboracion);
            Assert.Equal("Pendiente", colab.EstadoInvitacion);
            colab.Responder("Aceptado");
            Assert.Equal("Aceptado", colab.EstadoInvitacion);
            Assert.NotNull(colab.FechaRespuesta);
        }

        [Fact]
        public void DiitraContext_MapsAllAgnosticDocumentTablesWithSystemScopeFilter()
        {
            var options = new DbContextOptionsBuilder<DiitraContext>()
                .UseInMemoryDatabase($"diitra_schema_test_{Guid.NewGuid()}")
                .Options;

            using var ctx = new DiitraContext(options);
            var model = ctx.Model;

            var expectedTypes = new[]
            {
                typeof(DocumentTemplate),
                typeof(DocDocumentTemplateVersion),
                typeof(DocumentInstance),
                typeof(DocDocumentoObservacion),
                typeof(DocDocumentoTrazabilidad),
                typeof(DocDocumentoRelacion),
                typeof(DocDocumentoColaborador)
            };

            foreach (var type in expectedTypes)
            {
                var entityType = model.FindEntityType(type);
                Assert.NotNull(entityType);
                Assert.True(typeof(ISystemScopedEntity).IsAssignableFrom(type));
                Assert.NotNull(entityType!.GetQueryFilter());
            }
        }
    }
}
