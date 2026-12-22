import api from '../api/axios_config';

export interface TemplateCatalogItem {
    code: string;
    name: string;
    description?: string | null;
    scopeType: string;
    cardinality: 'SINGLE' | 'MULTIPLE' | string;
    version: number;
    requiresSignature: boolean;
    hasInheritance: boolean;
    sourceTemplateCode?: string | null;
}

export interface PortfolioDocumentSummary {
    uuid: string;
    templateCode: string;
    templateName: string;
    scopeType: string;
    cardinality: 'SINGLE' | 'MULTIPLE' | string;
    sequenceNumber: number;
    title?: string | null;
    workflowState: string;
    state: number;
    contentVersion: number;
    firmasCompletadas: number;
    firmasRequeridas: number;
    hasParentUpdate: boolean;
    parentTemplateCode?: string | null;
    parentInstanceUuid?: string | null;
    updatedAt: string;
    approvedAt?: string | null;
}

export interface EntityPortfolio {
    entityUuid: string;
    entityType: string;
    scopeType: string;
    plantillasDisponibles: TemplateCatalogItem[];
    documentos: PortfolioDocumentSummary[];
}

export interface CreatePortfolioInstancePayload {
    templateCode: string;
    entityUuid: string;
    entityType?: string;
    title?: string;
    inheritFromParent?: boolean;
}

export interface CreatePortfolioInstanceResponse {
    success: boolean;
    error?: string | null;
    document?: PortfolioDocumentSummary | null;
    inheritedFromParent: boolean;
    parentInstanceUuid?: string | null;
}

export interface SyncFromParentResponse {
    success: boolean;
    error?: string | null;
    fieldsUpdated: number;
    parentInstanceUuid?: string | null;
    sourceContentVersion?: number | null;
}

function mapTemplateCatalogItem(raw: any): TemplateCatalogItem {
    return {
        code: raw.code ?? '',
        name: raw.name ?? raw.code ?? '',
        description: raw.description ?? null,
        scopeType: raw.scope_type ?? raw.scopeType ?? 'PROYECTO',
        cardinality: raw.cardinality ?? 'SINGLE',
        version: Number(raw.version ?? 1),
        requiresSignature: Boolean(raw.requires_signature ?? raw.requiresSignature ?? false),
        hasInheritance: Boolean(raw.has_inheritance ?? raw.hasInheritance ?? false),
        sourceTemplateCode: raw.source_template_code ?? raw.sourceTemplateCode ?? null,
    };
}

function mapPortfolioDocument(raw: any): PortfolioDocumentSummary {
    return {
        uuid: raw.uuid ?? '',
        templateCode: raw.template_code ?? raw.templateCode ?? '',
        templateName: raw.template_name ?? raw.templateName ?? raw.template_code ?? '',
        scopeType: raw.scope_type ?? raw.scopeType ?? 'PROYECTO',
        cardinality: raw.cardinality ?? 'SINGLE',
        sequenceNumber: Number(raw.sequence_number ?? raw.sequenceNumber ?? 1),
        title: raw.title ?? null,
        workflowState: raw.workflow_state ?? raw.workflowState ?? 'Borrador',
        state: Number(raw.state ?? 1),
        contentVersion: Number(raw.content_version ?? raw.contentVersion ?? 1),
        firmasCompletadas: Number(raw.firmas_completadas ?? raw.firmasCompletadas ?? 0),
        firmasRequeridas: Number(raw.firmas_requeridas ?? raw.firmasRequeridas ?? 0),
        hasParentUpdate: Boolean(raw.has_parent_update ?? raw.hasParentUpdate ?? false),
        parentTemplateCode: raw.parent_template_code ?? raw.parentTemplateCode ?? null,
        parentInstanceUuid: raw.parent_instance_uuid ?? raw.parentInstanceUuid ?? null,
        updatedAt: raw.updated_at ?? raw.updatedAt ?? '',
        approvedAt: raw.approved_at ?? raw.approvedAt ?? null,
    };
}

export const documentPortfolioService = {
    async getPortfolio(entityUuid: string, scopeType?: string, entityType = 'Proyecto'): Promise<EntityPortfolio> {
        const res = await api.get(`/documents/instances/portfolio/${entityUuid}`, {
            params: {
                ...(scopeType ? { scopeType } : {}),
                entityType,
            },
        });
        const data = res.data || {};
        const rawTemplates = data.plantillas_disponibles ?? data.plantillasDisponibles ?? [];
        const rawDocs = data.documentos ?? [];

        return {
            entityUuid: data.entity_uuid ?? data.entityUuid ?? entityUuid,
            entityType: data.entity_type ?? data.entityType ?? entityType,
            scopeType: data.scope_type ?? data.scopeType ?? scopeType ?? 'PROYECTO',
            plantillasDisponibles: Array.isArray(rawTemplates) ? rawTemplates.map(mapTemplateCatalogItem) : [],
            documentos: Array.isArray(rawDocs) ? rawDocs.map(mapPortfolioDocument) : [],
        };
    },

    async createInstance(payload: CreatePortfolioInstancePayload): Promise<CreatePortfolioInstanceResponse> {
        const res = await api.post('/documents/instances/portfolio', {
            template_code: payload.templateCode,
            entity_uuid: payload.entityUuid,
            entity_type: payload.entityType ?? 'Proyecto',
            title: payload.title,
            inherit_from_parent: payload.inheritFromParent ?? true,
        });
        const data = res.data || {};
        return {
            success: Boolean(data.success),
            error: data.error ?? null,
            document: data.document ? mapPortfolioDocument(data.document) : null,
            inheritedFromParent: Boolean(data.inherited_from_parent ?? data.inheritedFromParent ?? false),
            parentInstanceUuid: data.parent_instance_uuid ?? data.parentInstanceUuid ?? null,
        };
    },

    async syncFromParent(instanceUuid: string, overwriteExisting = false): Promise<SyncFromParentResponse> {
        const res = await api.post(`/documents/instances/${instanceUuid}/sync-parent`, null, {
            params: { overwriteExisting },
        });
        const data = res.data || {};
        return {
            success: Boolean(data.success),
            error: data.error ?? null,
            fieldsUpdated: Number(data.fields_updated ?? data.fieldsUpdated ?? 0),
            parentInstanceUuid: data.parent_instance_uuid ?? data.parentInstanceUuid ?? null,
            sourceContentVersion: data.source_content_version ?? data.sourceContentVersion ?? null,
        };
    },
};
