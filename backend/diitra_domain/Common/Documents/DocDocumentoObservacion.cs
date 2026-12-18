using System;
using diitra_domain.Common.MultiSystem;

namespace Diitra.Domain.Common.Documents
{
    /// <summary>
    /// Observación disciplinar o normativa emitida sobre una instancia documental agnóstica.
    /// Mapeado a: doc_documento_observaciones.
    /// </summary>
    public class DocDocumentoObservacion : ISystemScopedEntity
    {
        public int IdObservacion { get; private set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;
        public string Uuid { get; private set; } = Guid.NewGuid().ToString();
        public string InstanceUuid { get; private set; } = string.Empty;
        public string Seccion { get; private set; } = string.Empty;
        public string Descripcion { get; private set; } = string.Empty;
        public string Estado { get; private set; } = "Pendiente";
        public int? IdUsuarioAutor { get; private set; }
        public string? RolAutor { get; private set; }
        public string? RespuestaDocente { get; private set; }
        public DateTime FechaCreacion { get; private set; } = DateTime.UtcNow;
        public DateTime? FechaSubsanacion { get; private set; }

        protected DocDocumentoObservacion() { }

        public static DocDocumentoObservacion Create(
            string instanceUuid,
            string seccion,
            string descripcion,
            int? idUsuarioAutor = null,
            string? rolAutor = null)
        {
            return new DocDocumentoObservacion
            {
                InstanceUuid = instanceUuid,
                Seccion = string.IsNullOrWhiteSpace(seccion) ? "General" : seccion.Trim(),
                Descripcion = descripcion.Trim(),
                Estado = "Pendiente",
                IdUsuarioAutor = idUsuarioAutor,
                RolAutor = rolAutor,
                FechaCreacion = DateTime.UtcNow
            };
        }

        public void Subsanar(string? respuestaDocente)
        {
            Estado = "Subsanada";
            RespuestaDocente = respuestaDocente?.Trim();
            FechaSubsanacion = DateTime.UtcNow;
        }

        public void Aprobar()
        {
            Estado = "Aprobada";
            FechaSubsanacion ??= DateTime.UtcNow;
        }
    }
}
