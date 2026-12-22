using Microsoft.EntityFrameworkCore;
using diitra_infrastructure.data.models.Configurations;

namespace diitra_infrastructure.data.models;

public partial class DiitraContext
{
    partial void OnModelCreatingDiitra(ModelBuilder modelBuilder)
    {
        // Catálogos e información maestra
        modelBuilder.ApplyConfiguration(new InvLineaInvestigacionConfiguration());
        modelBuilder.ApplyConfiguration(new InvProgramaConfiguration());
        modelBuilder.ApplyConfiguration(new InvDominioConfiguration());
        modelBuilder.ApplyConfiguration(new InvSublineaConfiguration());
        modelBuilder.ApplyConfiguration(new InvTipoInvestigacionConfiguration());
        modelBuilder.ApplyConfiguration(new InvTipoConvocatoriaConfiguration());
        modelBuilder.ApplyConfiguration(new InvOdsConfiguration());
        modelBuilder.ApplyConfiguration(new InvCatTipoProductoConfiguration());
        modelBuilder.ApplyConfiguration(new InvCatTipoEvidenciaConfiguration());
        modelBuilder.ApplyConfiguration(new InvCatRolConfiguration());
        modelBuilder.ApplyConfiguration(new InvEntidadExternaConfiguration());
        modelBuilder.ApplyConfiguration(new InvPndObjetivoConfiguration());

        // Ciclo de vida de Proyectos
        modelBuilder.ApplyConfiguration(new InvProyectoConfiguration());
        modelBuilder.ApplyConfiguration(new InvTrazabilidadProyectoConfiguration());
        modelBuilder.ApplyConfiguration(new InvProyectoCambioEquipoConfiguration());
        modelBuilder.ApplyConfiguration(new InvProyectoCarreraConfiguration());
        modelBuilder.ApplyConfiguration(new InvProyectoDominioConfiguration());
        modelBuilder.ApplyConfiguration(new InvProyectoParticipanteConfiguration());
        modelBuilder.ApplyConfiguration(new InvObjetivoProyectoConfiguration());
        modelBuilder.ApplyConfiguration(new InvPresupuestoItemConfiguration());
        modelBuilder.ApplyConfiguration(new InvProductoConfiguration());
        modelBuilder.ApplyConfiguration(new InvCronogramaConfiguration());
        modelBuilder.ApplyConfiguration(new InvInformeAvanceConfiguration());
        modelBuilder.ApplyConfiguration(new InvEvidenciaConfiguration());
        modelBuilder.ApplyConfiguration(new InvGastoConfiguration());

        // Convocatorias
        modelBuilder.ApplyConfiguration(new InvConvocatoriaConfiguration());
        modelBuilder.ApplyConfiguration(new InvRubricaConfiguration());

        // Revisiones por Pares
        modelBuilder.ApplyConfiguration(new InvRevisionesParesConfiguration());

        // Motor de Documentos
        modelBuilder.ApplyConfiguration(new DocumentInstanceConfiguration());
        modelBuilder.ApplyConfiguration(new DocumentTemplateConfiguration());
        modelBuilder.ApplyConfiguration(new DocDocumentTemplateVersionConfiguration());
        modelBuilder.ApplyConfiguration(new DocumentAuditEntryConfiguration());
        modelBuilder.ApplyConfiguration(new DocDocumentoObservacionConfiguration());
        modelBuilder.ApplyConfiguration(new DocDocumentoTrazabilidadConfiguration());
        modelBuilder.ApplyConfiguration(new DocDocumentoRelacionConfiguration());
        modelBuilder.ApplyConfiguration(new DocDocumentoColaboradorConfiguration());
        modelBuilder.ApplyConfiguration(new InvDocumentoSeccionMetadataConfiguration());

        // Trabajo Colaborativo (Cowork)
        modelBuilder.ApplyConfiguration(new InvCoworkDocumentoConfiguration());
        modelBuilder.ApplyConfiguration(new InvCoworkUpdateConfiguration());
        modelBuilder.ApplyConfiguration(new InvCoworkSesionConfiguration());
        modelBuilder.ApplyConfiguration(new InvCollaborationCommentConfiguration());

        // Calendario
        modelBuilder.ApplyConfiguration(new InvCalendarioEventoNormativoConfiguration());
        modelBuilder.ApplyConfiguration(new InvCalendarioAlertaEnviadaConfiguration());

        // Grupos de Investigación
        modelBuilder.ApplyConfiguration(new InvGrupoInvestigacionConfiguration());
        modelBuilder.ApplyConfiguration(new InvGrupoMiembroConfiguration());

        // Configuraciones de Workflow e Indicadores
        modelBuilder.ApplyConfiguration(new InvConfigIndicadorConfiguration());
        modelBuilder.ApplyConfiguration(new InvConfigWorkflowConfiguration());

        // Soporte y Feedback
        modelBuilder.ApplyConfiguration(new InvFeedbackReporteConfiguration());
    }
}
