import React from 'react';
import { AlertCircle, Clock } from 'lucide-react';

interface DeadlineBadgeProps {
    dateStr?: string | null;
    prefix?: string;
}

export const DeadlineBadge: React.FC<DeadlineBadgeProps> = ({ dateStr, prefix = 'Plazo' }) => {
    if (!dateStr) return null;

    let targetDate: Date;
    if (dateStr.includes('/')) {
        const [d, m, y] = dateStr.split('/').map(Number);
        targetDate = new Date(y, m - 1, d);
    } else {
        targetDate = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
    }

    if (Number.isNaN(targetDate.getTime())) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    targetDate.setHours(0, 0, 0, 0);

    const diffTime = targetDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const formattedDate = targetDate.toLocaleDateString('es-EC', { day: '2-digit', month: 'short' });

    if (diffDays < 0) {
        return (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-500 bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded-full font-mono">
                <AlertCircle size={11} className="shrink-0" />
                <span>Vencido ({Math.abs(diffDays)}d)</span>
            </span>
        );
    }

    if (diffDays <= 3) {
        return (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full font-mono animate-pulse">
                <Clock size={11} className="shrink-0" />
                <span>{diffDays === 0 ? 'Vence hoy' : diffDays === 1 ? 'Vence mañana' : `Vence en ${diffDays}d`}</span>
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-text-dim bg-surface border border-border-thin px-2 py-0.5 rounded-full font-mono">
            <Clock size={11} className="shrink-0 text-text-dim/70" />
            <span>{prefix}: {formattedDate} ({diffDays}d)</span>
        </span>
    );
};
