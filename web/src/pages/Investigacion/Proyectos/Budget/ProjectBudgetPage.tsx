import React from 'react';
import { ProjectBudgetModule } from '../../../../modules/budget';
import { ProjectToolPageLayout } from '../components/ProjectToolPageLayout';

export const ProjectBudgetPage: React.FC = () => (
    <ProjectToolPageLayout
        toolBreadcrumbLabel="Presupuesto"
        auditBreadcrumbLabel="Presupuesto (Auditoría)"
        auditFallbackTitle="Auditoría de Presupuesto de Proyecto"
    >
        {({
            projectUuid,
            projectTitle,
            modalidad,
            modalidadEquipo,
            grupoInvestigacion,
            directorNombre,
            isRevisionesRoute
        }) => (
            <ProjectBudgetModule
                projectUuid={projectUuid}
                projectTitle={projectTitle}
                modalidad={modalidad}
                modalidadEquipo={modalidadEquipo}
                grupoInvestigacion={grupoInvestigacion}
                directorNombre={directorNombre}
                readOnly={isRevisionesRoute}
            />
        )}
    </ProjectToolPageLayout>
);

export default ProjectBudgetPage;
