import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, XCircle, Bell, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'default';

export interface Toast {
    id: string;
    title: string;
    body: string;
    type?: ToastType;
    url?: string;
    actionLabel?: string;
    onUndo?: () => void | Promise<void>;
    count?: number;
    updatedAt?: number;
}

const EXIT_ANIMATION_MS = 180;
const MIN_RESUME_MS = 1500;

interface ToastErrorBoundaryProps {
    children: React.ReactNode;
}

interface ToastErrorBoundaryState {
    hasError: boolean;
}

export class ToastErrorBoundary extends React.Component<ToastErrorBoundaryProps, ToastErrorBoundaryState> {
    constructor(props: ToastErrorBoundaryProps) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(): ToastErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.warn('Toast rendering failed due to external DOM interference (handled locally):', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return null;
        }
        return this.props.children;
    }
}

interface VercelToastItemProps {
    toast: Toast;
    onDismiss: (id: string) => void;
    navigate: (url: string) => void;
}

const VercelToastItemInner: React.FC<VercelToastItemProps> = ({ toast, onDismiss, navigate }) => {
    const [isUndoing, setIsUndoing] = useState(false);
    const [isExiting, setIsExiting] = useState(false);

    const toastType: ToastType = toast.type || 'default';
    const totalDuration = toast.onUndo ? 8000 : 4500;

    const remainingTimeRef = useRef<number>(totalDuration);
    const startTimeRef = useRef<number>(0);
    const timerIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isHoveredRef = useRef<boolean>(false);
    const isExitingRef = useRef<boolean>(false);

    const clearAutoTimer = useCallback(() => {
        if (timerIdRef.current) {
            clearTimeout(timerIdRef.current);
            timerIdRef.current = null;
        }
    }, []);

    const triggerDismiss = useCallback(() => {
        if (isExitingRef.current) return;
        isExitingRef.current = true;
        clearAutoTimer();
        setIsExiting(true);
        exitTimerRef.current = setTimeout(() => {
            onDismiss(toast.id);
        }, EXIT_ANIMATION_MS);
    }, [clearAutoTimer, onDismiss, toast.id]);

    const startTimer = useCallback(() => {
        if (isExitingRef.current || isUndoing) return;
        clearAutoTimer();
        startTimeRef.current = Date.now();
        timerIdRef.current = setTimeout(() => {
            triggerDismiss();
        }, Math.max(remainingTimeRef.current, MIN_RESUME_MS));
    }, [clearAutoTimer, isUndoing, triggerDismiss]);

    const pauseTimer = useCallback(() => {
        if (timerIdRef.current) {
            clearAutoTimer();
            const elapsed = Date.now() - startTimeRef.current;
            remainingTimeRef.current = Math.max(remainingTimeRef.current - elapsed, MIN_RESUME_MS);
        }
    }, [clearAutoTimer]);

    // Reiniciar duración únicamente cuando el mismo toast se actualiza (deduplicación in-place)
    useEffect(() => {
        if (isExitingRef.current) return;
        remainingTimeRef.current = totalDuration;
        if (!isHoveredRef.current && !isUndoing) {
            startTimer();
        }
    }, [toast.updatedAt, totalDuration, isUndoing, startTimer]);

    // Limpiar timers al desmontar
    useEffect(() => {
        return () => {
            clearAutoTimer();
            if (exitTimerRef.current) {
                clearTimeout(exitTimerRef.current);
            }
        };
    }, [clearAutoTimer]);

    let IconComponent = Bell;
    let typeClass = 'toast-vercel-default';

    if (toastType === 'success') {
        IconComponent = CheckCircle2;
        typeClass = 'toast-vercel-success';
    } else if (toastType === 'error') {
        IconComponent = XCircle;
        typeClass = 'toast-vercel-error';
    } else if (toastType === 'warning') {
        IconComponent = AlertCircle;
        typeClass = 'toast-vercel-warning';
    } else if (toastType === 'info') {
        IconComponent = Info;
        typeClass = 'toast-vercel-info';
    }

    const isClickable = Boolean(toast.url);
    const repeatCount = toast.count && toast.count > 1 ? toast.count : null;

    return (
        <div
            role={toastType === 'error' ? 'alert' : 'status'}
            aria-live={toastType === 'error' ? 'assertive' : 'polite'}
            className={`toast-vercel ${typeClass} ${isExiting ? 'toast-vercel-exiting' : ''} ${isClickable ? 'cursor-pointer' : ''} group`}
            translate="no"
            onMouseEnter={() => {
                isHoveredRef.current = true;
                pauseTimer();
            }}
            onMouseLeave={() => {
                isHoveredRef.current = false;
                startTimer();
            }}
            onTouchStart={() => {
                isHoveredRef.current = true;
                pauseTimer();
            }}
            onTouchEnd={() => {
                isHoveredRef.current = false;
                startTimer();
            }}
            onTouchCancel={() => {
                isHoveredRef.current = false;
                startTimer();
            }}
            onClick={() => {
                if (toast.url && !isUndoing) {
                    navigate(toast.url);
                    triggerDismiss();
                }
            }}
        >
            <div className={`toast-icon-wrapper toast-icon-${toastType}`} aria-hidden="true">
                <IconComponent size={16} strokeWidth={2} />
            </div>

            <div className="toast-content-vercel">
                <div className="toast-title-row-vercel">
                    <h4 className="toast-title-vercel">{toast.title}</h4>
                    {repeatCount && (
                        <span
                            className="toast-count-badge-vercel"
                            title={`Repeticiones: ${repeatCount}`}
                            aria-label={`${repeatCount} veces`}
                        >
                            ×{repeatCount}
                        </span>
                    )}
                </div>
                {toast.body && (
                    <p className="toast-body-vercel">{toast.body}</p>
                )}
            </div>

            {(toast.url || toast.onUndo) && (
                <div className="toast-divider-vercel" aria-hidden="true" />
            )}

            {toast.url && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        navigate(toast.url!);
                        triggerDismiss();
                    }}
                    className="toast-action-btn-vercel text-brand"
                >
                    {toast.actionLabel || 'Ver'}
                </button>
            )}

            {toast.onUndo && (
                <button
                    type="button"
                    disabled={isUndoing}
                    onClick={async (e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setIsUndoing(true);
                        pauseTimer();
                        try {
                            await toast.onUndo?.();
                        } catch (err) {
                            console.error('[Toast Undo] Error al revertir la acción:', err);
                        } finally {
                            setIsUndoing(false);
                            triggerDismiss();
                        }
                    }}
                    className="toast-action-btn-vercel text-amber-500 hover:text-amber-400 uppercase tracking-wider font-bold disabled:opacity-50"
                >
                    {isUndoing ? '...' : 'Deshacer'}
                </button>
            )}

            <button
                type="button"
                className="toast-close-btn-vercel"
                onClick={(e) => {
                    e.stopPropagation();
                    triggerDismiss();
                }}
                title="Cerrar notificación"
                aria-label="Cerrar notificación"
            >
                <X size={14} />
            </button>
        </div>
    );
};

export const VercelToastItem = React.memo(VercelToastItemInner);

interface VercelToastStackProps {
    toasts: Toast[];
    onDismiss: (id: string) => void;
    navigate: (url: string) => void;
}

export const VercelToastStack: React.FC<VercelToastStackProps> = ({ toasts, onDismiss, navigate }) => {
    if (toasts.length === 0) return null;

    return (
        <ToastErrorBoundary>
            <div
                className="toast-container-vercel"
                role="region"
                aria-label="Notificaciones"
                data-toast-container="true"
            >
                {toasts.map(t => (
                    <VercelToastItem
                        key={t.id}
                        toast={t}
                        onDismiss={onDismiss}
                        navigate={navigate}
                    />
                ))}
            </div>
        </ToastErrorBoundary>
    );
};
