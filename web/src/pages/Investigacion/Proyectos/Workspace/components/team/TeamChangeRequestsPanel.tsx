import React, { useMemo, useCallback } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { GeistSelect } from '../../../../../../components/Common/GeistSelect';
import { formatNombre } from '../../../../../../utils/textFormat';
import { useFormDraft, DraftBanner } from '../../../../../../core/drafts';

interface TeamChangeFormState {
    tipo: string;
    cedulaObjetivo: string;
    rolPropuesto: string;
    motivo: string;
    resolucionReferencia: string;
}

interface TeamChangeRequestsPanelProps {
    currentProject: {
        puedeEditar: boolean;
        puedeSolicitarCambioEquipo: boolean;
        uuid: string;
    };
    tieneGrupo: boolean;
    investigadores: any[];
    approvedGroups: any[];
    hasActiveDirector: boolean;
    teamChangeRequests: any[];
    isLoadingTeamChangeRequests: boolean;
    isSubmittingTeamChangeRequest: boolean;
    teamChangeForm: TeamChangeFormState;
    setTeamChangeForm: React.Dispatch<React.SetStateAction<TeamChangeFormState>>;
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
    isChangeRequestsExpanded: boolean;
    setIsChangeRequestsExpanded: (val: boolean) => void;
    onCreateTeamChangeRequest: () => void;
    onReviewTeamChangeRequest: (requestUuid: string, aprobar: boolean) => void;
}

