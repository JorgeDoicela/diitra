using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using diitra_infrastructure.data.models.Cowork;

namespace diitra_infrastructure.data.models.Configurations;

public class DocumentInstanceConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocumentInstance>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocumentInstance> entity)
    {
        entity.HasKey(e => e.Id);
        entity.ToTable("doc_documentos_instancias");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.Uuid).HasColumnName("uuid").HasMaxLength(36).IsRequired();
        entity.HasIndex(e => e.Uuid).IsUnique();
        entity.Property(e => e.TemplateCode).HasColumnName("template_code").HasMaxLength(100).IsRequired();
        entity.Property(e => e.TemplateVersion).HasColumnName("template_version").IsRequired();
        entity.Property(e => e.RegulatoryCode).HasColumnName("regulatory_code").HasMaxLength(100);
        entity.HasIndex(e => e.RegulatoryCode);
        entity.Property(e => e.EntityUuid).HasColumnName("entity_uuid").HasMaxLength(36).IsRequired();
        entity.Property(e => e.EntityType).HasColumnName("entity_type").HasMaxLength(50).IsRequired().HasDefaultValue("Proyecto");
        entity.Property(e => e.Title).HasColumnName("titulo_instancia").HasMaxLength(255);
        entity.Property(e => e.State).HasColumnName("estado").IsRequired();
        entity.Property(e => e.ScopeType).HasColumnName("scope_type").HasMaxLength(30).IsRequired().HasDefaultValue("PROYECTO");
        entity.Property(e => e.IdPeriodo).HasColumnName("id_periodo").HasMaxLength(20);
        entity.Property(e => e.IdCarrera).HasColumnName("id_carrera");
        entity.Property(e => e.IdDocentePropietario).HasColumnName("id_docente_propietario").HasMaxLength(50);
        entity.Property(e => e.SequenceNumber).HasColumnName("sequence_number").IsRequired().HasDefaultValue(1);
        entity.Property(e => e.WorkflowState).HasColumnName("workflow_state").HasMaxLength(40).IsRequired().HasDefaultValue("Borrador");
        entity.Property(e => e.ContentVersion).HasColumnName("content_version").IsRequired().HasDefaultValue(1);
        entity.Property(e => e.ApprovedAt).HasColumnName("approved_at");
        entity.Property(e => e.MetricsJson).HasColumnName("metrics_json").HasColumnType("longtext");
        entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();
        entity.Property(e => e.UpdatedAt).HasColumnName("updated_at").IsRequired();
        entity.Property(e => e.CreatedBy).HasColumnName("created_by").HasMaxLength(100).IsRequired();
        entity.Property(e => e.FinalPdfPath).HasColumnName("final_pdf_path").HasMaxLength(512);
        entity.Property(e => e.FileHash).HasColumnName("file_hash").HasMaxLength(100);
        entity.Property(e => e.TraceabilityCode).HasColumnName("traceability_code").HasMaxLength(100);
        entity.Property(e => e.DataSnapshotJson).HasColumnName("data_snapshot_json").HasColumnType("longtext");
        entity.Property(e => e.TemplateConfigSnapshotJson).HasColumnName("template_config_snapshot_json").HasColumnType("longtext");
        entity.Property(e => e.IsFilePurged).HasColumnName("is_file_purged").HasDefaultValue(false).IsRequired();
        entity.Property(e => e.PurgedAt).HasColumnName("purged_at");
        entity.Property(e => e.PurgedBy).HasColumnName("purged_by").HasMaxLength(100);
    }
}

