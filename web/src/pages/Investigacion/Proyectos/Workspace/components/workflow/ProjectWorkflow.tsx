import React, { useMemo } from 'react';
import { WorkflowStepCard } from './components/WorkflowStepCard';
import { INNOVATION_WORKFLOW_PHASES } from './configs/innovationWorkflowConfig';
import { RESEARCH_WORKFLOW_PHASES } from './configs/researchWorkflowConfig';
import { useProjectDocumentSignatures } from './hooks/useProjectDocumentSignatures';
import type {
    ProjectDocumentRecord,
    WorkflowContext,
    WorkflowProject
} from './types';

export interface ProjectWorkflowProps {
    currentProject: WorkflowProject;
    projectDocuments?: ProjectDocumentRecord[];
    templateCode: string;
    assignedRevisionUuid: string | null;
    assignedRevisionStatus: string | null;
    isAdmin: boolean;
    iniciandoEjecucion: boolean;
    resolvingDocument: string | null;
    urlPrefix: string;
    resolvedProjectUuid: string;
    handleIniciarEjecucion: () => void;
}

export const ProjectWorkflow: React.FC<ProjectWorkflowProps> = ({
    currentProject,
    projectDocuments,
    templateCode,
    assignedRevisionUuid,
    assignedRevisionStatus,
    isAdmin,
    iniciandoEjecucion,
    resolvingDocument,
    urlPrefix,
    resolvedProjectUuid,
    handleIniciarEjecucion
}) => {
    const isInnovacion =
        currentProject.modalidad === 'INNOVACION' ||
        (currentProject.linea || '').toLowerCase().includes('innov') ||
        templateCode.includes('INNOVACION');

    const finalReportTemplateCode = isInnovacion
        ? 'INFORME_FINAL_INNOVACION'
        : 'INFORME_FINAL_INVESTIGACION';

    const effectiveProjectUuid = resolvedProjectUuid || currentProject.uuid || '';

    const signatures = useProjectDocumentSignatures({
        projectStatus: currentProject.status,
        projectDocuments,
        resolvedProjectUuid: effectiveProjectUuid,
        finalReportTemplateCode,
        treatLegacyProjectAsSigned: true
    });

    const phases = isInnovacion ? INNOVATION_WORKFLOW_PHASES : RESEARCH_WORKFLOW_PHASES;

    const context: WorkflowContext = useMemo(
        () => ({
            currentProject,
            templateCode,
            effectiveProjectUuid,
            urlPrefix,
            isAdmin,
            isInnovacion,
            finalReportTemplateCode,
            assignedRevisionUuid,
            assignedRevisionStatus,
            iniciandoEjecucion,
            resolvingDocument,
            signatures,
            handleIniciarEjecucion
        }),
        [
            currentProject,
            templateCode,
            effectiveProjectUuid,
            urlPrefix,
            isAdmin,
            isInnovacion,
            finalReportTemplateCode,
            assignedRevisionUuid,
            assignedRevisionStatus,
            iniciandoEjecucion,
            resolvingDocument,
            signatures,
            handleIniciarEjecucion
        ]
    );

    return (
        <div className="bento-card static p-6 flex flex-col justify-between group">
            <div className="flex items-center gap-2.5 mb-2">
                <h3 className="text-xs font-semibold tracking-widest text-text-main uppercase opacity-90">
                    {isInnovacion ? 'Flujo Institucional de Innovación' : 'Flujo Institucional'}
                </h3>
            </div>

            <div className="relative pl-8 space-y-4 mt-6">
                <div className="absolute left-3 top-2.5 bottom-2.5 w-0.5 bg-border-thin" />

                {phases.map((phase, idx) => (
                    <WorkflowStepCard
                        key={phase.id}
                        phase={phase}
                        index={idx}
                        isLast={idx === phases.length - 1}
                        ctx={context}
                    />
                ))}
            </div>
        </div>
    );
};

export default ProjectWorkflow;
