using System;
using diitra_domain.Common.MultiSystem;

namespace Diitra.Domain.Common.Documents
{
    /// <summary>
    /// Historial inmutable de transiciones de estado para auditoría CACES de cualquier documento.
    /// Mapeado a: doc_documento_trazabilidad.
    /// </summary>
    public class DocDocumentoTrazabilidad : ISystemScopedEntity
    {
        public int IdTrazabilidad { get; private set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;
        public string InstanceUuid { get; private set; } = string.Empty;
        public string? EstadoAnterior { get; private set; }
        public string EstadoNuevo { get; private set; } = string.Empty;
        public string? EtapaWorkflow { get; private set; }
        public string? Motivo { get; private set; }
        public int? IdUsuario { get; private set; }
        public string? RolUsuario { get; private set; }
        public string? HashIntegridadSha256 { get; private set; }
        public DateTime FechaTransicion { get; private set; } = DateTime.UtcNow;

        protected DocDocumentoTrazabilidad() { }

        public static DocDocumentoTrazabilidad Create(
            string instanceUuid,
            string? estadoAnterior,
            string estadoNuevo,
            string? etapaWorkflow = null,
            string? motivo = null,
            int? idUsuario = null,
            string? rolUsuario = null,
            string? hashIntegridadSha256 = null)
        {
            return new DocDocumentoTrazabilidad
            {
                InstanceUuid = instanceUuid,
                EstadoAnterior = estadoAnterior,
                EstadoNuevo = estadoNuevo,
                EtapaWorkflow = etapaWorkflow,
                Motivo = motivo,
                IdUsuario = idUsuario,
                RolUsuario = rolUsuario,
                HashIntegridadSha256 = hashIntegridadSha256,
                FechaTransicion = DateTime.UtcNow
            };
        }
    }
}
