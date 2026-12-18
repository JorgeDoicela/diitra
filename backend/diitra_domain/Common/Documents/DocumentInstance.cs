using System;
using diitra_domain.Common.MultiSystem;

namespace Diitra.Domain.Common.Documents
{
    /// <summary>
    /// Representa una instancia específica de un documento (ej: el Informe de Mayo del Proyecto X).
    /// Maneja el ciclo de vida desde borrador hasta documento firmado e inmutable.
    /// </summary>
    public class DocumentInstance : ISystemScopedEntity
    {
        public int Id { get; private set; }
        public int IdSistema { get; set; } = SistemaIds.Diitra;
        public string Uuid { get; private set; } = Guid.NewGuid().ToString();
        
        public string TemplateCode { get; private set; } = string.Empty;
        public int TemplateVersion { get; private set; }
        
        /// <summary>
        /// Snapshot inmutable del código normativo oficial (ej: F – ISTPET – 001 – INDIV – ABR 2026) al momento de emitir la instancia.
        /// Indexado para auditorías y filtros de acreditación CACES.
        /// </summary>
        public string? RegulatoryCode { get; private set; }

        /// <summary>
        /// UUID de la entidad que "es dueña" del documento (Proyecto, Convocatoria, etc).
        /// </summary>
        public string EntityUuid { get; private set; } = string.Empty;

        /// <summary>
        /// Tipo de entidad (Proyecto, Informe, Acta, etc.) para que el orquestador sepa qué proveedor usar.
        /// </summary>
        public string EntityType { get; private set; } = "Proyecto";
        
        public string? Title { get; private set; }
        public DocumentState State { get; private set; } = DocumentState.Draft;

        /// <summary>Ámbito documental de la instancia (PROYECTO, GRUPO, CONVOCATORIA, INSTITUCIONAL).</summary>
        public string ScopeType { get; private set; } = "PROYECTO";

        /// <summary>Período académico SIGAFI indexado para consultas y reportes CACES.</summary>
        public string? IdPeriodo { get; private set; }

        /// <summary>Carrera SIGAFI indexada para filtros y cumplimiento CACES.</summary>
        public int? IdCarrera { get; private set; }

        /// <summary>IdSigafi del docente/investigador propietario de la instancia.</summary>
        public string? IdDocentePropietario { get; private set; }

        /// <summary>Número secuencial en plantillas con cardinalidad MULTIPLE (ej. Informe #1, #2...).</summary>
        public int SequenceNumber { get; private set; } = 1;

        /// <summary>Estado granular del flujo declarativo (Borrador, EnRevision, Observado, Aprobado, etc.).</summary>
        public string WorkflowState { get; private set; } = "Borrador";

        /// <summary>Versión de contenido para trazabilidad de herencia padre -> hijo.</summary>
        public int ContentVersion { get; private set; } = 1;

        /// <summary>Fecha de aprobación/legalización definitiva.</summary>
        public DateTime? ApprovedAt { get; private set; }

        /// <summary>Resumen estandarizado de métricas numéricas para analíticas sin parsear todo el snapshot.</summary>
        public string? MetricsJson { get; private set; }
        
        public DateTime CreatedAt { get; private set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; private set; } = DateTime.UtcNow;
        public string CreatedBy { get; private set; } = string.Empty;

        // Propiedades de Inmutabilidad (se llenan al finalizar)
        public string? FinalPdfPath { get; private set; }
        public string? FileHash { get; private set; }
        public string? TraceabilityCode { get; private set; }
        public string? DataSnapshotJson { get; private set; }

        public string? TemplateConfigSnapshotJson { get; private set; }

        public bool IsFilePurged { get; private set; } = false;
        public DateTime? PurgedAt { get; private set; }
        public string? PurgedBy { get; private set; }

        protected DocumentInstance() { }