public class DocumentTemplateConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocumentTemplate>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocumentTemplate> entity)
    {
        entity.HasKey(e => e.Id);
        entity.ToTable("doc_document_templates");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.Code).HasColumnName("code").HasMaxLength(100).IsRequired();
        entity.HasIndex(e => new { e.IdSistema, e.Code }).IsUnique().HasDatabaseName("uq_doc_tpl_sistema_code");
        entity.Property(e => e.RegulatoryCode).HasColumnName("regulatory_code").HasMaxLength(100);
        entity.HasIndex(e => e.RegulatoryCode);
        entity.Property(e => e.CodePrefix).HasColumnName("code_prefix").HasMaxLength(20);
        entity.Property(e => e.Name).HasColumnName("name").HasMaxLength(255).IsRequired();
        entity.Property(e => e.Description).HasColumnName("description");
        entity.Property(e => e.HtmlContent).HasColumnName("html_content").HasColumnType("longtext").IsRequired();
        entity.Property(e => e.CustomCss).HasColumnName("custom_css").HasColumnType("longtext");
        entity.Property(e => e.Version).HasColumnName("version").IsRequired();
        entity.Property(e => e.Category).HasColumnName("category").IsRequired();
        entity.Property(e => e.RequiresLopdpClause).HasColumnName("requires_lopdp").IsRequired();
        entity.Property(e => e.SupportsBlindMode).HasColumnName("supports_blind_mode").IsRequired();
        entity.Property(e => e.RequiresTraceabilityCode).HasColumnName("requires_traceability").IsRequired();
        entity.Property(e => e.RequiresElectronicSignature).HasColumnName("requires_signature").IsRequired();
        entity.Property(e => e.SignatureType).HasColumnName("signature_type").HasMaxLength(50).HasDefaultValue("DIITRA").IsRequired();
        entity.Property(e => e.CollaborativeFieldsJson).HasColumnName("collaborative_fields_json");
        entity.Property(e => e.ThemeConfigJson).HasColumnName("theme_config_json").HasColumnType("longtext");
        entity.Property(e => e.ScopeType).HasColumnName("scope_type").HasMaxLength(30).IsRequired().HasDefaultValue("PROYECTO");
        entity.Property(e => e.Cardinality).HasColumnName("cardinality").HasMaxLength(20).IsRequired().HasDefaultValue("SINGLE");
        entity.Property(e => e.WorkflowConfigJson).HasColumnName("workflow_config_json").HasColumnType("longtext");
        entity.Property(e => e.SignaturePolicyJson).HasColumnName("signature_policy_json").HasColumnType("longtext");
        entity.Property(e => e.InheritanceConfigJson).HasColumnName("inheritance_config_json").HasColumnType("longtext");
        entity.Property(e => e.FilenamePattern).HasColumnName("filename_pattern").HasMaxLength(255);
        entity.Property(e => e.IsActive).HasColumnName("is_active").IsRequired();
        entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();
        entity.Property(e => e.UpdatedAt).HasColumnName("updated_at").IsRequired();
        entity.Property(e => e.UpdatedBy).HasColumnName("updated_by").HasMaxLength(100);
    }
}

public class DocumentAuditEntryConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocumentAuditEntry>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocumentAuditEntry> entity)
    {
        entity.HasKey(e => e.Id);
        entity.ToTable("doc_document_audit");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.TraceabilityCode).HasColumnName("traceability_code").HasMaxLength(100).IsRequired();
        entity.HasIndex(e => e.TraceabilityCode).IsUnique();
        entity.Property(e => e.TemplateCode).HasColumnName("template_code").HasMaxLength(100).IsRequired();
        entity.Property(e => e.TemplateVersion).HasColumnName("template_version").IsRequired();
        entity.Ignore(e => e.Category); 
        entity.Property(e => e.ProjectUuid).HasColumnName("project_uuid").HasMaxLength(36);
        entity.Property(e => e.EntityUuid).HasColumnName("entity_uuid").HasMaxLength(36);
        entity.Property(e => e.GeneratedBy).HasColumnName("generated_by").HasMaxLength(255).IsRequired();
        entity.Property(e => e.GeneratedAt).HasColumnName("generated_at").IsRequired();
        entity.Property(e => e.WasBlindMode).HasColumnName("was_blind_mode").IsRequired();
        entity.Property(e => e.FileName).HasColumnName("file_name").HasMaxLength(255).IsRequired();
        entity.Property(e => e.FileHash).HasColumnName("file_hash").HasMaxLength(100);
        entity.Property(e => e.DataSnapshotJson).HasColumnName("data_snapshot_json").HasColumnType("longtext");
    }
}

