import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    MessageSquare,
    CheckCircle,
    Clock,
    Send,
    User,
    Activity,
    ChevronRight,
    Loader,
    Mic,
    Edit2,
    XCircle,
    Edit3,
    Eye,
    Shield,
    Check,
    CheckCheck,
    Reply,
    X
} from 'lucide-react';
import type { CoWorkHandle } from '../../core/cowork/types';
import api from '../../api/axios_config';
import { useAuth } from '../../api/AuthContext';
import { useConfirm } from '../../api/ConfirmContext';
import { coworkLog } from '../../core/cowork/utils/log';
import { AudioBubblePlayer } from '../../pages/Admin/components/AudioBubblePlayer';


const toSentenceCase = (text: string, fallbackIdx?: number): string => {
    if (!text) return '';
    const match = text.match(/^(\d+[\.\-\)\s]*\s*)(.*)$/);
    const prefix = match ? match[1] : (typeof fallbackIdx === 'number' ? `${fallbackIdx + 1}. ` : '');
    const rawContent = match ? match[2].trim() : text.trim();

    const rest = rawContent.toLowerCase();
    let result = rest.charAt(0).toUpperCase() + rest.slice(1);

    result = result
        .replace(/\bgantt\b/gi, 'Gantt')
        .replace(/\bi\+d\b/gi, 'I+D')
        .replace(/\bape\b/gi, 'APE');

    return `${prefix}${result}`;
};

interface CollaborationSidebarProps {
    instanceUuid: string;
    sectionName: string;
    cowork: CoWorkHandle;
    allSections: string[];
    sectionItems?: { id: string; label: string }[];
    entityUuid?: string;
    projectStatus?: string;
    templateCode?: string;
    onClose: () => void;
    sectionStatuses?: Record<string, string>;
    onSectionStatusChange?: (sectionName: string, status: string) => void;
    /** Permite navegar directamente a una sección al hacer clic en el desglose de Estado. */
    onSelectSection?: (sectionId: string) => void;
    /** Controla si la pestaña de Chat se muestra (false cuando el autor trabaja solo sin mensajes). */
    showChatTab?: boolean;
    /** True cuando el administrador abre el canal directo en un proyecto individual. */
    isDirectAdminChannel?: boolean;
}

