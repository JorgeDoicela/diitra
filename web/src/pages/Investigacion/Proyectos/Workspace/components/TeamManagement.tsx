import React, { useState, useMemo } from 'react';
import {
    Users, User, Layers, Info, AlertCircle, ExternalLink, RefreshCw,
    CheckSquare, UserPlus, Trash2, AlertTriangle
} from 'lucide-react';
import { GeistSelect } from '../../../../../components/Common/GeistSelect';
import type { SelectedMemberResult } from '../../../../../components/Common/MemberSearchSelector';
import { normalizeProjectRole } from '../../../../../utils/roleCatalog';
import { formatNombre } from '../../../../../utils/textFormat';
import { TeamHistorySection } from './team/TeamHistorySection';
import { TeamChangeRequestsPanel } from './team/TeamChangeRequestsPanel';
import { AddTeamMemberDrawer } from './team/AddTeamMemberDrawer';

const normalizeRole = (role: string | null | undefined): string => {
    return normalizeProjectRole(role);
};

interface TeamManagementProps {
    currentProject: {
        puedeEditar: boolean;
        puedeSolicitarCambioEquipo: boolean;
        uuid: string;
    };
    investigadores: any[];
    tieneGrupo: boolean;
    grupoInvestigacion: string;
    approvedGroups: any[];
    isSyncingGroupMembers: boolean;
    isSavingTeam: boolean;
    teamMessage: { type: 'success' | 'error', text: string } | null;
    teamChangeRequests: any[];
    isLoadingTeamChangeRequests: boolean;
    isSubmittingTeamChangeRequest: boolean;
    teamChangeForm: {
        tipo: string;
        cedulaObjetivo: string;
        rolPropuesto: string;
        motivo: string;
        resolucionReferencia: string;
    };
    setTeamChangeForm: React.Dispatch<React.SetStateAction<{
        tipo: string;
        cedulaObjetivo: string;
        rolPropuesto: string;
        motivo: string;
        resolucionReferencia: string;
    }>>;
    availableProfessors: any[];
    setAvailableProfessors: React.Dispatch<React.SetStateAction<any[]>>;
    availableStudents: any[];
    setAvailableStudents: React.Dispatch<React.SetStateAction<any[]>>;
    requestSearchQuery: string;
    setRequestSearchQuery: (val: string) => void;
    requestSearchResults: any[];
    isRequestSearching: boolean;
    showRequestSearchResults: boolean;
    setShowRequestSearchResults: (val: boolean) => void;
    canReviewTeamChanges: boolean;
    isHistoryExpanded: boolean;
    setIsHistoryExpanded: (val: boolean) => void;
    isChangeRequestsExpanded: boolean;
    setIsChangeRequestsExpanded: (val: boolean) => void;
    modalidad?: 'INDIVIDUAL' | 'EQUIPO' | 'GRUPO';
    onSelectModalidad?: (val: 'INDIVIDUAL' | 'EQUIPO' | 'GRUPO') => void;
    onToggleTieneGrupo: (val: boolean) => void;
    onSetGrupoInvestigacion: (val: string) => void;
    onSaveTeam: () => void;
    onCreateTeamChangeRequest: () => void;
    onReviewTeamChangeRequest: (requestUuid: string, almacenar: boolean) => void;
    onOpenTransferModal: (member: any) => void;
    onUpdateMember: (cedula: string, field: string, value: any) => void;
    onRemoveMember: (cedula: string) => void;
    onAddMember?: (member: any) => void;
    onOpenGroupDetail: (groupUuid: string) => void;
}

