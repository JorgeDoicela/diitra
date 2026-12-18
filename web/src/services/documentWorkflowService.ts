import api from '../api/axios_config';

export interface WorkflowTransitionOption {
    action: string;
    label: string;
    targetState: string;
    requiresMotivo: boolean;
}

export interface DocumentCapabilities {
    instanceUuid: string;
    templateCode: string;
    workflowState: string;
    documentState: number;
    canEdit: boolean;
    canSign: boolean;
    suggestedSignerRole: string;
    firmasCompletadas: number;
    firmasRequeridas: number;
    pendingObservationsCount: number;
    availableTransitions: WorkflowTransitionOption[];
}

export interface DocumentObservacion {
    idObservacion: number;
    uuid: string;
    instanceUuid: string;
    seccion: string;
    descripcion: string;
    estado: string;
    idUsuarioAutor?: number | null;
    rolAutor?: string | null;
    respuestaDocente?: string | null;
    fechaCreacion: string;
    fechaSubsanacion?: string | null;
}

export interface DocumentTrazabilidad {
    idTrazabilidad: number;
    instanceUuid: string;
    estadoAnterior?: string | null;
    estadoNuevo: string;
    etapaWorkflow?: string | null;
    motivo?: string | null;
    idUsuario?: number | null;
    rolUsuario?: string | null;
    hashIntegridadSha256?: string | null;
    fechaTransicion: string;
}

export const documentWorkflowService = {
    async getCapabilities(instanceUuid: string): Promise<DocumentCapabilities> {
        const res = await api.get(`/documents/instances/${instanceUuid}/capabilities`);
        const d = res.data || {};
        const rawTransitions = d.available_transitions ?? d.availableTransitions ?? [];
        return {
            instanceUuid: d.instance_uuid ?? d.instanceUuid ?? instanceUuid,
            templateCode: d.template_code ?? d.templateCode ?? '',
            workflowState: d.workflow_state ?? d.workflowState ?? 'Borrador',
            documentState: Number(d.document_state ?? d.documentState ?? 1),
            canEdit: Boolean(d.can_edit ?? d.canEdit ?? true),
            canSign: Boolean(d.can_sign ?? d.canSign ?? true),
            suggestedSignerRole: d.suggested_signer_role ?? d.suggestedSignerRole ?? 'Director de Proyecto',
            firmasCompletadas: Number(d.firmas_completadas ?? d.firmasCompletadas ?? 0),
            firmasRequeridas: Number(d.firmas_requeridas ?? d.firmasRequeridas ?? 0),
            pendingObservationsCount: Number(d.pending_observations_count ?? d.pendingObservationsCount ?? 0),
            availableTransitions: Array.isArray(rawTransitions)
                ? rawTransitions.map((t: any) => ({
                      action: t.action ?? '',
                      label: t.label ?? t.target_state ?? t.targetState ?? '',
                      targetState: t.target_state ?? t.targetState ?? '',
                      requiresMotivo: Boolean(t.requires_motivo ?? t.requiresMotivo ?? false),
                  }))
                : [],
        };
    },

    async transitionState(instanceUuid: string, targetState: string, motivo?: string, etapaWorkflow?: string) {
        const res = await api.post(`/documents/instances/${instanceUuid}/transition`, {
            target_state: targetState,
            motivo: motivo ?? null,
            etapa_workflow: etapaWorkflow ?? null,
        });
        return res.data;
    },

    async getObservaciones(instanceUuid: string): Promise<DocumentObservacion[]> {
        const res = await api.get(`/documents/instances/${instanceUuid}/observaciones`);
        const rows = Array.isArray(res.data) ? res.data : [];
        return rows.map((o: any) => ({
            idObservacion: Number(o.id_observacion ?? o.idObservacion ?? 0),
            uuid: o.uuid ?? '',
            instanceUuid: o.instance_uuid ?? o.instanceUuid ?? instanceUuid,
            seccion: o.seccion ?? 'General',
            descripcion: o.descripcion ?? '',
            estado: o.estado ?? 'Pendiente',
            idUsuarioAutor: o.id_usuario_autor ?? o.idUsuarioAutor ?? null,
            rolAutor: o.rol_autor ?? o.rolAutor ?? null,
            respuestaDocente: o.respuesta_docente ?? o.respuestaDocente ?? null,
            fechaCreacion: o.fecha_creacion ?? o.fechaCreacion ?? '',
            fechaSubsanacion: o.fecha_subsanacion ?? o.fechaSubsanacion ?? null,
        }));
    },

    async addObservacion(instanceUuid: string, seccion: string, descripcion: string, rolAutor?: string) {
        const res = await api.post(`/documents/instances/${instanceUuid}/observaciones`, {
            seccion,
            descripcion,
            rol_autor: rolAutor ?? null,
        });
        return res.data;
    },

    async subsanarObservacion(instanceUuid: string, obsUuid: string, respuestaDocente?: string) {
        const res = await api.patch(`/documents/instances/${instanceUuid}/observaciones/${obsUuid}/subsanar`, {
            respuesta_docente: respuestaDocente ?? null,
        });
        return res.data;
    },

    async aprobarObservacion(instanceUuid: string, obsUuid: string) {
        const res = await api.patch(`/documents/instances/${instanceUuid}/observaciones/${obsUuid}/aprobar`);
        return res.data;
    },

    async getTrazabilidad(instanceUuid: string): Promise<DocumentTrazabilidad[]> {
        const res = await api.get(`/documents/instances/${instanceUuid}/trazabilidad`);
        const rows = Array.isArray(res.data) ? res.data : [];
        return rows.map((t: any) => ({
            idTrazabilidad: Number(t.id_trazabilidad ?? t.idTrazabilidad ?? 0),
            instanceUuid: t.instance_uuid ?? t.instanceUuid ?? instanceUuid,
            estadoAnterior: t.estado_anterior ?? t.estadoAnterior ?? null,
            estadoNuevo: t.estado_nuevo ?? t.estadoNuevo ?? '',
            etapaWorkflow: t.etapa_workflow ?? t.etapaWorkflow ?? null,
            motivo: t.motivo ?? null,
            idUsuario: t.id_usuario ?? t.idUsuario ?? null,
            rolUsuario: t.rol_usuario ?? t.rolUsuario ?? null,
            hashIntegridadSha256: t.hash_integridad_sha256 ?? t.hashIntegridadSha256 ?? null,
            fechaTransicion: t.fecha_transicion ?? t.fechaTransicion ?? '',
        }));
    },
};