public class InvDocumentoSeccionMetadataConfiguration : IEntityTypeConfiguration<InvDocumentoSeccionMetadata>
{
    public void Configure(EntityTypeBuilder<InvDocumentoSeccionMetadata> entity)
    {
        entity.HasKey(e => e.IdMetadata).HasName("PRIMARY");
        entity.ToTable("doc_documentos_secciones_metadata");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.HasIndex(e => new { e.DocumentoUuid, e.SeccionNombre }).IsUnique();
    }
}

public class DocDocumentTemplateVersionConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocDocumentTemplateVersion>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocDocumentTemplateVersion> entity)
    {
        entity.HasKey(e => e.Id);
        entity.ToTable("doc_document_template_versions");
        entity.Property(e => e.Id).HasColumnName("id");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.TemplateId).HasColumnName("template_id").IsRequired();
        entity.Property(e => e.TemplateCode).HasColumnName("template_code").HasMaxLength(100).IsRequired();
        entity.Property(e => e.Version).HasColumnName("version").IsRequired();
        entity.Property(e => e.HtmlContent).HasColumnName("html_content").HasColumnType("longtext").IsRequired();
        entity.Property(e => e.CustomCss).HasColumnName("custom_css").HasColumnType("longtext");
        entity.Property(e => e.CollaborativeFieldsJson).HasColumnName("collaborative_fields_json");
        entity.Property(e => e.ThemeConfigJson).HasColumnName("theme_config_json").HasColumnType("longtext");
        entity.Property(e => e.WorkflowConfigJson).HasColumnName("workflow_config_json").HasColumnType("longtext");
        entity.Property(e => e.SignaturePolicyJson).HasColumnName("signature_policy_json").HasColumnType("longtext");
        entity.Property(e => e.CreatedBy).HasColumnName("created_by").HasMaxLength(100);
        entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();
        entity.HasIndex(e => new { e.IdSistema, e.TemplateCode, e.Version }).IsUnique().HasDatabaseName("uq_doc_tpl_ver_code");
    }
}

public class DocDocumentoObservacionConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocDocumentoObservacion>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocDocumentoObservacion> entity)
    {
        entity.HasKey(e => e.IdObservacion);
        entity.ToTable("doc_documento_observaciones");
        entity.Property(e => e.IdObservacion).HasColumnName("idObservacion");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.Uuid).HasColumnName("uuid").HasMaxLength(36).IsRequired();
        entity.HasIndex(e => e.Uuid).IsUnique();
        entity.Property(e => e.InstanceUuid).HasColumnName("instance_uuid").HasMaxLength(36).IsRequired();
        entity.Property(e => e.Seccion).HasColumnName("seccion").HasMaxLength(120).IsRequired();
        entity.Property(e => e.Descripcion).HasColumnName("descripcion").IsRequired();
        entity.Property(e => e.Estado).HasColumnName("estado").HasMaxLength(20).IsRequired().HasDefaultValue("Pendiente");
        entity.Property(e => e.IdUsuarioAutor).HasColumnName("id_usuario_autor");
        entity.Property(e => e.RolAutor).HasColumnName("rol_autor").HasMaxLength(50);
        entity.Property(e => e.RespuestaDocente).HasColumnName("respuesta_docente");
        entity.Property(e => e.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        entity.Property(e => e.FechaSubsanacion).HasColumnName("fecha_subsanacion");
    }
}

public class DocDocumentoTrazabilidadConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocDocumentoTrazabilidad>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocDocumentoTrazabilidad> entity)
    {
        entity.HasKey(e => e.IdTrazabilidad);
        entity.ToTable("doc_documento_trazabilidad");
        entity.Property(e => e.IdTrazabilidad).HasColumnName("idTrazabilidad");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.InstanceUuid).HasColumnName("instance_uuid").HasMaxLength(36).IsRequired();
        entity.Property(e => e.EstadoAnterior).HasColumnName("estado_anterior").HasMaxLength(40);
        entity.Property(e => e.EstadoNuevo).HasColumnName("estado_nuevo").HasMaxLength(40).IsRequired();
        entity.Property(e => e.EtapaWorkflow).HasColumnName("etapa_workflow").HasMaxLength(60);
        entity.Property(e => e.Motivo).HasColumnName("motivo");
        entity.Property(e => e.IdUsuario).HasColumnName("id_usuario");
        entity.Property(e => e.RolUsuario).HasColumnName("rol_usuario").HasMaxLength(50);
        entity.Property(e => e.HashIntegridadSha256).HasColumnName("hash_integridad_sha256").HasMaxLength(64);
        entity.Property(e => e.FechaTransicion).HasColumnName("fecha_transicion").IsRequired();
    }
}

public class DocDocumentoRelacionConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocDocumentoRelacion>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocDocumentoRelacion> entity)
    {
        entity.HasKey(e => e.IdRelacion);
        entity.ToTable("doc_documento_relaciones");
        entity.Property(e => e.IdRelacion).HasColumnName("idRelacion");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.SourceInstanceUuid).HasColumnName("source_instance_uuid").HasMaxLength(36).IsRequired();
        entity.Property(e => e.TargetInstanceUuid).HasColumnName("target_instance_uuid").HasMaxLength(36).IsRequired();
        entity.Property(e => e.RelationType).HasColumnName("relation_type").HasMaxLength(30).IsRequired().HasDefaultValue("DERIVED_FROM");
        entity.Property(e => e.SourceContentVersion).HasColumnName("source_content_version").IsRequired().HasDefaultValue(1);
        entity.Property(e => e.SyncedAt).HasColumnName("synced_at").IsRequired();
        entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();
        entity.HasIndex(e => new { e.IdSistema, e.SourceInstanceUuid, e.TargetInstanceUuid, e.RelationType }).IsUnique().HasDatabaseName("uq_doc_rel_pair");
    }
}

public class DocDocumentoColaboradorConfiguration : IEntityTypeConfiguration<Diitra.Domain.Common.Documents.DocDocumentoColaborador>
{
    public void Configure(EntityTypeBuilder<Diitra.Domain.Common.Documents.DocDocumentoColaborador> entity)
    {
        entity.HasKey(e => e.IdColaborador);
        entity.ToTable("doc_documento_colaboradores");
        entity.Property(e => e.IdColaborador).HasColumnName("idColaborador");
        entity.Property(e => e.IdSistema).HasColumnName("id_sistema").IsRequired();
        entity.Property(e => e.InstanceUuid).HasColumnName("instance_uuid").HasMaxLength(36).IsRequired();
        entity.Property(e => e.IdSigafiDocente).HasColumnName("id_sigafi_docente").HasMaxLength(50).IsRequired();
        entity.Property(e => e.RolColaboracion).HasColumnName("rol_colaboracion").HasMaxLength(30).IsRequired().HasDefaultValue("COAUTOR");
        entity.Property(e => e.EstadoInvitacion).HasColumnName("estado_invitacion").HasMaxLength(20).IsRequired().HasDefaultValue("Pendiente");
        entity.Property(e => e.InvitadoPor).HasColumnName("invitado_por");
        entity.Property(e => e.FechaInvitacion).HasColumnName("fecha_invitacion").IsRequired();
        entity.Property(e => e.FechaRespuesta).HasColumnName("fecha_respuesta");
        entity.HasIndex(e => new { e.IdSistema, e.InstanceUuid, e.IdSigafiDocente }).IsUnique().HasDatabaseName("uq_doc_colab_inst_doc");
    }
}