export const TeamManagement: React.FC<TeamManagementProps> = ({
    currentProject,
    investigadores,
    tieneGrupo,
    grupoInvestigacion,
    approvedGroups,
    isSyncingGroupMembers,
    isSavingTeam,
    teamMessage,
    teamChangeRequests,
    isLoadingTeamChangeRequests,
    isSubmittingTeamChangeRequest,
    teamChangeForm,
    setTeamChangeForm,
    availableProfessors,
    setAvailableProfessors,
    availableStudents,
    setAvailableStudents,
    requestSearchQuery,
    setRequestSearchQuery,
    requestSearchResults,
    isRequestSearching,
    showRequestSearchResults,
    setShowRequestSearchResults,
    canReviewTeamChanges,
    isHistoryExpanded,
    setIsHistoryExpanded,
    isChangeRequestsExpanded,
    setIsChangeRequestsExpanded,
    modalidad: propModalidad,
    onSelectModalidad,
    onToggleTieneGrupo,
    onSetGrupoInvestigacion,
    onSaveTeam,
    onCreateTeamChangeRequest,
    onReviewTeamChangeRequest,
    onOpenTransferModal,
    onUpdateMember,
    onRemoveMember,
    onAddMember,
    onOpenGroupDetail
}) => {
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);

    const activeModalidad: 'INDIVIDUAL' | 'EQUIPO' | 'GRUPO' = propModalidad ?? (tieneGrupo ? 'GRUPO' : (investigadores.filter((m: any) => m.activo !== false).length > 1 ? 'EQUIPO' : 'INDIVIDUAL'));

    const handleSwitchModalidad = (target: 'INDIVIDUAL' | 'EQUIPO' | 'GRUPO') => {
        if (onSelectModalidad) {
            onSelectModalidad(target);
        } else {
            onToggleTieneGrupo(target === 'GRUPO');
        }
    };

    const hasActiveDirector = useMemo(() => {
        return (investigadores || []).some((inv: any) => {
            const r = inv.rol || inv.Rol || '';
            return r.toLowerCase().includes('director') || inv.esDirector === true || inv.EsDirector === true;
        });
    }, [investigadores]);

    const existingCedulas = useMemo(() => {
        return investigadores
            .map((i: any) => (i.cedula || i.Cedula || '').trim())
            .filter(Boolean);
    }, [investigadores]);

    const handleAddMemberFromSearch = (member: SelectedMemberResult) => {
        if (!member) return;
        const cedula = (member.cedula || '').trim();
        if (!cedula) return;

        const isStudent = member.tipo === 'ESTUDIANTE';
        let defaultRole = member.rol || (isStudent ? 'Semillerista' : 'Co-Investigador');
        if (hasActiveDirector && defaultRole.toLowerCase().includes('director')) {
            defaultRole = 'Co-Investigador';
        }
        const defaultNivel = isStudent ? 'Pregrado' : 'Tercer Nivel';

        const cupoLibre = Math.max(0, Number(member.horas_investigacion ?? 0) - Number(member.horas_asignadas ?? 0));
        const newInvestigador = {
            nombre: formatNombre(member.nombre_completo),
            cedula: cedula,
            email: member.email || '',
            telefono: member.telefono || '',
            nivelAcademico: defaultNivel,
            rol: defaultRole,
            horasSemanales: isStudent ? 0 : cupoLibre,
            horasDisponibles: member.horas_investigacion ?? 0,
            horasAsignadas: member.horas_asignadas ?? 0,
            carrera: member.carrera || '',
            carrerasDisponibles: member.carrera || '',
            activo: true,
            esDirector: false
        };

        if (onAddMember) {
            onAddMember(newInvestigador);
        }
        setIsAddModalOpen(false);
    };

    return (
        <div className="bento-card static p-6 flex flex-col justify-between group">
            <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                    <Users size={16} className="text-text-dim group-hover:text-text-main transition-colors" />
                    <h3 className="text-xs font-semibold tracking-widest text-text-main uppercase opacity-90">
                        {activeModalidad === 'GRUPO' 
                            ? 'Equipo Adscrito a Grupo Institucional' 
                            : (activeModalidad === 'INDIVIDUAL' ? 'Investigación Individual (Unipersonal)' : 'Equipo de Investigación del Proyecto')}
                    </h3>
                </div>
                <p className="text-xs text-text-dim font-normal leading-relaxed">
                    {activeModalidad === 'GRUPO' 
                        ? 'Gestión del talento humano vinculado al grupo de investigación formal institucional' 
                        : (activeModalidad === 'INDIVIDUAL' 
                            ? 'Gestión del docente director a cargo de la investigación unipersonal' 
                            : 'Gestión ágil de docentes investigadores, semilleristas y colaboradores del proyecto')}
                </p>
            </div>

            <div className="mt-6 space-y-4">
                {/* Selector de Modalidad de Proyecto (INDIVIDUAL | EQUIPO | GRUPO FORMAL) */}
                <div className="space-y-2">
                    <div className="flex bg-surface-hover/80 p-1 rounded-lg border border-border-thin gap-1">
                        <button
                            type="button"
                            disabled={currentProject.puedeEditar === false}
                            onClick={() => handleSwitchModalidad('INDIVIDUAL')}
                            className={`flex-1 py-2 px-2.5 rounded-md text-[10px] font-semibold tracking-wider transition-all duration-200 flex items-center justify-center gap-1.5 ${currentProject.puedeEditar === false ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${activeModalidad === 'INDIVIDUAL' ? 'bg-bg-deep text-text-main shadow-xs border border-border-thin font-bold' : 'text-text-dim hover:text-text-main hover:bg-surface-hover'}`}
                        >
                            <User size={12} className={activeModalidad === 'INDIVIDUAL' ? 'text-brand' : 'opacity-70'} />
                            <span>Individual</span>
                        </button>
                        <button
                            type="button"
                            disabled={currentProject.puedeEditar === false}
                            onClick={() => handleSwitchModalidad('EQUIPO')}
                            className={`flex-1 py-2 px-2.5 rounded-md text-[10px] font-semibold tracking-wider transition-all duration-200 flex items-center justify-center gap-1.5 ${currentProject.puedeEditar === false ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${activeModalidad === 'EQUIPO' ? 'bg-bg-deep text-text-main shadow-xs border border-border-thin font-bold' : 'text-text-dim hover:text-text-main hover:bg-surface-hover'}`}
                        >
                            <Users size={12} className={activeModalidad === 'EQUIPO' ? 'text-brand' : 'opacity-70'} />
                            <span>Equipo de Proyecto</span>
                        </button>
                        <button
                            type="button"
                            disabled={currentProject.puedeEditar === false}
                            onClick={() => handleSwitchModalidad('GRUPO')}
                            className={`flex-1 py-2 px-2.5 rounded-md text-[10px] font-semibold tracking-wider transition-all duration-200 flex items-center justify-center gap-1.5 ${currentProject.puedeEditar === false ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${activeModalidad === 'GRUPO' ? 'bg-bg-deep text-text-main shadow-xs border border-border-thin font-bold' : 'text-text-dim hover:text-text-main hover:bg-surface-hover'}`}
                        >
                            <Layers size={12} className={activeModalidad === 'GRUPO' ? 'text-brand' : 'opacity-70'} />
                            <span>Grupo Formal</span>
                        </button>
                    </div>

                    {/* Explicación contextual de la modalidad activa */}
                    <div className="px-3 py-2 rounded-lg bg-surface-hover/40 border border-border-thin/50 flex items-center gap-2 text-[11px] text-text-dim">
                        <Info size={13} className="text-brand shrink-0" />
                        <span>
                            {activeModalidad === 'INDIVIDUAL' && 'Modalidad Unipersonal: Proyecto liderado exclusivamente por 1 Director de Proyecto. No requiere co-investigadores ni semilleristas.'}
                            {activeModalidad === 'EQUIPO' && 'Equipo Multidisciplinario: 1 Director de Proyecto al frente de un equipo libre de docentes co-investigadores y semilleristas.'}
                            {activeModalidad === 'GRUPO' && 'Modalidad Asociativa: Adscrito a un Grupo de Investigación formal aprobado. La nómina base procede de los miembros del grupo.'}
                        </span>
                    </div>
                </div>

                {/* Selector de Grupo de Investigación Adscrito */}
                {activeModalidad === 'GRUPO' && (
                    <div className="space-y-1.5 animate-fade-in">
                        <div className="flex items-center justify-between">
                            <label className="text-[10px] font-semibold text-text-dim uppercase tracking-wider block">Grupo de Investigación Adscrito</label>
                            {grupoInvestigacion && (
                                (() => {
                                    const selectedGroupObj = approvedGroups.find(g => g.uuid === grupoInvestigacion);
                                    return selectedGroupObj?.uuid ? (
                                        <button
                                            type="button"
                                            onClick={() => onOpenGroupDetail(selectedGroupObj.uuid)}
                                            className="text-[9px] text-brand hover:text-brand-light font-bold flex items-center gap-0.5 hover:underline"
                                            title="Ver Ficha del Grupo"
                                        >
                                            <span>Ficha del Grupo</span>
                                            <ExternalLink size={10} />
                                        </button>
                                    ) : null;
                                })()
                            )}
                        </div>
                        <div className="flex gap-2 items-center">
                            <div className="flex-1 min-w-0">
                                <GeistSelect<string>
                                    value={grupoInvestigacion}
                                    disabled={currentProject.puedeEditar === false || isSyncingGroupMembers}
                                    onChange={(val) => onSetGrupoInvestigacion(val)}
                                    placeholder="-- Seleccione Grupo Aprobado --"
                                    className="!py-2 !rounded-lg !text-xs"
                                >
                                    <option value="">-- Seleccione Grupo Aprobado --</option>
                                    {approvedGroups.map((g: any) => (
                                        <option key={g.id_grupo || g.idGrupo} value={g.uuid}>
                                            {g.nombre} {g.siglas ? `(${g.siglas})` : ''}
                                        </option>
                                    ))}
                                </GeistSelect>
                            </div>
                            {isSyncingGroupMembers && (
                                <RefreshCw size={14} className="animate-spin text-brand shrink-0" />
                            )}
                        </div>
                    </div>
                )}

                {/* Modo Solo Lectura Banner */}
                {currentProject.puedeEditar === false && !currentProject.puedeSolicitarCambioEquipo && (
                    <div className="callout-vercel callout-vercel-warning animate-fade-in mb-4 w-full">
                        <ShieldBanner />
                    </div>
                )}

                {/* Lista de Integrantes */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <label className="text-[10px] font-semibold text-text-dim uppercase tracking-wider block">
                                {activeModalidad === 'GRUPO' 
                                    ? 'Integrantes Activos del Grupo' 
                                    : (activeModalidad === 'INDIVIDUAL' ? 'Investigador Principal' : 'Integrantes del Equipo')} ({investigadores.filter((m: any) => m.activo !== false).length})
                            </label>
                            {activeModalidad === 'INDIVIDUAL' && (
                                <span className="badge-vercel badge-vercel-neutral !text-[9px] !py-0.5 !px-1.5 font-medium">
                                    Unipersonal
                                </span>
                            )}
                        </div>
                        {currentProject.puedeEditar !== false && activeModalidad !== 'GRUPO' && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (activeModalidad === 'INDIVIDUAL') {
                                        handleSwitchModalidad('EQUIPO');
                                    }
                                    setIsAddModalOpen(true);
                                }}
                                className="btn-vercel-primary !py-1 !px-2.5 !text-[10px] flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                                title={activeModalidad === 'INDIVIDUAL' ? "Convertir a Equipo y Añadir Integrante" : "Añadir Docente o Estudiante al Equipo"}
                            >
                                <UserPlus size={12} />
                                <span>{activeModalidad === 'INDIVIDUAL' ? 'Convertir a Equipo y Añadir' : 'Añadir Integrante'}</span>
                            </button>
                        )}
                    </div>

                    {investigadores.filter((member: any) => member.activo !== false).length === 0 ? (
                        <div className="p-6 rounded-xl border border-dashed border-border-thin text-center text-[10px] text-text-dim uppercase tracking-wider font-mono">
                            {tieneGrupo ? 'Sin investigadores activos' : 'Sin integrantes registrados en el equipo'}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {investigadores.filter((member: any) => member.activo !== false).map((member: any, idx: number) => {
                                const isDirector = member.rol?.toLowerCase().includes('director') || member.esDirector === true || member.EsDirector === true;
                                
                                // Normalized variables to support both camelCase and snake_case API data
                                const nivelAcademico = member.nivelAcademico ?? member.nivel_academico ?? 'Tercer Nivel';
                                const horasSemanales = member.horasSemanales ?? member.horas_semanales ?? null;
                                const horasDisponibles = member.horasDisponibles ?? member.horas_disponibles;
                                const horasAsignadas = member.horasAsignadas ?? member.horas_asignadas ?? 0;

                                const isEstudiante = member.rol?.toLowerCase().includes('estudiante') || nivelAcademico === 'Pregrado';

                                return (
                                    <div
                                        key={member.cedula || idx}
                                        className="p-4 rounded-xl bg-bg-deep border border-border-thin hover:border-border-hover hover:bg-surface-hover/20 transition-all flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-4"
                                    >
                                        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                                            <div className={`w-9 h-9 shrink-0 flex items-center justify-center text-xs font-bold transition-colors ${isDirector
                                                ? 'text-brand'
                                                : isEstudiante
                                                    ? 'text-success'
                                                    : 'text-text-main'
                                                }`}>
                                                {member.nombre ? member.nombre.substring(0, 2).toUpperCase() : 'IN'}
                                            </div>
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-xs font-semibold text-text-main truncate">{formatNombre(member.nombre)}</span>
                                                    <span className={`text-[10px] font-bold uppercase tracking-wider ${isDirector
                                                        ? 'text-violet-400'
                                                        : isEstudiante
                                                            ? 'text-success'
                                                            : 'text-brand-light'
                                                        }`}>
                                                        {member.rol}
                                                    </span>
                                                    {isDirector && currentProject.puedeEditar !== false && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onOpenTransferModal(member)}
                                                            className="btn-vercel-secondary !py-0.5 !px-2 !text-[9px] !h-auto flex items-center gap-1 transition-all"
                                                            title="Transferir Dirección formalmente"
                                                        >
                                                            <RefreshCw size={8} /> Relevo
                                                        </button>
                                                    )}
                                                </div>
                                                <div className="text-[10px] text-text-dim flex flex-wrap items-center gap-x-2 gap-y-1">
                                                    {(() => {
                                                        const rawCareers = member.carrerasDisponibles || member.carrera || '';
                                                        const cleanOptions = rawCareers.split(',')
                                                            .map((s: string) => s.trim())
                                                            .filter((s: string) => s.length > 0 && s !== 'Docente' && s !== 'Estudiante');
                                                        
                                                        if (cleanOptions.length > 1) {
                                                            const isAlreadySelected = cleanOptions.includes(member.carrera);
                                                            const currentValue = isAlreadySelected ? member.carrera : '';
                                                            
                                                            return (
                                                                <div className="flex items-center gap-2 mt-1">
                                                                    <div className="flex flex-col gap-0.5">
                                                                        <span className="text-[8px] font-bold text-warning uppercase tracking-wider flex items-center gap-1 animate-pulse">
                                                                            <AlertTriangle className="w-2.5 h-2.5 shrink-0 text-amber-500" /> Elegir Carrera de Asociación
                                                                        </span>
                                                                        <div className="w-[220px]">
                                                                            <GeistSelect<string>
                                                                                value={currentValue}
                                                                                onChange={(val) => onUpdateMember(member.cedula, 'carrera', val)}
                                                                                placeholder="Seleccione una carrera..."
                                                                                className="!py-1 !px-2 !text-[9px] !rounded border-warning/40"
                                                                            >
                                                                                <option value="">Seleccione una carrera...</option>
                                                                                {cleanOptions.map((opt: string) => (
                                                                                    <option key={opt} value={opt}>{opt}</option>
                                                                                ))}
                                                                            </GeistSelect>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            );
                                                        }
                                                        
                                                        return member.carrera ? (
                                                            <span className="text-[10px] text-brand-light font-semibold truncate max-w-[200px]" title={member.carrera}>
                                                                {member.carrera}
                                                            </span>
                                                        ) : null;
                                                    })()}
                                                    <span className="font-mono">C.I. {member.cedula || 'N/A'}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-col 2xl:flex-row 2xl:items-center gap-4 w-full 2xl:w-auto 2xl:justify-end">
                                            {horasDisponibles !== undefined && horasDisponibles !== null && (
                                                <div className={`text-[10px] flex items-center gap-1 w-full sm:w-auto shrink-0 ${(horasSemanales || 0) > (horasDisponibles - (horasAsignadas || 0))
                                                    ? 'text-error animate-pulse font-bold'
                                                    : 'text-text-dim font-medium'
                                                    }`}>
                                                    <AlertCircle size={11} className="shrink-0" />
                                                    <span>
                                                        {(horasSemanales || 0) > (horasDisponibles - (horasAsignadas || 0))
                                                            ? `Excede límite! (Máx disp: ${Math.max(0, horasDisponibles - (horasAsignadas || 0))}h)`
                                                            : `Disp: ${horasDisponibles - (horasAsignadas || 0)}h / ${horasDisponibles}h`
                                                        }
                                                    </span>
                                                </div>
                                            )}

                                            <div className="flex flex-col md:flex-row md:items-end gap-3 w-full 2xl:w-auto">
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full 2xl:w-auto">
                                                    <div className="flex flex-col gap-1 w-full 2xl:w-36 min-w-0">
                                                        <span className="text-[9px] font-bold text-text-dim uppercase tracking-wider">Rol</span>
                                                        <GeistSelect<string>
                                                            value={normalizeRole(member.rol)}
                                                            disabled={currentProject.puedeEditar === false || tieneGrupo}
                                                            onChange={(val) => onUpdateMember(member.cedula, 'rol', val)}
                                                            className="!py-2 !rounded-lg !text-xs"
                                                        >
                                                            {isEstudiante ? (
                                                                <option value="Semillerista">Semillerista</option>
                                                            ) : (
                                                                <>
                                                                    <option value="Director de Proyecto">Director de Proyecto</option>
                                                                    <option value="Co-Investigador">Co-Investigador</option>
                                                                </>
                                                            )}
                                                        </GeistSelect>
                                                    </div>

                                                    <div className="flex flex-col gap-1 w-full 2xl:w-36 min-w-0">
                                                        <span className="text-[9px] font-bold text-text-dim uppercase tracking-wider">Nivel</span>
                                                        <GeistSelect<string>
                                                            value={nivelAcademico}
                                                            disabled={currentProject.puedeEditar === false || tieneGrupo}
                                                            onChange={(val) => onUpdateMember(member.cedula, 'nivelAcademico', val)}
                                                            className="!py-2 !rounded-lg !text-xs"
                                                        >
                                                            <option value="Tercer Nivel">Tercer Nivel</option>
                                                            <option value="Cuarto Nivel (Maestría)">Maestría</option>
                                                            <option value="Cuarto Nivel (PhD)">PhD</option>
                                                            <option value="Pregrado">Pregrado</option>
                                                        </GeistSelect>
                                                    </div>

                                                    <div className="flex flex-col gap-1 w-full 2xl:w-20 min-w-0">
                                                        <span className="text-[9px] font-bold text-text-dim uppercase tracking-wider">Horas</span>
                                                        <input
                                                            type="number"
                                                            value={horasSemanales ?? ''}
                                                            disabled={currentProject.puedeEditar === false}
                                                            onFocus={(e) => e.target.select()}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                onUpdateMember(member.cedula, 'horasSemanales', val === '' ? '' : (isNaN(parseFloat(val)) ? '' : parseFloat(val)));
                                                            }}
                                                            onBlur={(e) => {
                                                                const val = e.target.value;
                                                                if (val === '' || isNaN(parseFloat(val))) {
                                                                    onUpdateMember(member.cedula, 'horasSemanales', 0);
                                                                }
                                                            }}
                                                            placeholder="0"
                                                            min="0"
                                                            max="40"
                                                            className="bg-surface border border-border-thin rounded-lg p-2 text-xs text-text-main outline-none focus:border-text-main transition-all w-full max-w-full min-w-0 disabled:opacity-60 disabled:cursor-not-allowed"
                                                        />
                                                    </div>
                                                </div>

                                                {currentProject.puedeEditar !== false && activeModalidad !== 'GRUPO' && (
                                                    <button
                                                        type="button"
                                                        disabled={activeModalidad === 'INDIVIDUAL'}
                                                        onClick={() => onRemoveMember(member.cedula)}
                                                        className={`p-2 rounded-lg transition-all self-end md:self-end md:mb-[3px] shrink-0 ${activeModalidad === 'INDIVIDUAL' ? 'opacity-25 cursor-not-allowed text-text-dim' : 'text-text-dim hover:text-error hover:bg-error/10 border border-transparent hover:border-error/20 cursor-pointer'}`}
                                                        title={activeModalidad === 'INDIVIDUAL' ? "En modalidad Individual el Director es obligatorio. Use Relevo o cambie a Equipo." : "Remover Integrante"}
                                                    >
                                                        <Trash2 size={13} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Historial de Ex-Integrantes */}
                <TeamHistorySection
                    investigadores={investigadores}
                    tieneGrupo={tieneGrupo}
                    isHistoryExpanded={isHistoryExpanded}
                    setIsHistoryExpanded={setIsHistoryExpanded}
                />

                {/* Toast message display */}
                {teamMessage && (
                    <div className={`badge-vercel !rounded-md !p-3 !text-[11px] flex gap-2 items-center leading-relaxed animate-fade-in w-full ${teamMessage.type === 'success'
                        ? 'badge-vercel-success'
                        : 'badge-vercel-error'
                        }`}>
                        <CheckSquare size={14} className="shrink-0" />
                        <span className="font-medium">{teamMessage.text}</span>
                    </div>
                )}

                {/* Guardar equipo button */}
                {currentProject.puedeEditar !== false && (
                    <div className="flex justify-end pt-4">
                        <button
                            type="button"
                            disabled={isSavingTeam}
                            onClick={onSaveTeam}
                            className={`btn-vercel-primary !py-2.5 ${isSavingTeam ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                            {isSavingTeam ? (
                                <>
                                    <div className="animate-spin h-3 w-3 border-2 border-t-transparent border-text-dim rounded-full"></div>
                                    <span>Guardando...</span>
                                </>
                            ) : (
                                <>
                                    <UserPlus size={12} />
                                    <span>{tieneGrupo ? 'Guardar Equipo' : 'Guardar Cambios'}</span>
                                </>
                            )}
                        </button>
                    </div>
                )}

                <TeamChangeRequestsPanel
                    currentProject={currentProject}
                    tieneGrupo={tieneGrupo}
                    investigadores={investigadores}
                    approvedGroups={approvedGroups}
                    hasActiveDirector={hasActiveDirector}
                    teamChangeRequests={teamChangeRequests}
                    isLoadingTeamChangeRequests={isLoadingTeamChangeRequests}
                    isSubmittingTeamChangeRequest={isSubmittingTeamChangeRequest}
                    teamChangeForm={teamChangeForm}
                    setTeamChangeForm={setTeamChangeForm}
                    availableProfessors={availableProfessors}
                    setAvailableProfessors={setAvailableProfessors}
                    availableStudents={availableStudents}
                    setAvailableStudents={setAvailableStudents}
                    requestSearchQuery={requestSearchQuery}
                    setRequestSearchQuery={setRequestSearchQuery}
                    requestSearchResults={requestSearchResults}
                    isRequestSearching={isRequestSearching}
                    showRequestSearchResults={showRequestSearchResults}
                    setShowRequestSearchResults={setShowRequestSearchResults}
                    canReviewTeamChanges={canReviewTeamChanges}
                    isChangeRequestsExpanded={isChangeRequestsExpanded}
                    setIsChangeRequestsExpanded={setIsChangeRequestsExpanded}
                    onCreateTeamChangeRequest={onCreateTeamChangeRequest}
                    onReviewTeamChangeRequest={onReviewTeamChangeRequest}
                />
            </div>

            <AddTeamMemberDrawer
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                onAddMember={handleAddMemberFromSearch}
                existingCedulas={existingCedulas}
                hasActiveDirector={hasActiveDirector}
            />
        </div>
    );
};

const ShieldBanner = () => {
    return (
        <>
            <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-warning mt-0.5 shrink-0"
            >
                <path d="M20 13c0 5-3.5 7.5-7.66 9.7a1 1 0 0 1-.68 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 .76-.97l8-2a1 1 0 0 1 .48 0l8 2A1 1 0 0 1 20 6z" />
            </svg>
            <div>
                <p className="callout-vercel-title">Modo solo lectura</p>
                <p className="callout-vercel-body">No tienes permisos para modificar el equipo de investigadores o transferir la dirección del proyecto.</p>
            </div>
        </>
    );
};

export default TeamManagement;