export const TeamChangeRequestsPanel: React.FC<TeamChangeRequestsPanelProps> = ({
    currentProject,
    tieneGrupo,
    investigadores,
    approvedGroups,
    hasActiveDirector,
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
    isChangeRequestsExpanded,
    setIsChangeRequestsExpanded,
    onCreateTeamChangeRequest,
    onReviewTeamChangeRequest,
}) => {
    const teamChangeBaseline = useMemo(
        () => ({
            tipo: tieneGrupo ? 'CAMBIO_DIRECTOR' : 'ALTA',
            cedulaObjetivo: '',
            rolPropuesto: 'Co-Investigador',
            motivo: '',
            resolucionReferencia: '',
        }),
        [tieneGrupo]
    );

    const teamChangeDraft = useFormDraft({
        draftId: currentProject?.uuid ? `project:team-change:${currentProject.uuid}` : null,
        data: teamChangeForm,
        baseline: teamChangeBaseline,
        enabled: Boolean(currentProject?.puedeSolicitarCambioEquipo && currentProject?.uuid),
        mode: 'prompt',
        actionType: 'new',
        entityId: currentProject?.uuid,
        isDirty: d => d.motivo.trim() !== '' || d.cedulaObjetivo.trim() !== '' || d.resolucionReferencia.trim() !== '',
        getLabel: () => 'Solicitud de cambio de equipo',
        onRestore: useCallback(
            (r: TeamChangeFormState) => {
                setTeamChangeForm({
                    tipo: r.tipo || (tieneGrupo ? 'CAMBIO_DIRECTOR' : 'ALTA'),
                    cedulaObjetivo: r.cedulaObjetivo || '',
                    rolPropuesto: r.rolPropuesto || 'Co-Investigador',
                    motivo: r.motivo || '',
                    resolucionReferencia: r.resolucionReferencia || '',
                });
            },
            [setTeamChangeForm, tieneGrupo]
        ),
        onReset: useCallback(() => {
            setTeamChangeForm(teamChangeBaseline);
        }, [setTeamChangeForm, teamChangeBaseline]),
    });

    if (!(tieneGrupo || currentProject.puedeSolicitarCambioEquipo || teamChangeRequests.length > 0)) {
        return null;
    }

    const isStudentRole = ['Semillerista', 'SEMILLERISTA'].includes(teamChangeForm.rolPropuesto);
    const suggestedUsers =
        teamChangeForm.tipo === 'CAMBIO_DIRECTOR' || !isStudentRole ? availableProfessors : availableStudents;

    return (
        <div className="border border-border-thin rounded-md p-3 bg-bg-deep/50 transition-all duration-300">
            <button
                type="button"
                onClick={() => setIsChangeRequestsExpanded(!isChangeRequestsExpanded)}
                className="w-full flex items-center justify-between outline-none group/btn text-left"
            >
                <div className="flex items-center gap-2">
                    <h4 className="text-[10px] font-semibold uppercase tracking-wider text-text-main group-hover/btn:text-brand transition-colors">
                        Solicitudes Formales de Cambio
                    </h4>
                    <span className="text-[9px] text-text-dim">Con registro y revisión</span>
                </div>
                <div className="text-text-dim group-hover/btn:text-text-main transition-colors flex items-center gap-1.5">
                    {teamChangeRequests.length > 0 && !isChangeRequestsExpanded && (
                        <span className="badge-vercel badge-vercel-info text-[8px] font-bold px-1.5 py-0.5" title="Solicitudes registradas">
                            {teamChangeRequests.length}
                        </span>
                    )}
                    {isChangeRequestsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </div>
            </button>

            {isChangeRequestsExpanded && (
                <div className="space-y-3 mt-3 animate-fade-in">
                    {currentProject.puedeSolicitarCambioEquipo && (
                        <div className="space-y-4 animate-fade-in">
                            <DraftBanner draft={teamChangeDraft} variant="inline" contextText="de la solicitud de cambio" />
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[10px] font-semibold text-text-dim uppercase tracking-wider">Tipo de Solicitud</span>
                                    <GeistSelect<string>
                                        value={teamChangeForm.tipo}
                                        onChange={val => {
                                            setTeamChangeForm(prev => ({ ...prev, tipo: val, cedulaObjetivo: '' }));
                                            setRequestSearchQuery('');
                                        }}
                                        className="!py-2 !rounded-md !text-xs"
                                    >
                                        {!tieneGrupo && <option value="ALTA">Alta de personal</option>}
                                        {!tieneGrupo && <option value="BAJA">Baja de personal</option>}
                                        <option value="CAMBIO_DIRECTOR">Cambio de director</option>
                                        <option value="CAMBIO_GRUPO">Cambio de grupo de investigación</option>
                                    </GeistSelect>
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="team-change-resolucion" className="text-[10px] font-semibold text-text-dim uppercase tracking-wider">Referencia Acta / Memo (Opcional)</label>
                                    <input
                                        id="team-change-resolucion"
                                        type="text"
                                        value={teamChangeForm.resolucionReferencia}
                                        onChange={e => setTeamChangeForm(prev => ({ ...prev, resolucionReferencia: e.target.value }))}
                                        placeholder="Ej. ACTA-INV-2026-004"
                                        className="w-full bg-surface border border-border-thin rounded-md px-3 py-2 text-xs text-text-main placeholder-text-muted outline-none focus:border-text-main focus:ring-1 focus:ring-text-main transition-all font-sans"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                                {teamChangeForm.tipo === 'ALTA' && !tieneGrupo && (
                                    <div className="flex flex-col gap-1.5">
                                        <span className="text-[10px] font-semibold text-text-dim uppercase tracking-wider">Rol Propuesto</span>
                                        <GeistSelect<string>
                                            value={teamChangeForm.rolPropuesto}
                                            onChange={val => {
                                                setTeamChangeForm(prev => ({ ...prev, rolPropuesto: val, cedulaObjetivo: '' }));
                                                setRequestSearchQuery('');
                                            }}
                                            className="!py-2 !rounded-md !text-xs"
                                        >
                                            <option value="Director de Proyecto" disabled={hasActiveDirector}>
                                                {hasActiveDirector ? 'Director de Proyecto (Usar relevo de Director)' : 'Director de Proyecto'}
                                            </option>
                                            <option value="Co-Investigador">Co-Investigador</option>
                                            <option value="Semillerista">Semillerista</option>
                                        </GeistSelect>
                                    </div>
                                )}

                                <div className={`flex flex-col gap-1.5 ${teamChangeForm.tipo === 'ALTA' && !tieneGrupo ? '' : 'md:col-span-2'}`}>
                                    <span className="text-[10px] font-semibold text-text-dim uppercase tracking-wider">
                                        {teamChangeForm.tipo === 'ALTA' && 'Personal a Vincular'}
                                        {teamChangeForm.tipo === 'BAJA' && 'Personal a dar de Baja'}
                                        {teamChangeForm.tipo === 'CAMBIO_DIRECTOR' && 'Nuevo Director Propuesto'}
                                        {teamChangeForm.tipo === 'CAMBIO_GRUPO' && 'Grupo de Investigación Destino'}
                                    </span>

                                    {teamChangeForm.tipo === 'CAMBIO_GRUPO' ? (
                                        <GeistSelect<string>
                                            value={teamChangeForm.cedulaObjetivo}
                                            onChange={val => setTeamChangeForm(prev => ({ ...prev, cedulaObjetivo: val }))}
                                            placeholder="-- Seleccione Grupo Destino --"
                                            className="!py-2 !rounded-md !text-xs"
                                        >
                                            <option value="">-- Seleccione Grupo Destino --</option>
                                            {approvedGroups.map((g: any) => (
                                                <option key={g.uuid} value={g.uuid}>
                                                    {g.nombre} {g.siglas ? `(${g.siglas})` : ''}
                                                </option>
                                            ))}
                                        </GeistSelect>
                                    ) : teamChangeForm.tipo === 'BAJA' ? (
                                        <GeistSelect<string>
                                            value={teamChangeForm.cedulaObjetivo}
                                            onChange={val => setTeamChangeForm(prev => ({ ...prev, cedulaObjetivo: val }))}
                                            placeholder="-- Seleccione Personal --"
                                            className="!py-2 !rounded-md !text-xs"
                                        >
                                            <option value="">-- Seleccione Personal --</option>
                                            {investigadores
                                                .filter((m: any) => m.activo !== false)
                                                .map((m: any) => (
                                                    <option key={m.cedula} value={m.cedula}>
                                                        {formatNombre(m.nombre)} ({m.cedula}) - {m.rol}
                                                    </option>
                                                ))}
                                        </GeistSelect>
                                    ) : (
                                        <div className="w-full relative">
                                            {teamChangeForm.cedulaObjetivo ? (
                                                (() => {
                                                    const selectedUserObj = [...availableProfessors, ...availableStudents, ...requestSearchResults].find(
                                                        u => u.cedula === teamChangeForm.cedulaObjetivo
                                                    );
                                                    return (
                                                        <div className="border border-border-thin bg-surface rounded-md px-3 py-2 flex items-center justify-between animate-fade-in">
                                                            <div className="flex items-center gap-2.5">
                                                                <div className="h-7 w-7 rounded-full bg-text-main/10 border border-text-main/10 flex items-center justify-center font-bold text-[10px] text-text-main">
                                                                    {selectedUserObj?.nombre?.substring(0, 2).toUpperCase() || 'CI'}
                                                                </div>
                                                                <div>
                                                                    <p className="text-xs font-semibold text-text-main leading-tight">
                                                                        {selectedUserObj ? formatNombre(selectedUserObj.nombre) : 'Usuario Seleccionado'}
                                                                    </p>
                                                                    <p className="text-[9px] text-text-dim font-mono leading-none mt-0.5">
                                                                        C.I. {teamChangeForm.cedulaObjetivo}{' '}
                                                                        {selectedUserObj?.tipo ? `· ${selectedUserObj.tipo === 'profesor' ? 'Docente' : 'Estudiante'}` : ''}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setTeamChangeForm(prev => ({ ...prev, cedulaObjetivo: '' }));
                                                                    setRequestSearchQuery('');
                                                                }}
                                                                className="text-text-dim hover:text-brand hover:bg-surface-hover transition-all p-1 rounded-full"
                                                                title="Cambiar integrante"
                                                            >
                                                                <X size={12} />
                                                            </button>
                                                        </div>
                                                    );
                                                })()
                                            ) : (
                                                <div className="relative">
                                                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" />
                                                    <input
                                                        type="text"
                                                        value={requestSearchQuery}
                                                        onChange={e => setRequestSearchQuery(e.target.value)}
                                                        onFocus={() => setShowRequestSearchResults(true)}
                                                        placeholder="Buscar por nombre o cédula..."
                                                        className="w-full bg-surface border border-border-thin rounded-md pl-9 pr-8 py-2 text-xs text-text-main placeholder-text-muted outline-none focus:border-text-main focus:ring-1 focus:ring-text-main transition-all font-sans"
                                                    />
                                                    {isRequestSearching && (
                                                        <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                                            <div className="animate-spin h-3.5 w-3.5 border-2 border-brand border-t-transparent rounded-full" />
                                                        </div>
                                                    )}
                                                    {showRequestSearchResults && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                aria-label="Cerrar resultados de búsqueda"
                                                                className="fixed inset-0 z-20 w-full h-full border-0 bg-transparent cursor-default"
                                                                onClick={() => setShowRequestSearchResults(false)}
                                                            />
                                                            <div className="absolute left-0 right-0 top-full mt-1.5 popover-vercel z-30 custom-scrollbar">
                                                                {!requestSearchQuery.trim() || requestSearchQuery.length < 2 ? (
                                                                    <>
                                                                        <div className="popover-header-vercel">
                                                                            Sugerencias disponibles ({suggestedUsers.length})
                                                                        </div>
                                                                        {suggestedUsers.length === 0 ? (
                                                                            <div className="p-3 text-center text-[10px] text-text-dim font-mono">
                                                                                No hay personal disponible
                                                                            </div>
                                                                        ) : (
                                                                            suggestedUsers.map((su: any) => (
                                                                                <button
                                                                                    key={su.cedula}
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setTeamChangeForm(prev => ({ ...prev, cedulaObjetivo: su.cedula }));
                                                                                        setRequestSearchQuery(formatNombre(su.nombre));
                                                                                        setShowRequestSearchResults(false);
                                                                                    }}
                                                                                    className="popover-item-vercel transition-colors"
                                                                                >
                                                                                    <div>
                                                                                        <p className="font-medium text-text-main text-xs">{formatNombre(su.nombre)}</p>
                                                                                        <p className="text-text-dim font-mono text-[10px] mt-0.5">C.I. {su.cedula}</p>
                                                                                    </div>
                                                                                    <span className="badge-vercel text-[10px] font-medium px-2 py-0.5 badge-vercel-violet">
                                                                                        {su.tipo === 'profesor' ? 'Docente' : 'Estudiante'}
                                                                                    </span>
                                                                                </button>
                                                                            ))
                                                                        )}
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <div className="popover-header-vercel">Resultados de búsqueda</div>
                                                                        {requestSearchResults.length === 0 ? (
                                                                            <div className="p-3 text-center text-[10px] text-text-dim font-mono">
                                                                                Sin resultados
                                                                            </div>
                                                                        ) : (
                                                                            requestSearchResults.map((su: any) => (
                                                                                <button
                                                                                    key={su.cedula}
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setTeamChangeForm(prev => ({ ...prev, cedulaObjetivo: su.cedula }));
                                                                                        setRequestSearchQuery(formatNombre(su.nombre));
                                                                                        setShowRequestSearchResults(false);
                                                                                        if (su.tipo === 'profesor') {
                                                                                            if (!availableProfessors.some(p => p.cedula === su.cedula)) {
                                                                                                setAvailableProfessors(prev => [su, ...prev]);
                                                                                            }
                                                                                        } else if (!availableStudents.some(s => s.cedula === su.cedula)) {
                                                                                            setAvailableStudents(prev => [su, ...prev]);
                                                                                        }
                                                                                    }}
                                                                                    className="popover-item-vercel transition-colors"
                                                                                >
                                                                                    <div>
                                                                                        <p className="font-medium text-text-main text-xs">{formatNombre(su.nombre)}</p>
                                                                                        <p className="text-text-dim font-mono text-[10px] mt-0.5">C.I. {su.cedula}</p>
                                                                                    </div>
                                                                                    <span
                                                                                        className={`badge-vercel text-[10px] font-medium px-2 py-0.5 ${
                                                                                            su.tipo === 'profesor' ? 'badge-vercel-violet' : 'badge-vercel-success'
                                                                                        }`}
                                                                                    >
                                                                                        {su.tipo === 'profesor' ? 'Docente' : 'Estudiante'}
                                                                                    </span>
                                                                                </button>
                                                                            ))
                                                                        )}
                                                                    </>
                                                                )}
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="team-change-motivo" className="text-[10px] font-semibold text-text-dim uppercase tracking-wider">Motivo Formal del Cambio</label>
                                <textarea
                                    id="team-change-motivo"
                                    value={teamChangeForm.motivo}
                                    onChange={e => setTeamChangeForm(prev => ({ ...prev, motivo: e.target.value }))}
                                    placeholder="Describa detalladamente el motivo de esta solicitud..."
                                    className="w-full bg-surface border border-border-thin rounded-md px-3 py-2 text-xs text-text-main placeholder-text-muted outline-none focus:border-text-main focus:ring-1 focus:ring-text-main transition-all min-h-[64px] font-sans resize-y"
                                />
                            </div>

                            <div className="flex justify-end pt-2">
                                <button
                                    type="button"
                                    disabled={isSubmittingTeamChangeRequest}
                                    onClick={onCreateTeamChangeRequest}
                                    className="btn-vercel-primary !py-2 !px-4 text-xs font-semibold uppercase tracking-wider flex items-center gap-2 justify-center"
                                >
                                    {isSubmittingTeamChangeRequest ? 'Registrando...' : 'Registrar Solicitud'}
                                </button>
                            </div>
                        </div>
                    )}

                    {currentProject.puedeEditar === false && currentProject.puedeSolicitarCambioEquipo && (
                        <div className="badge-vercel badge-vercel-info !rounded-md !p-2.5 !text-[10px] !font-normal !leading-relaxed w-full">
                            El protocolo está en solo lectura, pero puedes registrar solicitudes formales de cambio. En proyectos de Grupo Formal, las altas/bajas de integrantes se gestionan exclusivamente en /grupos.
                        </div>
                    )}

                    <div className="space-y-2">
                        {isLoadingTeamChangeRequests ? (
                            <div className="text-[10px] text-text-dim uppercase tracking-wider">Cargando solicitudes...</div>
                        ) : teamChangeRequests.length === 0 ? (
                            <div className="text-[10px] text-text-dim uppercase tracking-wider">Sin solicitudes registradas</div>
                        ) : (
                            teamChangeRequests.map((req: any) => (
                                <div key={req.requestUuid} className="p-2 rounded border border-border-thin bg-surface">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] font-semibold text-text-main uppercase">
                                            {req.tipo} · {req.estado}
                                        </span>
                                        <span className="text-[9px] text-text-dim">
                                            {req.tipo === 'CAMBIO_GRUPO'
                                                ? approvedGroups.find((g: any) => g.uuid === req.cedulaObjetivo)?.siglas || 'Grupo'
                                                : req.cedulaObjetivo || 'N/A'}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-text-dim mt-1">{req.motivo}</p>
                                    {canReviewTeamChanges && req.estado === 'PENDIENTE' && (
                                        <div className="flex gap-2 mt-2">
                                            <button
                                                type="button"
                                                className="btn-vercel-secondary !py-1.5 !px-2 text-[10px]"
                                                onClick={() => onReviewTeamChangeRequest(req.requestUuid, true)}
                                            >
                                                Aprobar y Ejecutar
                                            </button>
                                            <button
                                                type="button"
                                                className="btn-vercel-outline !py-1.5 !px-2 text-[10px]"
                                                onClick={() => onReviewTeamChangeRequest(req.requestUuid, false)}
                                            >
                                                Rechazar
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
