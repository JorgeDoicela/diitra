using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace diitra_infrastructure.data.models.Configurations;

public class InvConvocatoriaConfiguration : IEntityTypeConfiguration<InvConvocatoria>
{
    public void Configure(EntityTypeBuilder<InvConvocatoria> entity)
    {
        entity.HasKey(e => e.IdConvocatoria).HasName("PRIMARY");
        entity.ToTable("inv_convocatorias");
        entity.Property(e => e.IdConvocatoria).HasColumnName("idConvocatoria");
        entity.Property(e => e.Uuid).HasColumnName("uuid").HasMaxLength(36).IsRequired();
        entity.HasIndex(e => e.Uuid).IsUnique();
        entity.Property(e => e.CodigoConvocatoria).HasColumnName("codigoConvocatoria").HasMaxLength(30).IsRequired();
        entity.HasIndex(e => e.CodigoConvocatoria).IsUnique();
        entity.Property(e => e.Titulo).HasColumnName("titulo").HasMaxLength(255).IsRequired();
        entity.Property(e => e.IdPeriodo).HasColumnName("idPeriodo").HasMaxLength(7).IsFixedLength().IsRequired();
        entity.Property(e => e.FechaApertura).HasColumnName("fechaApertura");
        entity.Property(e => e.FechaCierre).HasColumnName("fechaCierre");
        entity.Property(e => e.Anio).HasColumnName("anio").HasMaxLength(50).IsRequired();
        entity.Property(e => e.Descripcion).HasColumnName("descripcion").HasColumnType("text");
        entity.Property(e => e.UrlBases).HasColumnName("urlBases").HasMaxLength(512);
        entity.Property(e => e.RequisitosMinimos).HasColumnName("requisitosMinimos").HasColumnType("text");
        entity.Property(e => e.IdTipoConvocatoria).HasColumnName("idTipoConvocatoria");
        entity.Property(e => e.IdRubrica).HasColumnName("idRubrica");
        entity.Property(e => e.Estado).HasColumnName("estado").HasColumnType("enum('Borrador','Abierta','Cerrada','Anulada')").HasDefaultValueSql("'Borrador'");
        entity.Property(e => e.Eliminado).HasColumnName("eliminado").HasColumnType("tinyint(1)").HasDefaultValueSql("'0'").HasSentinel(false);
        entity.Property(e => e.FechaEliminacion).HasColumnName("fechaEliminacion");
        entity.Property(e => e.EliminadoPorUsuarioId).HasColumnName("eliminadoPorUsuarioId");

        entity.HasOne(d => d.IdPeriodoNavigation).WithMany().HasForeignKey(d => d.IdPeriodo).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_conv_periodo");
        entity.HasOne(d => d.IdRubricaNavigation).WithMany().HasForeignKey(d => d.IdRubrica).OnDelete(DeleteBehavior.SetNull).HasConstraintName("fk_conv_rubrica");

        entity.HasMany(d => d.TiposConvocatoria).WithMany()
            .UsingEntity<System.Collections.Generic.Dictionary<string, object>>(
                "inv_convocatoria_tipos",
                r => r.HasOne<InvTipoConvocatoria>().WithMany().HasForeignKey("idTipoConvocatoria").OnDelete(DeleteBehavior.Restrict),
                l => l.HasOne<InvConvocatoria>().WithMany().HasForeignKey("idConvocatoria").OnDelete(DeleteBehavior.Cascade),
                j =>
                {
                    j.HasKey("idConvocatoria", "idTipoConvocatoria");
                    j.ToTable("inv_convocatoria_tipos");
                });
    }
}

public class InvRubricaConfiguration : IEntityTypeConfiguration<InvRubrica>
{
    public void Configure(EntityTypeBuilder<InvRubrica> entity)
    {
        entity.HasKey(e => e.IdRubrica).HasName("PRIMARY");
        entity.ToTable("inv_rubricas");
        entity.Property(e => e.IdRubrica).HasColumnName("idRubrica");
        entity.Property(e => e.Nombre).HasColumnName("nombre").HasMaxLength(255).IsRequired();
        entity.Property(e => e.Descripcion).HasColumnName("descripcion").HasColumnType("text");
        entity.Property(e => e.Version).HasColumnName("version").HasMaxLength(20).HasDefaultValueSql("'1.0'");
        entity.Property(e => e.Activo).HasColumnName("activo").HasColumnType("tinyint(1)").HasDefaultValueSql("'1'").HasSentinel(true);
        entity.Property(e => e.FechaRegistro).HasColumnName("fechaRegistro").HasDefaultValueSql("CURRENT_TIMESTAMP");
        entity.Property(e => e.CriteriosJson).HasColumnName("criterios_json").HasColumnType("json");
    }
}
