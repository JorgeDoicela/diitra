import React from 'react';
import { CheckCircle, XCircle, Lock } from 'lucide-react';
import { useConfiguracion } from './useConfiguracion';
import type { PeriodoAcademico } from './useConfiguracion';

interface PeriodosTabProps {
    hook: ReturnType<typeof useConfiguracion>;
    setDetailItem: React.Dispatch<React.SetStateAction<{ type: 'linea' | 'periodo' | 'producto' | 'dominio' | 'indicador' | 'calendario'; data: any; } | null>>;
}

export const PeriodosTab: React.FC<PeriodosTabProps> = ({ hook, setDetailItem }) => {
    const { filteredPeriodos } = hook;

    return (
        <div className="w-full space-y-4">
            <div className="mx-4 mt-4 border border-border-thin bg-surface-hover rounded-lg px-4 py-3 flex items-center gap-3">
                <Lock size={15} className="text-text-dim shrink-0" />
                <p className="text-xs text-text-dim leading-snug">
                    <span className="text-text-main font-semibold">Sincronización institucional (solo lectura):</span>{' '}
                    Los periodos académicos se administran de forma centralizada por la institución y se reflejan automáticamente en todos los módulos de DIITRA.
                </p>
            </div>

            <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                    <tr className="bg-surface/50 border-b border-border-thin text-[10px] font-mono text-text-dim uppercase">
                        <th className="p-4 font-semibold tracking-widest">ID Período</th>
                        <th className="p-4 font-semibold tracking-widest">Detalle / Nombre</th>
                        <th className="p-4 font-semibold tracking-widest">Fecha Inicial</th>
                        <th className="p-4 font-semibold tracking-widest">Fecha Final</th>
                        <th className="p-4 font-semibold tracking-widest">Estado</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border-thin">
                    {filteredPeriodos.map((p: PeriodoAcademico) => (
                        <tr
                            key={p.idPeriodo}
                            className="hover:bg-surface/30 transition-colors group cursor-pointer"
                            onClick={() => setDetailItem({ type: 'periodo', data: p })}
                        >
                            <td className="p-4 text-xs font-mono font-medium text-text-main">
                                {p.idPeriodo}
                            </td>
                            <td className="p-4 text-sm font-medium text-text-main uppercase tracking-tight">
                                {p.detalle || 'N/A'}
                            </td>
                            <td className="p-4 text-xs text-text-dim font-mono">
                                {p.fechaInicial ? p.fechaInicial.split('T')[0] : 'N/A'}
                            </td>
                            <td className="p-4 text-xs text-text-dim font-mono">
                                {p.fechaFinal ? p.fechaFinal.split('T')[0] : 'N/A'}
                            </td>
                            <td className="p-4">
                                {p.activo ? (
                                    <span className="badge-vercel badge-vercel-success">
                                        <CheckCircle size={10} strokeWidth={3} /> Activo
                                    </span>
                                ) : (
                                    <span className="badge-vercel badge-vercel-error">
                                        <XCircle size={10} strokeWidth={3} /> Inactivo
                                    </span>
                                )}
                            </td>
                        </tr>
                    ))}
                    {filteredPeriodos.length === 0 && (
                        <tr>
                            <td colSpan={5} className="py-20 text-center text-text-dim text-xs font-mono uppercase">
                                No se encontraron períodos académicos registrados
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};
