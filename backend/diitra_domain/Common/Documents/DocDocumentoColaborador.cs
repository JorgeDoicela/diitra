using System;
using diitra_domain.Common.MultiSystem;

namespace Diitra.Domain.Common.Documents
{
    /// <summary>
    /// Control de coautoría y acceso CoWork agnóstico por instancia documental.
    /// Mapeado a: doc_documento_colaboradores.
    /// </summary>
    public class DocDocumentoColaborador : ISystemScopedEntity
    {
        public int IdColaborador { get; private set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;
        public string InstanceUuid { get; private set; } = string.Empty;
        public string IdSigafiDocente { get; private set; } = string.Empty;
        public string RolColaboracion { get; private set; } = "COAUTOR";
        public string EstadoInvitacion { get; private set; } = "Pendiente";
        public int? InvitadoPor { get; private set; }
        public DateTime FechaInvitacion { get; private set; } = DateTime.UtcNow;
        public DateTime? FechaRespuesta { get; private set; }

        protected DocDocumentoColaborador() { }

        public static DocDocumentoColaborador Create(
            string instanceUuid,
            string idSigafiDocente,
            string rolColaboracion = "COAUTOR",
            int? invitadoPor = null)
        {
            return new DocDocumentoColaborador
            {
                InstanceUuid = instanceUuid,
                IdSigafiDocente = idSigafiDocente.Trim(),
                RolColaboracion = string.IsNullOrWhiteSpace(rolColaboracion) ? "COAUTOR" : rolColaboracion.Trim().ToUpperInvariant(),
                EstadoInvitacion = "Pendiente",
                InvitadoPor = invitadoPor,
                FechaInvitacion = DateTime.UtcNow
            };
        }

        public void Responder(string nuevoEstado)
        {
            EstadoInvitacion = nuevoEstado;
            FechaRespuesta = DateTime.UtcNow;
        }
    }
}
