import React from 'react';
import { createPortal } from 'react-dom';
import { UserPlus, ChevronRight } from 'lucide-react';
import { MemberSearchSelector, type SelectedMemberResult } from '../../../../../../components/Common/MemberSearchSelector';

interface AddTeamMemberDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    onAddMember: (member: SelectedMemberResult) => void;
    existingCedulas: string[];
    hasActiveDirector: boolean;
}

export const AddTeamMemberDrawer: React.FC<AddTeamMemberDrawerProps> = ({
    isOpen,
    onClose,
    onAddMember,
    existingCedulas,
    hasActiveDirector,
}) => {
    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex justify-end">
            <button
                type="button"
                aria-label="Cerrar panel de búsqueda"
                className="absolute inset-0 w-full h-full border-0 bg-bg-deep/80 backdrop-blur-xs cursor-pointer animate-fade-in"
                onClick={onClose}
            />
            <div className="relative w-full max-w-xl md:max-w-2xl h-full bg-surface border-l border-border-thin flex flex-col z-10 animate-slide-in-right overflow-hidden shadow-2xl">
                <div className="modal-header border-b border-border-thin px-6 py-5 flex items-center justify-between shrink-0 bg-surface">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-surface-hover border border-border-thin flex items-center justify-center text-text-main shrink-0">
                            <UserPlus size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-text-main tracking-tight uppercase">
                                Añadir Integrante al Equipo
                            </h3>
                            <p className="text-[11px] text-text-dim mt-0.5">
                                Docentes con horas de investigación y estudiantes con matrícula activa
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-text-dim hover:text-text-main transition-colors p-2 rounded-lg hover:bg-surface-hover cursor-pointer"
                        title="Cerrar panel"
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    <MemberSearchSelector
                        title="Búsqueda de Personal"
                        subtitle="Filtrado en tiempo real por carga horaria y matrícula vigente."
                        onAddMember={onAddMember}
                        existingCedulas={existingCedulas}
                        allowedTypes={['DOCENTE', 'ESTUDIANTE']}
                        defaultType="DOCENTE"
                        soloConHorasDocentes={true}
                        estadoEstudiante="ACTIVO"
                        variant="embedded"
                        context="PROJECT"
                        hasDirector={hasActiveDirector}
                    />
                </div>
            </div>
        </div>,
        document.body
    );
};
