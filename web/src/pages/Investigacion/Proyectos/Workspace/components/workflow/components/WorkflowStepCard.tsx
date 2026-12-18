import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { DeadlineBadge } from './DeadlineBadge';
import type { WorkflowContext, WorkflowPhaseConfig } from '../types';

interface WorkflowStepCardProps {
    phase: WorkflowPhaseConfig;
    index: number;
    isLast: boolean;
    ctx: WorkflowContext;
}

export const WorkflowStepCard: React.FC<WorkflowStepCardProps> = ({
    phase,
    index,
    isLast,
    ctx
}) => {
    const state = phase.evaluateState(ctx);
    const deadline = phase.getDeadline?.(ctx, state) ?? null;
    const navigation = phase.getNavigation?.(ctx, state) ?? { targetUrl: null, isMultiAction: false };
    const targetUrl = navigation.targetUrl;
    const isMultiAction = Boolean(navigation.isMultiAction);
    const isClickable = Boolean(targetUrl);

    const cardClassName = `p-4 rounded-xl border transition-all duration-300 no-underline text-inherit ${
        state.isCurrentActive
            ? 'bg-surface border-text-dim/40 shadow-[0_2px_16px_rgba(0,0,0,0.06)] cursor-pointer ring-1 ring-text-dim/10'
            : state.showChecked
                ? 'bg-surface/20 border-border-thin cursor-pointer opacity-55 hover:opacity-80'
                : state.isPast || state.highlightPending
                    ? 'bg-surface/20 border-border-thin cursor-pointer opacity-55 hover:opacity-80'
                    : state.isFuture
                        ? 'bg-transparent border-transparent opacity-30 select-none'
                        : isClickable
                            ? 'bg-transparent border-transparent hover:border-border-thin/40 hover:bg-surface-hover/10 cursor-pointer'
                            : 'bg-transparent border-transparent opacity-30 select-none'
    }`;

    const body = (
        <>
            <div className="flex items-center justify-between gap-2">
                <h3
                    className={`text-xs font-bold tracking-wider uppercase ${
                        state.isCurrentActive
                            ? 'text-text-main'
                            : state.showChecked || state.isPast
                                ? 'text-text-dim'
                                : 'text-text-dim/60'
                    }`}
                >
                    {phase.label}
                </h3>
                {deadline && !state.showChecked && (
                    <DeadlineBadge dateStr={deadline.date} prefix={deadline.prefix} />
                )}
            </div>
            <p className="text-xs text-text-dim mt-1.5 leading-relaxed font-normal">
                {phase.getDescription(ctx)}
            </p>
            {phase.renderActions(ctx, state, targetUrl, isMultiAction)}
        </>
    );

    return (
        <div className="relative group/step">
            {!isLast && (
                <div
                    className={`absolute top-9 bottom-[-20px] transition-all duration-300 z-0 ${
                        state.showChecked
                            ? 'w-[2.5px] -left-[20.25px] bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                            : 'w-0.5 -left-[20px] bg-border-thin'
                    }`}
                />
            )}

            <div
                className={`absolute -left-[38px] top-0.5 w-9 h-9 rounded-full flex items-center justify-center border transition-all duration-300 z-10 ${
                    state.showChecked
                        ? 'bg-emerald-500 text-white border-emerald-500 shadow-[0_0_14px_rgba(16,185,129,0.4)]'
                        : state.isCurrentActive
                            ? 'bg-text-main border-text-main text-bg-deep ring-4 ring-text-main/10 shadow-[0_0_12px_rgba(0,0,0,0.08)] animate-pulse'
                            : state.highlightPending
                                ? 'bg-surface border-text-dim/40 text-text-main'
                                : 'bg-surface border-border-thin text-text-dim'
                }`}
            >
                {state.showChecked ? (
                    <CheckCircle2 size={18} className="stroke-[2.5]" />
                ) : (
                    <span className="text-xs font-bold font-mono">{index + 1}</span>
                )}
            </div>

            {targetUrl && !isMultiAction ? (
                <Link
                    to={targetUrl}
                    state={navigation.linkState}
                    className={`block ${cardClassName}`}
                >
                    {body}
                </Link>
            ) : (
                <div className={cardClassName}>{body}</div>
            )}
        </div>
    );
};
