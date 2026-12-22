import { useEffect, useMemo, useState } from 'react';
import api from '../../../../../../../api/axios_config';
import type {
    ProjectDocumentRecord,
    ProjectDocumentSignatures
} from '../types';

interface UseProjectDocumentSignaturesParams {
    projectStatus: string;
    projectDocuments?: ProjectDocumentRecord[];
    resolvedProjectUuid?: string | null;
    finalReportTemplateCode: string;
    treatLegacyProjectAsSigned?: boolean;
}

const isRawDocSigned = (doc?: ProjectDocumentRecord | null): boolean => {
    if (!doc) return false;
    const hasSignedState =
        doc.state === 3 ||
        doc.state === '3' ||
        doc.state === 'Signed' ||
        doc.estado === 3 ||
        doc.estado === '3' ||
        doc.estado === 'Firmado' ||
        doc.is_signed === true ||
        doc.isSigned === true;
    const hasSignedFile = Boolean(doc.final_pdf_path || doc.finalPdfPath);
    return Boolean(hasSignedState || hasSignedFile);
};

const computeSignatures = (
    docs: ProjectDocumentRecord[],
    projectStatus: string,
    finalReportTemplateCode: string,
    treatLegacyProjectAsSigned: boolean
): ProjectDocumentSignatures => {
    const isLegacyApproved = ['Aprobado', 'En Ejecución', 'Finalizado'].includes(projectStatus);
    const isPastFormulation = ['En Revisión', 'Aprobado', 'En Ejecución', 'Finalizado'].includes(projectStatus);

    const protoDoc = docs.find(
        (d) =>
            d.template_code === 'PROTOCOLO_INVESTIGACION' ||
            d.templateCode === 'PROTOCOLO_INVESTIGACION' ||
            d.template_code === 'PROTOCOLO_INNOVACION' ||
            d.templateCode === 'PROTOCOLO_INNOVACION'
    );

    const planDoc = docs.find(
        (d) =>
            d.template_code === 'PLAN_APRENDIZAJE' ||
            d.templateCode === 'PLAN_APRENDIZAJE'
    );

    const evalDoc = docs.find(
        (d) =>
            d.template_code === 'EVALUACION_PLAN_APRENDIZAJE' ||
            d.templateCode === 'EVALUACION_PLAN_APRENDIZAJE'
    );

    const oficioDoc = docs.find(
        (d) =>
            d.template_code === 'OFICIO_APROBACION' ||
            d.templateCode === 'OFICIO_APROBACION'
    );

    const isFinalReportSigned = docs.some((doc) => {
        const code = doc.template_code || doc.templateCode;
        const isMatch =
            code === finalReportTemplateCode ||
            code === 'INFORME_FINAL_INVESTIGACION' ||
            code === 'INFORME_FINAL_INNOVACION' ||
            code === 'INFORME_FINAL';
        return isMatch && isRawDocSigned(doc);
    });

    const isProtocoloSigned =
        isRawDocSigned(protoDoc) ||
        (treatLegacyProjectAsSigned ? isPastFormulation : isLegacyApproved);

    const isPlanAprendizajeSigned =
        isRawDocSigned(planDoc) || isLegacyApproved;

    const isPlanAprendizajeApproved =
        isRawDocSigned(evalDoc) || isLegacyApproved;

    const isOficioSigned = isRawDocSigned(oficioDoc);

    return {
        isProtocoloSigned,
        isPlanAprendizajeSigned,
        isPlanAprendizajeApproved,
        isOficioSigned,
        isFinalReportSigned
    };
};

const EMPTY_SIGNATURES: ProjectDocumentSignatures = {
    isProtocoloSigned: false,
    isPlanAprendizajeSigned: false,
    isPlanAprendizajeApproved: false,
    isOficioSigned: false,
    isFinalReportSigned: false
};

export const useProjectDocumentSignatures = ({
    projectStatus,
    projectDocuments,
    resolvedProjectUuid,
    finalReportTemplateCode,
    treatLegacyProjectAsSigned = true
}: UseProjectDocumentSignaturesParams): ProjectDocumentSignatures => {
    const [asyncSignatures, setAsyncSignatures] = useState<ProjectDocumentSignatures>(EMPTY_SIGNATURES);

    const hasInlineDocs = Boolean(projectDocuments && projectDocuments.length > 0);

    const derivedSignatures = useMemo(() => {
        if (!hasInlineDocs || !projectDocuments) return null;
        return computeSignatures(
            projectDocuments,
            projectStatus,
            finalReportTemplateCode,
            treatLegacyProjectAsSigned
        );
    }, [hasInlineDocs, projectDocuments, projectStatus, finalReportTemplateCode, treatLegacyProjectAsSigned]);

    useEffect(() => {
        if (hasInlineDocs || !resolvedProjectUuid) return;

        let isMounted = true;
        const fetchSignatures = async () => {
            try {
                const res = await api.get(`/documents/instances/entity/${resolvedProjectUuid}`);
                if (isMounted && Array.isArray(res.data)) {
                    setAsyncSignatures(
                        computeSignatures(
                            res.data as ProjectDocumentRecord[],
                            projectStatus,
                            finalReportTemplateCode,
                            treatLegacyProjectAsSigned
                        )
                    );
                }
            } catch {
                // Silencioso si aún no existen instancias para el proyecto
            }
        };

        void fetchSignatures();
        const onProjectsChanged = () => {
            void fetchSignatures();
        };
        window.addEventListener('diitra-projects-changed', onProjectsChanged);
        return () => {
            isMounted = false;
            window.removeEventListener('diitra-projects-changed', onProjectsChanged);
        };
    }, [hasInlineDocs, resolvedProjectUuid, projectStatus, finalReportTemplateCode, treatLegacyProjectAsSigned]);

    return derivedSignatures ?? asyncSignatures;
};
