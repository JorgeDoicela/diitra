using Diitra.Domain.Common.Documents;

namespace Diitra.Infrastructure.Common.Documents.Engine
{
    /// <summary>
    /// Capa de Cumplimiento Legal.
    /// Intercepta la generación de documentos para aplicar obligaciones legales ecuatorianas.
    /// 
    /// Normativa aplicada:
    /// - LOPDP (Ley Orgánica de Protección de Datos Personales, RO 459, 2021)
    /// - Reglamento del CES para IST
    /// - Normas del CACES para evidencias de acreditación
    /// </summary>
    public class LegalComplianceInjector
    {
        // Cláusula LOPDP vigente (Registro Oficial No. 459, 26 de mayo de 2021)
        // Esta debe actualizarse desde la BD; este es el valor por defecto
        private const string DefaultLopdpClause =
            "Los datos personales contenidos en este documento son tratados bajo los principios de " +
            "licitud, lealtad y transparencia, conforme a la Ley Orgánica de Protección de Datos Personales " +
            "(R.O. N.° 459, 26/05/2021) y su reglamento. El responsable del tratamiento es la institución " +
            "emisora. Para ejercer sus derechos ARCO, diríjase al Delegado de Protección de Datos.";

        /// <summary>
        /// Mantiene el HTML limpio sin bloques de texto legal/LOPDP al pie del documento.
        /// La trazabilidad y verificación se conservan mediante el QR nativo y el registro de auditoría en BD.
        /// </summary>
        public string InjectLegalFooter(
            string renderedHtml,
            DocumentTemplate template,
            string traceabilityCode,
            bool isBlindMode,
            string? customLopdpClause = null)
        {
            return renderedHtml;
        }

        /// <summary>
        /// Genera el encabezado institucional DIITRA estandarizado.
        /// </summary>
        public string BuildInstitutionalHeader(string documentTitle, string documentSubtitle = "")
        {
            return $@"
            <div class=""diitra-header"">
                <table class=""header-table"">
                    <tr>
                        <td>
                            <div class=""inst-name"">Instituto Superior Tecnológico</div>
                            <div class=""inst-sub"">Departamento de Investigación e Innovación Traversari</div>
                            <div class=""inst-sub"">Sistema DIITRA · Quito, Ecuador</div>
                        </td>
                        <td style=""width:100px; text-align:right"">
                            <div class=""brand-block"">DIITRA</div>
                        </td>
                    </tr>
                </table>
            </div>
            <div class=""doc-title"">{documentTitle}</div>
            {(string.IsNullOrEmpty(documentSubtitle) ? "" : $@"<div class=""doc-subtitle"">{documentSubtitle}</div>")}";
        }

        private static string GetCategoryLabel(DocumentCategory category) => category switch
        {
            DocumentCategory.Protocolo => "Protocolo de Investigación",
            DocumentCategory.ActaAprobacion => "Acta de Aprobación",
            DocumentCategory.InformeAvance => "Informe de Avance",
            DocumentCategory.InformeFinal => "Informe Final",
            DocumentCategory.ActaLiquidacion => "Acta de Liquidación",
            DocumentCategory.DictamenArbitraje => "Acta de Dictamen de Arbitraje (CACES)",
            DocumentCategory.TerminosDeReferencia => "Términos de Referencia (SERCOP)",
            DocumentCategory.EspecificacionTecnica => "Especificación Técnica (SERCOP)",
            DocumentCategory.CertificacionPresupuestaria => "Certificación Presupuestaria",
            DocumentCategory.ActaRecepcion => "Acta de Recepción a Satisfacción",
            DocumentCategory.ProtocoloBioetico => "Protocolo Bioético (CEISH)",
            DocumentCategory.ConsentimientoInformado => "Consentimiento Informado (LOPDP)",
            DocumentCategory.ActaExencion => "Acta de Exención Ética",
            DocumentCategory.CesionDerechos => "Contrato de Cesión de Derechos (SENADI)",
            DocumentCategory.SolicitudRegistroSoftware => "Solicitud de Registro de Software (SENADI)",
            DocumentCategory.ActaConformacionSemillero => "Acta de Conformación de Semillero",
            DocumentCategory.CertificadoParticipacion => "Certificado de Participación",
            DocumentCategory.ConvenioMarco => "Convenio Marco",
            DocumentCategory.ConvenioEspecifico => "Convenio Específico",
            DocumentCategory.MatrizIndicadoresCaces => "Matriz de Indicadores CACES",
            DocumentCategory.ReporteAnualSenescyt => "Reporte Anual SENESCYT",
            DocumentCategory.ReporteDistributivoCruce => "Reporte Distributivo-Investigación (RRA)",
            DocumentCategory.ResolucionCargaHoraria => "Resolución de Carga Horaria",
            DocumentCategory.CertificadoDocente => "Certificado de Docente-Investigador",
            _ => category.ToString()
        };
    }
}