const CollaborationSidebar: React.FC<CollaborationSidebarProps> = ({
    instanceUuid,
    sectionName,
    cowork,
    allSections,
    sectionItems,
    entityUuid,
    projectStatus,
    templateCode,
    onClose,
    sectionStatuses: sectionStatusesProp,
    onSectionStatusChange,
    onSelectSection,
    showChatTab = true,
    isDirectAdminChannel = false
}) => {
    const { user } = useAuth();
    const confirm = useConfirm();

    const currentSectionLabel = useMemo(() => {
        const found = sectionItems?.find(s => s.id === sectionName);
        if (found?.label) return toSentenceCase(found.label);
        const FALLBACK_NAMES: Record<string, string> = {
            identificacion: 'Identificación del proyecto',
            equipo: 'Equipo humano',
            tecnico: 'Especificación del proyecto',
            recursos: 'Recursos, costo y financiamiento',
            productos_esperados: 'Productos esperados',
            impactos: 'Impacto del proyecto',
            cronograma: 'Cronograma (Gantt)',
            bibliography: 'Bibliografía',
            bibliografia: 'Bibliografía'
        };
        const raw = FALLBACK_NAMES[sectionName] || (sectionName || '').replace(/_/g, ' ');
        return toSentenceCase(raw);
    }, [sectionItems, sectionName]);

    const parseAuditComment = (contenido: string) => {
        const match = contenido.match(/^\[(.*?)\]\s*\((.*?)\):\s*(.*)$/);
        if (match) {
            return {
                seccion: match[1],
                estado: match[2],
                texto: match[3]
            };
        }
        return null;
    };

    const isProtocolDocument = useMemo(() => {
        return !templateCode || templateCode === 'PROTOCOLO_INVESTIGACION' || templateCode === 'PROTOCOLO_PEER_REVIEW';
    }, [templateCode]);

    const [activeTab, setActiveTabState] = useState<'comments' | 'status' | 'activity' | 'correcciones'>(() => {
        if (isProtocolDocument && projectStatus === 'En Corrección') return 'correcciones';
        const saved = localStorage.getItem('document_sidebar_tab');
        if (saved === 'correcciones' && !isProtocolDocument) return showChatTab ? 'comments' : 'status';
        if (!showChatTab && (saved === 'comments' || !saved)) return 'status';
        return (saved === 'comments' || saved === 'status' || saved === 'activity' || saved === 'correcciones') ? saved : (showChatTab ? 'comments' : 'status');
    });

    const setActiveTab = useCallback((tab: 'comments' | 'status' | 'activity' | 'correcciones') => {
        localStorage.setItem('document_sidebar_tab', tab);
        setActiveTabState(tab);
    }, []);
    const [comment, setComment] = useState('');
    const [comments, setComments] = useState<any[]>([]);

    const hasLocalChatMessages = useMemo(
        () => comments.some(c => parseAuditComment(c.contenido) === null),
        [comments]
    );
    const effectiveShowChatTab = showChatTab || hasLocalChatMessages;

    useEffect(() => {
        if (!effectiveShowChatTab && activeTab === 'comments') {
            setActiveTabState(isProtocolDocument && projectStatus === 'En Corrección' ? 'correcciones' : 'status');
        }
    }, [effectiveShowChatTab, activeTab, isProtocolDocument, projectStatus]);
    const [activities, setActivities] = useState<any[]>([]);
    const [localSectionStatuses, setLocalSectionStatuses] = useState<Record<string, string>>({});
    // Single Source of Truth: si el shell provee sectionStatuses, actúa como controlado
    const sectionStatuses = sectionStatusesProp || localSectionStatuses;
    const [isLoadingPulse, setIsLoadingPulse] = useState(true);

    const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
    const [editingCommentText, setEditingCommentText] = useState('');
    const [replyingToComment, setReplyingToComment] = useState<any | null>(null);
    const commentInputRef = useRef<HTMLTextAreaElement>(null);

    // Audio recording state & refs
    const [isRecording, setIsRecording] = useState(false);
    const [recordingTime, setRecordingTime] = useState(0);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [audioUrl, setAudioUrl] = useState<string>('');
    const [sendingAudio, setSendingAudio] = useState(false);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const [trazabilidad, setTrazabilidad] = useState<any[]>([]);
    const [isLoadingTrazabilidad, setIsLoadingTrazabilidad] = useState(false);
    const [projectDeadline, setProjectDeadline] = useState<string | null>(null);
    const lastFetchedEntityUuidRef = useRef<string | null>(null);

    useEffect(() => {
        if (!entityUuid) return;
        if (lastFetchedEntityUuidRef.current === entityUuid) return;
        lastFetchedEntityUuidRef.current = entityUuid;

        const fetchProjectDetails = async () => {
            setIsLoadingTrazabilidad(true);
            try {
                const [traceRes, projectRes] = await Promise.all([
                    api.get(`/projects/${entityUuid}/traceability`).catch(() => ({ data: [] })),
                    api.get(`/projects/${entityUuid}/detail`).catch(() => ({ data: null }))
                ]);
                setTrazabilidad(traceRes.data || []);
                if (projectRes.data) {
                    const pData = projectRes.data;
                    const deadline = pData.fechaLimiteSubsanacion || pData.fecha_limite_subsanacion || pData.fechaLimiteSubsanacionFinal || pData.fecha_limite_subsanacion_final;
                    setProjectDeadline(deadline || null);
                }
            } catch (e) {
                console.error("Error al cargar la información en Sidebar", e);
            } finally {
                setIsLoadingTrazabilidad(false);
            }
        };
        fetchProjectDetails();
    }, [entityUuid]);

    const deadlineBadge = useMemo(() => {
        if (!projectDeadline) return null;
        let targetDate: Date;
        if (projectDeadline.includes('/')) {
            const [d, m, y] = projectDeadline.split('/').map(Number);
            targetDate = new Date(y, m - 1, d);
        } else {
            targetDate = new Date(projectDeadline + (projectDeadline.length === 10 ? 'T00:00:00' : ''));
        }
        if (isNaN(targetDate.getTime())) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        targetDate.setHours(0, 0, 0, 0);

        const diffTime = targetDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        const formattedDate = targetDate.toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });

        if (diffDays < 0) {
            return {
                text: `Plazo Vencido (${Math.abs(diffDays)}d de retraso)`,
                date: formattedDate,
                colorClass: 'text-red-500 bg-red-500/10 border-red-500/20'
            };
        } else if (diffDays <= 3) {
            return {
                text: diffDays === 0 ? 'Vence hoy' : diffDays === 1 ? 'Vence mañana' : `Vence en ${diffDays} días`,
                date: formattedDate,
                colorClass: 'text-amber-500 bg-amber-500/10 border-amber-500/20 animate-pulse'
            };
        } else {
            return {
                text: `Plazo: ${diffDays} días restantes`,
                date: formattedDate,
                colorClass: 'text-amber-500 bg-amber-500/10 border-amber-500/20'
            };
        }
    }, [projectDeadline]);

    const ultimaObservacion = useMemo(() => {
        if (isLoadingTrazabilidad) return "Cargando observaciones...";
        const lastCorrection = [...trazabilidad]
            .reverse()
            .find((t: any) => (t.estadoNuevo || t.EstadoNuevo) === 'En Corrección');
        return lastCorrection ? (lastCorrection.observacion || lastCorrection.Observacion) : null;
    }, [trazabilidad, isLoadingTrazabilidad]);

    const commentsEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
        requestAnimationFrame(() => {
            commentsEndRef.current?.scrollIntoView({ behavior, block: 'end' });
        });
    }, []);

    useEffect(() => {
        if (activeTab === 'comments' && comments.length > 0) {
            scrollToBottom('auto');
            const timer = setTimeout(() => scrollToBottom('smooth'), 100);
            return () => clearTimeout(timer);
        }
    }, [comments.length, activeTab, scrollToBottom]);

    // Cargar Pulso Inicial (Historial de comentarios y estados)
    const lastFetchedPulseUuidRef = useRef<string | null>(null);

    useEffect(() => {
        if (!instanceUuid) return;
        const normalizedUuid = instanceUuid.toLowerCase().trim();
        if (lastFetchedPulseUuidRef.current === normalizedUuid) return;
        lastFetchedPulseUuidRef.current = normalizedUuid;

        const fetchInitialPulse = async () => {
            setIsLoadingPulse(true);
            try {
                coworkLog('[TeamPulse] Fetching pulse for:', normalizedUuid);
                const res = await api.get(`/collaboration/${normalizedUuid}/pulse`);
                coworkLog('[TeamPulse] Response activities:', res.data.activities?.length, res.data.activities);
                if (res.data.comments) {
                    const mappedComments = res.data.comments.map((c: any) => ({
                        idComentario: c.idComentario ?? c.id_comentario ?? c.idComentario,
                        usuarioUuid: c.usuarioUuid ?? c.usuario_uuid ?? '',
                        nombreUsuario: c.nombreUsuario ?? c.nombre_usuario ?? 'Usuario',
                        contenido: c.contenido ?? '',
                        idPadre: c.idPadre ?? c.id_padre ?? null,
                        creadoEn: c.creadoEn ?? c.creado_en ?? new Date().toISOString(),
                        lecturas: c.lecturas ?? c.Lecturas ?? []
                    }));
                    setComments(mappedComments.reverse());
                }
                if (res.data.statuses && !sectionStatusesProp) {
                    const mappedStatuses: Record<string, string> = {};
                    Object.entries(res.data.statuses).forEach(([key, val]: [string, any]) => {
                        mappedStatuses[key] = typeof val === 'string' ? val : (val?.estado || 'Borrador');
                    });
                    setLocalSectionStatuses(mappedStatuses);
                }
                if (res.data.activities) {
                    const mappedActivities = res.data.activities.map((a: any) => ({
                        userName: a.userName ?? a.user_name ?? 'Usuario',
                        action: a.action ?? '',
                        sectionName: a.sectionName ?? a.section_name ?? '',
                        timestamp: a.timestamp ?? ''
                    }));
                    setActivities(mappedActivities);
                }
            } catch (err) {
                console.error("[Team Pulse] Error al cargar pulso inicial:", err);
            } finally {
                setIsLoadingPulse(false);
            }
        };

        if (instanceUuid) {
            fetchInitialPulse();
        }
    }, [instanceUuid]);

    // Suscribirse a eventos de tiempo real del Hub CoWork
    useEffect(() => {
        if (!cowork) return;

        cowork.onNewCommentReceived((data) => {
            const normalized = {
                idComentario: data.idComentario ?? data.id_comentario ?? data.idComentario,
                usuarioUuid: data.usuarioUuid ?? data.usuario_uuid ?? '',
                nombreUsuario: data.nombreUsuario ?? data.nombre_usuario ?? 'Usuario',
                contenido: data.contenido ?? '',
                idPadre: data.idPadre ?? data.id_padre ?? null,
                creadoEn: data.creadoEn ?? data.creado_en ?? new Date().toISOString(),
                lecturas: data.lecturas ?? data.Lecturas ?? []
            };
            setComments(prev => {
                const commentId = normalized.idComentario;
                if (prev.some(c => c.idComentario === commentId)) return prev;
                return [...prev, normalized].slice(-50);
            });
        });

        cowork.onCommentsReadUpdated?.((data: any) => {
            const commentIds: number[] = data.commentIds || [];
            const reader = data.reader;
            if (!commentIds.length || !reader) return;

            setComments(prev => prev.map(c => {
                if (commentIds.includes(c.idComentario)) {
                    const currentLecturas = c.lecturas || [];
                    const alreadyRead = currentLecturas.some((l: any) => (l.usuarioUuid || l.usuario_uuid) === reader.usuarioUuid);
                    return {
                        ...c,
                        lecturas: alreadyRead ? currentLecturas : [...currentLecturas, reader]
                    };
                }
                return c;
            }));
        });

        cowork.onCommentUpdated?.((data) => {
            const updatedId = data.idComentario ?? data.id_comentario ?? data.idComentario;
            setComments(prev => prev.map(c => {
                if (c.idComentario === updatedId) {
                    return { ...c, contenido: data.contenido ?? data.Contenido ?? c.contenido };
                }
                return c;
            }));
        });

        cowork.onCommentDeleted?.((data) => {
            const deletedId = data.idComentario ?? data.id_comentario ?? data.idComentario;
            setComments(prev => prev.filter(c => c.idComentario !== deletedId));
        });

        cowork.onSectionActivity((data) => {
            const userName = data.userName ?? data.user_name ?? 'Usuario';
            const action = data.action ?? '';
            const sectionName = data.sectionName ?? data.section_name ?? '';
            const timestamp = data.timestamp ?? '';

            setActivities(prev => {
                // Deduplicar: no añadir si el mismo usuario+acción+sección llegó en los últimos 2 min
                const twoMinutesAgo = Date.now() - 2 * 60 * 1000;
                const isDuplicate = prev.some((a: any) =>
                    a.userName === userName &&
                    a.action === action &&
                    a.sectionName === sectionName &&
                    new Date(a.timestamp).getTime() > twoMinutesAgo
                );
                if (isDuplicate) return prev;

                const normalized = {
                    userName,
                    action,
                    sectionName,
                    timestamp
                };
                return [normalized, ...prev].slice(0, 20);
            });
        });

        cowork.onSectionStatusUpdated((data) => {
            if (!sectionStatusesProp) {
                setLocalSectionStatuses(prev => ({
                    ...prev,
                    [data.sectionName]: data.status
                }));
            }
        });
    }, [cowork]);

    // Marcar automáticamente como leídos los comentarios ajenos cuando el usuario ve el chat
    useEffect(() => {
        if (activeTab !== 'comments' || !instanceUuid) return;
        const currentUserId = user?.id_referencia || (user as any)?.id || '';
        if (!currentUserId) return;

        const unreadIds = comments
            .filter(c => {
                const isMe = c.usuarioUuid === currentUserId;
                if (isMe) return false;
                const lecturas = c.lecturas || [];
                return !lecturas.some((l: any) => (l.usuarioUuid || l.usuario_uuid) === currentUserId);
            })
            .map(c => c.idComentario)
            .filter(Boolean);

        if (unreadIds.length === 0) return;

        api.post(`/collaboration/comments/${instanceUuid}/read`, { commentIds: unreadIds })
            .catch(err => console.error("[Collaboration] Error al marcar comentarios como leídos:", err));
    }, [activeTab, comments, instanceUuid, user?.id_referencia, (user as any)?.id]);

    // Voice recording helpers
    const startRecording = async () => {
        try {
            if (!navigator?.mediaDevices?.getUserMedia) {
                alert("El acceso al micrófono requiere una conexión segura (HTTPS) o acceder desde localhost.");
                return;
            }
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            audioChunksRef.current = [];

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                setAudioBlob(blob);
                setAudioUrl(URL.createObjectURL(blob));
                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorder.start();
            setIsRecording(true);
            setRecordingTime(0);
            timerRef.current = setInterval(() => {
                setRecordingTime(prev => prev + 1);
            }, 1000);
        } catch (err: any) {
            console.error("Error starting voice recorder:", err);
            if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
                alert("Permiso denegado para el micrófono. Por favor permite el acceso en tu navegador.");
            } else {
                alert("No se pudo acceder al micrófono. Verifique que la conexión sea HTTPS y los permisos del navegador.");
            }
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            if (timerRef.current) clearInterval(timerRef.current);
        }
    };

    const cancelRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
        }
        if (timerRef.current) clearInterval(timerRef.current);
        setAudioBlob(null);
        setAudioUrl('');
    };

    const handleUpdateComment = async (id: number, nuevoContenido: string) => {
        try {
            await api.put(`/collaboration/comments/${id}`, { contenido: nuevoContenido });
            setEditingCommentId(null);
            setEditingCommentText('');
        } catch (err: any) {
            console.error("Error al actualizar comentario:", err);
            alert("No se pudo actualizar el comentario: " + (err.response?.data?.message || err.message));
        }
    };

    const handleDeleteComment = async (id: number) => {
        const hasConfirmed = await confirm({
            title: 'Eliminar mensaje',
            message: '¿Estás seguro de que deseas eliminar este mensaje? Esta acción no se puede deshacer.',
            variant: 'destructive',
            confirmText: 'Eliminar',
            cancelText: 'Cancelar',
            position: 'right'
        });
        if (!hasConfirmed) return;

        try {
            await api.delete(`/collaboration/comments/${id}`);
        } catch (err: any) {
            console.error("Error al eliminar comentario:", err);
            alert("No se pudo eliminar el comentario: " + (err.response?.data?.message || err.message));
        }
    };

    const parseCommentContent = (contenido: string) => {
        try {
            if (contenido.trim().startsWith('{')) {
                return JSON.parse(contenido);
            }
        } catch (e) { }
        return null;
    };

    // Función de normalización semántica (Opción 1: En redacción / Por revisar / Completado)
    const normalizeSectionStatus = useCallback((status?: string): 'En redacción' | 'Por revisar' | 'Completado' => {
        if (status === 'Completado' || status === 'Aprobado') return 'Completado';
        if (status === 'Por revisar' || status === 'Revisión') return 'Por revisar';
        return 'En redacción';
    }, []);

    // Cálculo dinámico de progreso global basado en secciones completadas
    const globalProgress = useMemo(() => {
        if (!allSections.length) return 0;
        const completedCount = allSections.filter(s => normalizeSectionStatus(sectionStatuses[s]) === 'Completado').length;
        return Math.round((completedCount / allSections.length) * 100);
    }, [allSections, sectionStatuses, normalizeSectionStatus]);

    // Publicar comentario en tiempo real
    const handlePostComment = async () => {
        if (!comment.trim() && !audioBlob) return;
        setSendingAudio(true);
        try {
            let contentStr = '';

            if (audioBlob) {
                const formDataObj = new FormData();
                formDataObj.append('file', audioBlob, `audio_feedback_${Date.now()}.webm`);
                const uploadRes = await api.post('/collaboration/upload', formDataObj, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });

                const payload = {
                    type: 'audio',
                    audioUrl: uploadRes.data.url,
                    text: comment.trim() || 'Explicación de audio adjunta'
                };
                contentStr = JSON.stringify(payload);
            } else {
                contentStr = comment.trim();
            }

            await cowork.postComment(instanceUuid, contentStr, replyingToComment?.idComentario);
            setComment('');
            setReplyingToComment(null);
            setAudioBlob(null);
            setAudioUrl('');
        } catch (err) {
            console.error("[Team Pulse] Error al enviar comentario:", err);
        } finally {
            setSendingAudio(false);
        }
    };

    // Actualizar estado de sección colaborativa con actualización optimista inmediata
    const handleUpdateStatus = async (status: string) => {
        if (onSectionStatusChange) {
            onSectionStatusChange(sectionName, status);
        } else {
            setLocalSectionStatuses(prev => ({
                ...prev,
                [sectionName]: status
            }));
        }
        try {
            await cowork.updateSectionStatus(instanceUuid, sectionName, status);
        } catch (err) {
            console.error("[Team Pulse] Error al actualizar estado:", err);
        }
    };

    // Formatear hora de forma legible
    const formatTime = (dateStr: string) => {
        try {
            const date = new Date(dateStr);
            return date.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
        } catch {
            return '';
        }
    };

    return (
        <aside className="w-full h-full bg-bg-deep flex flex-col z-40">
            {/* Tabs & Close Control */}
            <div className="flex items-center border-b border-border-thin bg-surface-hover/30">
                {isProtocolDocument && (projectStatus === 'En Corrección' || comments.some(c => parseAuditComment(c.contenido) !== null)) && (
                    <button
                        onClick={() => setActiveTab('correcciones')}
                        className={`flex-1 py-3 text-[9px] font-black uppercase tracking-widest transition-all border-b-2 flex flex-col items-center gap-1 ${activeTab === 'correcciones' ? 'border-text-main text-text-main bg-text-main/5' : 'border-transparent text-text-dim hover:text-text-main'
                            }`}
                    >
                        <Shield size={14} className={projectStatus === 'En Corrección' ? 'text-warning animate-pulse' : ''} />
                        <span>Correcciones</span>
                    </button>
                )}
                {effectiveShowChatTab && (
                    <button
                        onClick={() => setActiveTab('comments')}
                        className={`flex-1 py-3 text-[9px] font-black uppercase tracking-widest transition-all border-b-2 flex flex-col items-center gap-1 ${activeTab === 'comments' ? 'border-text-main text-text-main bg-text-main/5' : 'border-transparent text-text-dim hover:text-text-main'
                            }`}
                    >
                        <MessageSquare size={14} />
                        <span>Chat</span>
                    </button>
                )}
                <button
                    onClick={() => setActiveTab('status')}
                    className={`flex-1 py-3 text-[9px] font-black uppercase tracking-widest transition-all border-b-2 flex flex-col items-center gap-1 ${activeTab === 'status' ? 'border-text-main text-text-main bg-text-main/5' : 'border-transparent text-text-dim hover:text-text-main'
                        }`}
                >
                    <CheckCircle size={14} />
                    <span>Estado</span>
                </button>
                <button
                    onClick={() => setActiveTab('activity')}
                    className={`flex-1 py-3 text-[9px] font-black uppercase tracking-widest transition-all border-b-2 flex flex-col items-center gap-1 ${activeTab === 'activity' ? 'border-text-main text-text-main bg-text-main/5' : 'border-transparent text-text-dim hover:text-text-main'
                        }`}
                >
                    <Clock size={14} />
                    <span>Actividad</span>
                </button>
                <button
                    onClick={onClose}
                    className="p-3 hover:bg-bg-deep rounded-lg text-text-dim hover:text-text-main transition-colors mr-1 cursor-pointer"
                    title="Cerrar panel"
                    aria-label="Cerrar panel"
                >
                    <ChevronRight size={18} />
                </button>
            </div>

            {/* Content Container */}
            <div className={`flex-1 ${activeTab === 'comments' ? 'overflow-hidden p-1' : 'overflow-y-auto p-4'} custom-scrollbar bg-bg-deep/10 flex flex-col`}>
                {isLoadingPulse ? (
                    <div className="flex-1 flex flex-col items-center justify-center gap-2 py-10 opacity-70">
                        <Loader size={24} className="animate-spin text-text-main" />
                        <span className="text-[8px] font-bold uppercase tracking-widest text-text-dim">Cargando datos...</span>
                    </div>
                ) : (
                    <>
                        {effectiveShowChatTab && activeTab === 'comments' && (
                            <div className="flex flex-col h-full flex-1 overflow-hidden">
                                <div className="flex-1 overflow-y-auto space-y-3 mb-2 px-1 pt-3.5 pb-1 custom-scrollbar">
                                    {(() => {
                                        const chatComments = comments.filter(c => parseAuditComment(c.contenido) === null);
                                        if (chatComments.length === 0) {
                                            return (
                                                <div className="text-center py-12 opacity-50 flex flex-col items-center justify-center">
                                                    <div className="p-3 bg-surface rounded-full border border-border-thin mb-3">
                                                        <MessageSquare size={20} className="text-text-dim" />
                                                    </div>
                                                    <p className="text-[9px] font-black text-text-dim uppercase tracking-wider">Sin comentarios aún</p>
                                                    <p className="text-[8px] text-text-dim mt-1 max-w-[160px] leading-relaxed">
                                                        {isDirectAdminChannel
                                                            ? 'Escribe un mensaje directo al investigador.'
                                                            : 'Escribe un mensaje para coordinar la redacción.'}
                                                    </p>
                                                </div>
                                            );
                                        }

                                        return (
                                            <div className="space-y-3 flex flex-col w-full min-w-0">
                                                {chatComments.map((c, i) => {
                                                    const parsed = parseCommentContent(c.contenido);
                                                    const isMsgFromAdmin = c.usuarioUuid === 'admin' || c.nombreUsuario.toLowerCase().includes('admin') || c.nombreUsuario.toLowerCase().includes('director');
                                                    const isMe = c.usuarioUuid === user?.id_referencia;

                                                    const isEditingThis = editingCommentId === c.idComentario;

                                                    return (
                                                        <div
                                                            key={c.idComentario || c.uuid || i}
                                                            id={`comment-${c.idComentario}`}
                                                            className={`group flex flex-col min-w-0 ${
                                                                isEditingThis ? 'w-full max-w-full' : 'max-w-[85%]'
                                                            } ${
                                                                isMe ? 'ml-auto items-end' : 'mr-auto items-start'
                                                            } animate-fade-up`}
                                                        >
                                                            {/* Nombre de remitente para mensajes de terceros */}
                                                            {!isMe && (
                                                                <span className={`text-[10px] font-semibold mb-1 px-1 tracking-tight truncate max-w-full ${
                                                                    isMsgFromAdmin ? 'text-amber-500 dark:text-amber-400' : 'text-text-main dark:text-zinc-300'
                                                                }`}>
                                                                    {c.nombreUsuario}
                                                                </span>
                                                            )}

                                                            {/* Wrapper relativo ceñido a la burbuja con padding superior para evitar corte */}
                                                            <div className={`relative ${isEditingThis ? 'w-full' : 'w-fit'} max-w-full min-w-0 pt-2.5`}>
                                                                {/* Acciones flotantes ARRIBA a la derecha de la burbuja */}
                                                                {!isEditingThis && (
                                                                    <div className="absolute top-0 right-2 hidden group-hover:flex items-center gap-0.5 bg-surface border border-border-thin shadow-md rounded-full px-1.5 py-0.5 z-30 transition-all backdrop-blur-md">
                                                                        <button
                                                                            onClick={() => {
                                                                                setReplyingToComment(c);
                                                                                commentInputRef.current?.focus();
                                                                            }}
                                                                            className="text-text-dim hover:text-text-main p-0.5 rounded transition-colors"
                                                                            title="Responder mensaje"
                                                                        >
                                                                            <Reply size={10} />
                                                                        </button>
                                                                        {isMe && (
                                                                            <>
                                                                                {!parsed?.audioUrl && (
                                                                                    <button
                                                                                        onClick={() => {
                                                                                            setEditingCommentId(c.idComentario);
                                                                                            setEditingCommentText(parsed ? parsed.text : c.contenido);
                                                                                        }}
                                                                                        className="text-text-dim hover:text-text-main p-0.5 rounded transition-colors"
                                                                                        title="Editar mensaje"
                                                                                    >
                                                                                        <Edit2 size={10} />
                                                                                    </button>
                                                                                )}
                                                                                <button
                                                                                    onClick={() => handleDeleteComment(c.idComentario)}
                                                                                    className="text-text-dim hover:text-red-500 p-0.5 rounded transition-colors"
                                                                                    title="Eliminar mensaje"
                                                                                >
                                                                                    <XCircle size={10} />
                                                                                </button>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                {/* Burbuja con tokens semánticos DIITRA / Vercel Geist */}
                                                                <div className={`rounded-2xl px-3 py-2 shadow-xs select-text transition-all duration-200 min-w-0 max-w-full ${
                                                                    isEditingThis ? 'w-full' : 'w-fit'
                                                                } ${
                                                                    isMe
                                                                        ? 'bg-text-main text-bg-deep border border-transparent rounded-tr-xs shadow-sm'
                                                                        : isMsgFromAdmin
                                                                            ? 'bg-amber-500/10 border border-amber-500/25 text-text-main rounded-tl-xs'
                                                                            : 'bg-surface border border-border-thin text-text-main rounded-tl-xs'
                                                                }`}>
                                                                    {/* Cita del mensaje original si es una respuesta */}
                                                                    {c.idPadre && (() => {
                                                                        const parent = comments.find(p => p.idComentario === c.idPadre);
                                                                        const parentParsed = parent ? parseCommentContent(parent.contenido) : null;
                                                                        const parentText = parent ? (parentParsed?.text || parent.contenido) : 'Mensaje original';
                                                                        const parentAuthor = parent?.nombreUsuario || 'Colaborador';

                                                                        return (
                                                                            <div
                                                                                onClick={() => {
                                                                                    const el = document.getElementById(`comment-${c.idPadre}`);
                                                                                    if (el) {
                                                                                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                                                        el.classList.add('bg-text-main/10', 'rounded-xl');
                                                                                        setTimeout(() => el.classList.remove('bg-text-main/10', 'rounded-xl'), 1500);
                                                                                    }
                                                                                }}
                                                                                className={`mb-1.5 px-2.5 py-1.5 rounded-lg text-[10px] border cursor-pointer transition-all select-none w-full max-w-full min-w-0 overflow-hidden ${
                                                                                    isMe
                                                                                        ? 'bg-bg-deep/15 border-bg-deep/20 hover:bg-bg-deep/25 text-bg-deep'
                                                                                        : 'bg-surface-hover/80 border-border-thin hover:bg-surface-hover text-text-main'
                                                                                }`}
                                                                                title="Clic para ir al mensaje original"
                                                                            >
                                                                                <div className="flex items-center gap-1 font-bold text-[9.5px] min-w-0 w-full overflow-hidden">
                                                                                    <Reply size={9} className="opacity-70 rotate-180 shrink-0" />
                                                                                    <span className="truncate block min-w-0 flex-1">{parentAuthor}</span>
                                                                                </div>
                                                                                <p className="opacity-75 truncate block min-w-0 text-[9px] mt-0.5">
                                                                                    {parentText}
                                                                                </p>
                                                                            </div>
                                                                        );
                                                                    })()}
                                                                    {isEditingThis ? (
                                                                        <div className="space-y-2 w-full">
                                                                            <textarea
                                                                                value={editingCommentText}
                                                                                onChange={(e) => setEditingCommentText(e.target.value)}
                                                                                className={`w-full rounded-lg p-2.5 text-[11px] outline-none resize-none h-14 transition-colors custom-scrollbar font-medium ${
                                                                                    isMe
                                                                                        ? 'bg-bg-deep/15 border border-bg-deep/20 text-bg-deep placeholder:text-bg-deep/50 focus:border-bg-deep/40'
                                                                                        : 'bg-bg-deep border border-border-thin text-text-main placeholder:text-text-dim/60 focus:border-text-main'
                                                                                }`}
                                                                            />
                                                                            <div className="flex justify-end gap-1.5">
                                                                                <button
                                                                                    onClick={() => {
                                                                                        setEditingCommentId(null);
                                                                                        setEditingCommentText('');
                                                                                    }}
                                                                                    className={`px-2.5 py-1 rounded-lg text-[8.5px] font-bold uppercase tracking-wider transition-all active:scale-95 ${
                                                                                        isMe
                                                                                            ? 'border border-bg-deep/25 bg-bg-deep/10 text-bg-deep hover:bg-bg-deep/20'
                                                                                            : 'border border-border-thin bg-surface hover:bg-surface-hover text-text-dim hover:text-text-main'
                                                                                    }`}
                                                                                >
                                                                                    Cancelar
                                                                                </button>
                                                                                <button
                                                                                    onClick={() => {
                                                                                        let updatedContent = editingCommentText;
                                                                                        if (parsed) {
                                                                                            updatedContent = JSON.stringify({ ...parsed, text: editingCommentText });
                                                                                        }
                                                                                        handleUpdateComment(c.idComentario, updatedContent);
                                                                                    }}
                                                                                    className={`px-3.5 py-1 rounded-lg text-[8.5px] font-bold uppercase tracking-wider transition-all shadow-sm active:scale-95 ${
                                                                                        isMe
                                                                                            ? 'bg-bg-deep text-text-main hover:opacity-90'
                                                                                            : 'bg-text-main text-bg-deep hover:opacity-90'
                                                                                    }`}
                                                                                >
                                                                                    Guardar
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    ) : parsed ? (
                                                                        <div className="space-y-2 min-w-0 max-w-full">
                                                                            {parsed.text && (
                                                                                <p className="text-[12.5px] leading-relaxed select-text break-words min-w-0">
                                                                                    {parsed.text}
                                                                                </p>
                                                                            )}
                                                                            {parsed.audioUrl && (
                                                                                <div className="mt-1">
                                                                                    <AudioBubblePlayer src={parsed.audioUrl} />
                                                                                </div>
                                                                            )}
                                                                            <div className="flex items-center justify-end gap-1 mt-1 select-none">
                                                                                <span className={`text-[9px] font-mono ${isMe ? 'opacity-70' : 'text-text-dim'}`}>
                                                                                    {formatTime(c.creadoEn)}
                                                                                </span>
                                                                                {isMe && (() => {
                                                                                    const lecturas = c.lecturas || [];
                                                                                    const readers = lecturas.filter((l: any) => (l.usuarioUuid || l.usuario_uuid) !== user?.id_referencia);
                                                                                    const isRead = readers.length > 0;

                                                                                    return (
                                                                                        <div className="relative group/read flex items-center cursor-help">
                                                                                            {isRead ? (
                                                                                                <CheckCheck size={14} className="text-sky-400 stroke-[2.5]" />
                                                                                            ) : (
                                                                                                <CheckCheck size={14} className="opacity-50 stroke-[2]" />
                                                                                            )}

                                                                                            <div className="absolute right-0 bottom-full mb-1.5 hidden group-hover/read:flex flex-col bg-surface text-text-main text-[10px] rounded-lg py-1.5 px-2.5 shadow-xl border border-border-thin whitespace-nowrap z-50 pointer-events-none transition-colors">
                                                                                                <div className="flex items-center gap-1.5 pb-1 border-b border-border-thin font-bold text-text-main">
                                                                                                    <CheckCheck size={12} className={isRead ? "text-sky-500 stroke-[2.5]" : "text-text-dim stroke-[2]"} />
                                                                                                    <span>{isRead ? `Leído por (${readers.length})` : 'Entregado'}</span>
                                                                                                </div>
                                                                                                {isRead ? (
                                                                                                    <div className="pt-1 space-y-1 max-h-28 overflow-y-auto custom-scrollbar">
                                                                                                        {readers.map((r: any, idx: number) => (
                                                                                                            <div key={idx} className="flex items-center justify-between gap-3 text-text-main">
                                                                                                                <span className="font-semibold text-text-main truncate max-w-[140px]">{r.nombreUsuario || r.nombre_usuario || 'Colaborador'}</span>
                                                                                                                <span className="text-text-dim font-mono text-[9px]">{formatTime(r.leidoEn || r.leido_en)}</span>
                                                                                                            </div>
                                                                                                        ))}
                                                                                                    </div>
                                                                                                ) : (
                                                                                                    <span className="pt-1 text-[9px] text-text-dim font-medium">Entregado al equipo</span>
                                                                                                )}
                                                                                            </div>
                                                                                        </div>
                                                                                    );
                                                                                })()}
                                                                            </div>
                                                                        </div>
                                                                    ) : (
                                                                        /* Texto plano con hora y palomitas inline compactas */
                                                                        <div className="flex flex-wrap items-end justify-between gap-x-2.5 gap-y-0.5 min-w-0 max-w-full">
                                                                            <p className="text-[12.5px] leading-relaxed select-text break-words min-w-0">
                                                                                {c.contenido}
                                                                            </p>
                                                                            <div className="flex items-center gap-1 select-none shrink-0 self-end ml-auto pt-0.5">
                                                                                <span className={`text-[9.5px] font-mono leading-none ${isMe ? 'opacity-70' : 'text-text-dim'}`}>
                                                                                    {formatTime(c.creadoEn)}
                                                                                </span>
                                                                                {isMe && (() => {
                                                                                    const lecturas = c.lecturas || [];
                                                                                    const readers = lecturas.filter((l: any) => (l.usuarioUuid || l.usuario_uuid) !== user?.id_referencia);
                                                                                    const isRead = readers.length > 0;

                                                                                    return (
                                                                                        <div className="relative group/read flex items-center cursor-help">
                                                                                            {isRead ? (
                                                                                                <CheckCheck size={14} className="text-sky-400 stroke-[2.5]" />
                                                                                            ) : (
                                                                                                <CheckCheck size={14} className="opacity-50 stroke-[2]" />
                                                                                            )}

                                                                                            {/* Tooltip profesional Vercel Geist adaptado a tema Claro/Oscuro */}
                                                                                            <div className="absolute right-0 bottom-full mb-1.5 hidden group-hover/read:flex flex-col bg-surface text-text-main text-[10px] rounded-lg py-1.5 px-2.5 shadow-xl border border-border-thin whitespace-nowrap z-50 pointer-events-none transition-colors">
                                                                                                <div className="flex items-center gap-1.5 pb-1 border-b border-border-thin font-bold text-text-main">
                                                                                                    <CheckCheck size={12} className={isRead ? "text-sky-500 stroke-[2.5]" : "text-text-dim stroke-[2]"} />
                                                                                                    <span>{isRead ? `Leído por (${readers.length})` : 'Entregado'}</span>
                                                                                                </div>
                                                                                                {isRead ? (
                                                                                                    <div className="pt-1 space-y-1 max-h-28 overflow-y-auto custom-scrollbar">
                                                                                                        {readers.map((r: any, idx: number) => (
                                                                                                            <div key={idx} className="flex items-center justify-between gap-3 text-text-main">
                                                                                                                <span className="font-semibold text-text-main truncate max-w-[140px]">{r.nombreUsuario || r.nombre_usuario || 'Colaborador'}</span>
                                                                                                                <span className="text-text-dim font-mono text-[9px]">{formatTime(r.leidoEn || r.leido_en)}</span>
                                                                                                            </div>
                                                                                                        ))}
                                                                                                    </div>
                                                                                                ) : (
                                                                                                    <span className="pt-1 text-[9px] text-text-dim font-medium">Entregado al equipo</span>
                                                                                                )}
                                                                                            </div>
                                                                                        </div>
                                                                                    );
                                                                                })()}
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        );
                                    })()}
                                    <div ref={commentsEndRef} />
                                </div>
                                <div className="mt-auto pt-1 pb-1.5 px-1 shrink-0 space-y-2">
                                    {isRecording ? (
                                        <div className="flex items-center justify-between bg-red-500/5 border border-red-500/25 rounded-xl p-2 px-3 animate-pulse">
                                            <div className="flex items-center gap-2">
                                                <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping" />
                                                <span className="text-[8px] font-black uppercase text-red-400 tracking-wider font-mono">
                                                    Grabando ({Math.floor(recordingTime / 60)}:{(recordingTime % 60) < 10 ? '0' : ''}{recordingTime % 60})
                                                </span>
                                            </div>
                                            <div className="flex gap-1">
                                                <button
                                                    type="button"
                                                    onClick={cancelRecording}
                                                    className="px-1.5 py-0.5 hover:bg-surface border border-border-thin rounded text-[8px] font-bold uppercase tracking-widest text-text-dim transition-all"
                                                >
                                                    x
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={stopRecording}
                                                    className="px-2 py-0.5 bg-red-500 text-white rounded text-[8px] font-black uppercase tracking-widest hover:bg-red-600 transition-all shadow-md"
                                                >
                                                    ok
                                                </button>
                                            </div>
                                        </div>
                                    ) : audioUrl ? (
                                        <div className="flex items-center justify-between bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-2 animate-fade-in">
                                            <div className="space-y-0.5 min-w-0 flex-1 mr-2">
                                                <span className="text-[7px] font-black uppercase text-emerald-400 tracking-widest block mb-1">Audio grabado</span>
                                                <AudioBubblePlayer src={audioUrl} />
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => { setAudioBlob(null); setAudioUrl(''); }}
                                                className="px-1.5 py-0.5 hover:bg-red-500/10 rounded text-[8px] font-bold uppercase tracking-widest text-red-500 transition-all shrink-0"
                                            >
                                                Descartar
                                            </button>
                                        </div>
                                    ) : null}

                                    {/* Previsualización de respuesta a un mensaje específico */}
                                    {replyingToComment && (
                                        <div className="flex items-center justify-between bg-surface border border-border-thin/40 rounded-xl p-2 px-3 shadow-xs animate-fade-in text-[10.5px] mb-2 gap-2">
                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                                <Reply size={13} className="text-text-dim shrink-0" />
                                                <div className="flex flex-col min-w-0">
                                                    <span className="font-semibold text-text-main truncate text-[10px] leading-tight">
                                                        Respondiendo a <strong className="font-bold">{replyingToComment.nombreUsuario}</strong>
                                                    </span>
                                                    <span className="text-text-dim truncate text-[9px] leading-tight mt-0.5">
                                                        {parseCommentContent(replyingToComment.contenido)?.text || replyingToComment.contenido}
                                                    </span>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setReplyingToComment(null)}
                                                className="text-text-dim hover:text-text-main p-1 rounded-md hover:bg-surface-hover transition-colors shrink-0"
                                                title="Cancelar respuesta"
                                            >
                                                <X size={13} />
                                            </button>
                                        </div>
                                    )}

                                    <div className="relative">
                                        <textarea
                                            ref={commentInputRef}
                                            value={comment}
                                            onChange={(e) => setComment(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && !e.shiftKey) {
                                                    e.preventDefault();
                                                    handlePostComment();
                                                }
                                            }}
                                            placeholder={
                                                replyingToComment
                                                    ? `Respondiendo a ${replyingToComment.nombreUsuario}...`
                                                    : isDirectAdminChannel
                                                        ? 'Escribe un mensaje directo al investigador...'
                                                        : 'Escribe un mensaje al equipo...'
                                            }
                                            className="w-full bg-surface border border-border-thin/40 rounded-xl p-3 pr-20 text-xs focus:!border-border-thin focus:!ring-1 focus:!ring-border-thin/40 focus:!shadow-none outline-none resize-none h-20 transition-all custom-scrollbar placeholder:text-text-dim/50 shadow-2xs"
                                        />
                                        <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                                            {!audioUrl && !isRecording && (
                                                <button
                                                    type="button"
                                                    onClick={startRecording}
                                                    className="p-1.5 text-text-dim hover:text-red-500 hover:bg-red-500/5 rounded-lg active:scale-95 transition-all"
                                                    title="Grabar Audio"
                                                >
                                                    <Mic size={14} />
                                                </button>
                                            )}
                                            <button
                                                onClick={handlePostComment}
                                                disabled={sendingAudio || (!comment.trim() && !audioBlob)}
                                                className="p-2 bg-text-main hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-bg-deep rounded-lg shadow-lg active:scale-95 transition-all flex items-center justify-center"
                                                title="Enviar mensaje"
                                            >
                                                {sendingAudio ? <Loader size={12} className="animate-spin" /> : <Send size={12} />}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'status' && (
                            <div className="space-y-5">
                                {sectionName !== 'output' && (
                                    <div className="bg-bg-deep border border-border-thin rounded-2xl p-5 shadow-sm">
                                        {/* Cabecera con nombre de sección */}
                                        <div className="mb-4 px-0.5">
                                            <h4 className="text-[9px] font-mono font-bold uppercase text-text-dim tracking-widest">Sección Actual</h4>
                                            <p className="text-[13px] font-bold text-text-main mt-1 leading-snug">{currentSectionLabel}</p>
                                        </div>

                                        {/* Lista de estados con target vertical amplio para fácil selección */}
                                        <div className="space-y-2.5">
                                            {[
                                                {
                                                    label: 'En redacción',
                                                    value: 'En redacción',
                                                    icon: <Edit3 size={18} className="shrink-0" />,
                                                    activeColor: 'text-text-main',
                                                    activeText: 'text-text-main font-bold'
                                                },
                                                {
                                                    label: 'Por revisar',
                                                    value: 'Por revisar',
                                                    icon: <Eye size={18} className="shrink-0" />,
                                                    activeColor: 'text-amber-500 dark:text-amber-400',
                                                    activeText: 'text-amber-600 dark:text-amber-400 font-bold'
                                                },
                                                {
                                                    label: 'Completado',
                                                    value: 'Completado',
                                                    icon: <CheckCircle size={18} className="shrink-0" />,
                                                    activeColor: 'text-emerald-500 dark:text-emerald-400',
                                                    activeText: 'text-emerald-600 dark:text-emerald-400 font-bold'
                                                }
                                            ].map(s => {
                                                const currentNormalized = normalizeSectionStatus(sectionStatuses[sectionName]);
                                                const isActive = currentNormalized === s.value;
                                                return (
                                                    <button
                                                        key={s.value}
                                                        onClick={() => handleUpdateStatus(s.value)}
                                                        className={`w-full flex items-center justify-between px-4.5 py-4 rounded-xl text-sm border transition-all cursor-pointer ${isActive
                                                                ? 'bg-surface border-border-thin shadow-xs'
                                                                : 'border-transparent text-text-dim hover:text-text-main hover:bg-surface-hover/50 font-normal'
                                                            }`}
                                                    >
                                                        <div className="flex items-center gap-3.5">
                                                             <span className={isActive ? s.activeColor : 'text-text-dim transition-colors'}>
                                                                {s.icon}
                                                            </span>
                                                            <span className={`tracking-wide ${isActive ? s.activeText : ''}`}>
                                                                {s.label}
                                                            </span>
                                                        </div>

                                                        {isActive && (
                                                            <Check size={17} strokeWidth={2.5} className={`shrink-0 ${s.activeColor}`} />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {(() => {
                                    const completedCount = allSections.filter(s => normalizeSectionStatus(sectionStatuses[s]) === 'Completado').length;

                                    const progressTheme = globalProgress < 35
                                        ? { bar: 'from-red-500 to-rose-500 shadow-[0_0_8px_rgba(239,68,68,0.35)]', text: 'text-rose-600 dark:text-rose-400' }
                                        : globalProgress < 75
                                            ? { bar: 'from-amber-500 to-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.35)]', text: 'text-amber-600 dark:text-amber-400' }
                                            : { bar: 'from-emerald-500 to-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.35)]', text: 'text-emerald-600 dark:text-emerald-400' };

                                    return (
                                        <>
                                            {/* Tarjeta de Progreso y Métricas de Alta Densidad */}
                                            <div className="p-4 bg-bg-deep border border-border-thin rounded-2xl space-y-3 shadow-sm hover:border-border-hover transition-all">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <h4 className="text-[10px] font-mono font-bold uppercase text-text-dim tracking-wider mb-0.5">Progreso</h4>
                                                        <p className="text-[10px] text-text-main/70 uppercase leading-relaxed font-semibold tracking-tight">
                                                            {completedCount} de {allSections.length} secciones completadas
                                                        </p>
                                                    </div>
                                                    <span className={`text-sm font-mono font-black transition-colors ${progressTheme.text}`}>{globalProgress}%</span>
                                                </div>

                                                <div className="w-full bg-surface-hover h-1.5 rounded-full overflow-hidden p-[1px] border border-border-thin/40">
                                                    <div
                                                        className={`h-full bg-gradient-to-r ${progressTheme.bar} transition-all duration-700 ease-out rounded-full`}
                                                        style={{ width: `${globalProgress}%` }}
                                                    ></div>
                                                </div>
                                            </div>

                                            {/* Desglose de Secciones del Protocolo */}
                                            {allSections.length > 0 && (
                                                <div className="bg-bg-deep border border-border-thin rounded-2xl p-4 shadow-sm space-y-2.5">
                                                    <div className="px-0.5">
                                                        <h4 className="text-[9px] font-mono font-bold uppercase text-text-dim tracking-widest">
                                                            Estado
                                                        </h4>
                                                    </div>

                                                    <div className="divide-y divide-border-thin/30 max-h-[320px] overflow-y-auto custom-scrollbar pr-0.5">
                                                        {allSections.map((secKey, idx) => {
                                                            const st = normalizeSectionStatus(sectionStatuses[secKey]);
                                                            const isCurrent = secKey === sectionName;
                                                            const item = sectionItems?.find(s => s.id === secKey);
                                                            let rawLabel = item?.label;
                                                            if (!rawLabel) {
                                                                const FALLBACK_NAMES: Record<string, string> = {
                                                                    identificacion: 'Identificación del proyecto',
                                                                    equipo: 'Equipo humano',
                                                                    tecnico: 'Especificación del proyecto',
                                                                    recursos: 'Recursos, costo y financiamiento',
                                                                    productos_esperados: 'Productos esperados',
                                                                    impactos: 'Impacto del proyecto',
                                                                    cronograma: 'Cronograma (Gantt)',
                                                                    bibliography: 'Bibliografía',
                                                                    bibliografia: 'Bibliografía'
                                                                };
                                                                rawLabel = FALLBACK_NAMES[secKey] || secKey.replace(/^(sec-|custom-)/, '').replace(/_/g, ' ');
                                                            }
                                                            const formattedLabel = toSentenceCase(rawLabel, idx);

                                                            return (
                                                                <button
                                                                    key={secKey}
                                                                    type="button"
                                                                    onClick={() => onSelectSection?.(secKey)}
                                                                    aria-current={isCurrent ? 'page' : undefined}
                                                                    title={`Ir a ${formattedLabel}`}
                                                                    className={`w-full text-left flex items-center justify-between py-2 px-2.5 rounded-lg transition-colors cursor-pointer ${isCurrent ? 'bg-surface border border-border-thin/60 font-bold text-text-main shadow-xs' : 'text-text-dim hover:text-text-main hover:bg-surface-hover/40'
                                                                        }`}
                                                                >
                                                                    <span className={`text-[11px] truncate tracking-tight pr-2 ${isCurrent ? 'font-bold text-text-main' : 'text-text-dim'
                                                                        }`}>
                                                                        {formattedLabel}
                                                                    </span>

                                                                    <span className={`text-[10px] font-mono shrink-0 ${st === 'Completado'
                                                                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                                                            : st === 'Por revisar'
                                                                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                                                                : 'text-text-dim/70 font-medium'
                                                                        }`}>
                                                                        {st}
                                                                    </span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    );
                                })()}
                            </div>
                        )}

                        {activeTab === 'activity' && (
                            <div>
                                {activities.length === 0 ? (
                                    <div className="text-center py-12 opacity-50 flex flex-col items-center justify-center">
                                        <div className="p-3 bg-surface rounded-full border border-border-thin mb-3">
                                            <Activity size={20} className="text-text-dim" />
                                        </div>
                                        <p className="text-[9px] font-black text-text-dim uppercase tracking-wider">Esperando actividad...</p>
                                        <p className="text-[8px] text-text-dim mt-1 max-w-[150px] leading-relaxed">Los movimientos del equipo aparecerán en este panel en tiempo real.</p>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-border-thin/40 border-y border-border-thin/40">
                                        {activities.map((a, i) => (
                                            <div key={i} className="flex items-start gap-3 py-3 px-1 animate-fade-up">
                                                <div className="mt-0.5 shrink-0 text-text-dim">
                                                    <User size={13} />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[11px] text-text-main leading-snug">
                                                        <span className="font-bold text-text-main text-[10.5px] uppercase tracking-wider">{a.userName || 'Usuario'}</span>{' '}
                                                        <span className="text-text-dim font-medium">{a.action}</span>
                                                    </p>
                                                    <p className="text-[9px] text-text-dim/80 font-bold uppercase tracking-wider mt-0.5">
                                                        {(a.sectionName || '').replace(/_/g, ' ')}
                                                    </p>
                                                    <p className="text-[8.5px] text-text-dim/60 font-mono mt-1">
                                                        {formatTime(a.timestamp)}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {activeTab === 'correcciones' && (
                            <div className="flex flex-col h-full flex-1 overflow-hidden space-y-5">
                                {/* Observación General del Administrador y Plazo */}
                                {ultimaObservacion && (
                                    <div className="p-4 rounded-xl border border-error/20 bg-error/[0.02] space-y-2.5 animate-fade-in shadow-inner">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <Shield size={13} className="text-error shrink-0" />
                                                <span className="text-[10px] font-black text-error uppercase tracking-widest block">Observación General del Administrador</span>
                                            </div>
                                        </div>
                                        <p className="text-[11px] text-text-main font-medium italic font-mono leading-relaxed break-words pl-5">
                                            "{ultimaObservacion}"
                                        </p>
                                        {deadlineBadge && (
                                            <div className={`mt-2 flex items-center justify-between px-3 py-2 rounded-lg border text-[10px] font-mono font-bold ${deadlineBadge.colorClass}`}>
                                                <div className="flex items-center gap-1.5">
                                                    <Clock size={12} className="shrink-0" />
                                                    <span>{deadlineBadge.text}</span>
                                                </div>
                                                <span className="opacity-80">{deadlineBadge.date}</span>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Checklist de correcciones por sección */}
                                <div className="flex-1 overflow-y-auto space-y-3 pr-1 custom-scrollbar">
                                    <div className="pb-1.5 border-b border-border-thin flex justify-between items-center">
                                        <h4 className="text-[9px] font-black text-text-dim uppercase tracking-widest">Ajustes Solicitados</h4>
                                        <span className="text-[8px] font-mono font-bold text-text-dim/60">
                                            {comments.filter(c => parseAuditComment(c.contenido) !== null).length} Observaciones
                                        </span>
                                    </div>

                                    {(() => {
                                        const auditItems = comments
                                            .map(c => ({ comment: c, audit: parseAuditComment(c.contenido) }))
                                            .filter((item): item is { comment: any; audit: { seccion: string; estado: string; texto: string } } => item.audit !== null);

                                        if (auditItems.length === 0) {
                                            return (
                                                <div className="text-center py-12 opacity-60 flex flex-col items-center justify-center">
                                                    <div className="p-3 bg-surface rounded-full border border-border-thin mb-3">
                                                        <CheckCircle size={20} className="text-success" />
                                                    </div>
                                                    <p className="text-[9px] font-bold text-text-main uppercase tracking-wider">Sin observaciones de sección</p>
                                                    <p className="text-[8px] text-text-dim mt-1 max-w-[180px] leading-relaxed">El administrador no ha registrado observaciones específicas en los campos del protocolo.</p>
                                                </div>
                                            );
                                        }

                                        return (
                                            <div className="space-y-2.5 pt-1.5">
                                                {auditItems.map((item, idx) => {
                                                    const isAprobado = item.audit.estado === 'Aprobado';
                                                    return (
                                                        <div key={idx} className="p-3.5 rounded-2xl border border-border-thin bg-surface hover:border-border-hover transition-all space-y-2 shadow-sm">
                                                            <div className="flex justify-between items-center gap-2">
                                                                <span className="text-[9px] font-black text-text-main uppercase tracking-wider truncate" title={item.audit.seccion}>
                                                                    {item.audit.seccion}
                                                                </span>
                                                                <span className={`text-[8px] font-mono font-bold uppercase tracking-widest px-2 py-0.5 rounded-full shrink-0 ${isAprobado
                                                                        ? 'bg-success/15 text-success border border-success/20'
                                                                        : 'bg-warning/15 text-warning border border-warning/20'
                                                                    }`}>
                                                                    {item.audit.estado}
                                                                </span>
                                                            </div>
                                                            <p className="text-[11px] text-text-dim font-medium leading-relaxed">
                                                                {item.audit.texto}
                                                            </p>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

        </aside>
    );
};

export default React.memo(CollaborationSidebar);