        public static DocumentInstance Create(
            string templateCode, 
            int templateVersion, 
            string entityUuid, 
            string createdBy, 
            string? title = null,
            string entityType = "Proyecto",
            string? dataSnapshotJson = null,
            string? templateConfigSnapshotJson = null,
            string? regulatoryCode = null,
            string scopeType = "PROYECTO",
            int sequenceNumber = 1,
            string workflowState = "Borrador",
            string? idPeriodo = null,
            int? idCarrera = null,
            string? idDocentePropietario = null)
        {
            return new DocumentInstance
            {
                TemplateCode = templateCode,
                TemplateVersion = templateVersion,
                EntityUuid = entityUuid,
                EntityType = entityType,
                CreatedBy = createdBy,
                Title = title,
                State = DocumentState.Draft,
                DataSnapshotJson = dataSnapshotJson,
                TemplateConfigSnapshotJson = templateConfigSnapshotJson,
                RegulatoryCode = regulatoryCode,
                ScopeType = string.IsNullOrWhiteSpace(scopeType) ? "PROYECTO" : scopeType.Trim().ToUpperInvariant(),
                SequenceNumber = sequenceNumber < 1 ? 1 : sequenceNumber,
                WorkflowState = string.IsNullOrWhiteSpace(workflowState) ? "Borrador" : workflowState.Trim(),
                ContentVersion = 1,
                IdPeriodo = idPeriodo,
                IdCarrera = idCarrera,
                IdDocentePropietario = idDocentePropietario
            };
        }

        public void TransitionTo(DocumentState newState)
        {
            State = newState;
            UpdatedAt = DateTime.UtcNow;
        }

        public void ReopenForRevision()
        {
            State = DocumentState.Draft;
            FinalPdfPath = null;
            UpdatedAt = DateTime.UtcNow;
        }

        public void Finalize(string pdfPath, string hash, string traceabilityCode)
        {
            FinalPdfPath = pdfPath;
            FileHash = hash;
            TraceabilityCode = traceabilityCode;
            State = DocumentState.Signed;
            UpdatedAt = DateTime.UtcNow;
        }

        public void SetFinalPdfPath(string? pdfPath)
        {
            FinalPdfPath = pdfPath;
            UpdatedAt = DateTime.UtcNow;
        }

        public void PurgeFile(string purgedBy)
        {
            IsFilePurged = true;
            PurgedAt = DateTime.UtcNow;
            PurgedBy = purgedBy;
            State = DocumentState.Archived;
            UpdatedAt = DateTime.UtcNow;
        }

        public void UpdateDataSnapshot(string? json)
        {
            if (State == DocumentState.Archived)
                throw new InvalidOperationException("No se puede modificar la data de un documento archivado.");

            if (!string.Equals(DataSnapshotJson, json, StringComparison.Ordinal))
            {
                ContentVersion++;
            }

            DataSnapshotJson = json;
            UpdatedAt = DateTime.UtcNow;
        }

        public void TransitionWorkflowState(string newWorkflowState, DocumentState? mappedState = null, bool markApproved = false)
        {
            if (string.IsNullOrWhiteSpace(newWorkflowState))
                throw new ArgumentException("El estado de workflow no puede estar vacío.", nameof(newWorkflowState));

            WorkflowState = newWorkflowState.Trim();
            if (mappedState.HasValue)
            {
                State = mappedState.Value;
            }
            if (markApproved)
            {
                ApprovedAt = DateTime.UtcNow;
            }
            UpdatedAt = DateTime.UtcNow;
        }

        public void UpdateMetrics(string? metricsJson)
        {
            MetricsJson = metricsJson;
            UpdatedAt = DateTime.UtcNow;
        }


        public void SetEntityUuid(string entityUuid)
        {
            if (State == DocumentState.Signed || State == DocumentState.Archived)
                throw new InvalidOperationException("No se puede modificar la entidad vinculada de un documento inmutable.");
            
            EntityUuid = entityUuid;
            UpdatedAt = DateTime.UtcNow;
        }

        public void UpdateTemplateConfigSnapshot(string? json)
        {
            if (State == DocumentState.Signed || State == DocumentState.Archived)
                throw new InvalidOperationException("No se puede modificar la configuración de plantilla de un documento inmutable.");

            TemplateConfigSnapshotJson = json;
            UpdatedAt = DateTime.UtcNow;
        }

        public void UpgradeTemplate(string? templateConfigSnapshotJson, int newVersion)
        {
            if (State == DocumentState.Signed || State == DocumentState.Archived)
                throw new InvalidOperationException("No se puede actualizar la versión de plantilla de un documento inmutable.");

            TemplateConfigSnapshotJson = templateConfigSnapshotJson;
            TemplateVersion = newVersion;
            UpdatedAt = DateTime.UtcNow;
        }
    }

    public enum DocumentState
    {
        Draft = 1,
        Review = 2,
        Signed = 3,
        Archived = 4,
        Annulled = 5
    }
}
