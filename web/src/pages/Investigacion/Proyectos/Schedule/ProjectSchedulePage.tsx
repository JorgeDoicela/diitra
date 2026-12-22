import React from 'react';
import { ProjectScheduleModule } from '../../../../modules/schedule';
import { ProjectToolPageLayout } from '../components/ProjectToolPageLayout';

export const ProjectSchedulePage: React.FC = () => (
    <ProjectToolPageLayout
        toolBreadcrumbLabel="Cronograma de Actividades"
        auditBreadcrumbLabel="Cronograma (Auditoría)"
        auditFallbackTitle="Auditoría de Cronograma de Proyecto"
    >
        {({
            projectUuid,
            projectTitle,
            modalidad,
            modalidadEquipo,
            grupoInvestigacion,
            isRevisionesRoute
        }) => (
            <ProjectScheduleModule
                projectUuid={projectUuid}
                projectTitle={projectTitle}
                modalidad={modalidad}
                modalidadEquipo={modalidadEquipo}
                grupoInvestigacion={grupoInvestigacion}
                readOnly={isRevisionesRoute}
            />
        )}
    </ProjectToolPageLayout>
);

export default ProjectSchedulePage;
