using System;
using diitra_domain.Common.MultiSystem;

namespace Diitra.Domain.Common.Documents
{
    /// <summary>
    /// Relación de herencia y trazabilidad entre instancias documentales (documento padre -> documento derivado).
    /// Mapeado a: doc_documento_relaciones.
    /// </summary>
    public class DocDocumentoRelacion : ISystemScopedEntity
    {
        public int IdRelacion { get; private set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;
        public string SourceInstanceUuid { get; private set; } = string.Empty;
        public string TargetInstanceUuid { get; private set; } = string.Empty;
        public string RelationType { get; private set; } = "DERIVED_FROM";
        public int SourceContentVersion { get; private set; } = 1;
        public DateTime SyncedAt { get; private set; } = DateTime.UtcNow;
        public DateTime CreatedAt { get; private set; } = DateTime.UtcNow;

        protected DocDocumentoRelacion() { }

        public static DocDocumentoRelacion Create(
            string sourceInstanceUuid,
            string targetInstanceUuid,
            int sourceContentVersion = 1,
            string relationType = "DERIVED_FROM")
        {
            return new DocDocumentoRelacion
            {
                SourceInstanceUuid = sourceInstanceUuid,
                TargetInstanceUuid = targetInstanceUuid,
                RelationType = string.IsNullOrWhiteSpace(relationType) ? "DERIVED_FROM" : relationType.Trim().ToUpperInvariant(),
                SourceContentVersion = sourceContentVersion < 1 ? 1 : sourceContentVersion,
                SyncedAt = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow
            };
        }

        public void MarkSynced(int newSourceContentVersion)
        {
            SourceContentVersion = newSourceContentVersion < 1 ? 1 : newSourceContentVersion;
            SyncedAt = DateTime.UtcNow;
        }
    }
}
