import React from 'react';
import { CoWorkField } from '../../../../core/cowork/components/CoWorkField';
import type { CoWorkHandle } from '../../../../core/cowork/types';

interface OfficialBlockProps {
    cowork: CoWorkHandle;
    formData: Record<string, unknown>;
    onUpdate?: (field: string, value: unknown) => void;
    readOnly?: boolean;
}

const MODALIDADES = ['Presencial', 'Semipresencial', 'Virtual', 'Mixta'] as const;

export const StudentProfileOfficialBlock: React.FC<OfficialBlockProps> = ({
    cowork,
    formData,
    onUpdate,
    readOnly = false
}) => {
    const currentModalidad = String(formData.ModalidadParticipacion ?? formData.modalidad_participacion ?? 'Presencial');

    return (
        <div className="space-y-6 mt-6">
            {/* Complemento de Identificación del Proyecto */}
            <div className="p-5 bg-surface border border-border-thin rounded-2xl space-y-4">
                <h4 className="text-xs font-black uppercase tracking-widest text-text-main">
                    Datos Complementarios del Proyecto (Formato Oficial)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CoWorkField
                        name="CodigoProyecto"
                        cowork={cowork}
                        label="Código del Proyecto"
                        placeholder="[Colocar el código del proyecto]"
                        onValueChange={(v) => onUpdate?.('CodigoProyecto', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                    <CoWorkField
                        name="TipoInvestigacion"
                        cowork={cowork}
                        label="Tipo de Investigación"
                        placeholder="Básica / Aplicada / Desarrollo experimental"
                        onValueChange={(v) => onUpdate?.('TipoInvestigacion', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                </div>
                <CoWorkField
                    name="ParticipantesProyecto"
                    cowork={cowork}
                    label="Participantes del Proyecto"
                    placeholder="[Escribir el nombre completo de cada participante que se vincula al proyecto de investigación]"
                    onValueChange={(v) => onUpdate?.('ParticipantesProyecto', v)}
                    readOnly={readOnly}
                    className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-medium text-text-main outline-none focus:border-text-main"
                />
            </div>

            {/* Datos del Estudiante Participante */}
            <div className="p-5 bg-surface border border-border-thin rounded-2xl space-y-4">
                <h4 className="text-xs font-black uppercase tracking-widest text-text-main">
                    Datos del Estudiante Participante
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <CoWorkField
                        name="NivelSemestre"
                        cowork={cowork}
                        label="Nivel / Semestre"
                        placeholder="Ej: Tercero / Cuarto"
                        onValueChange={(v) => onUpdate?.('NivelSemestre', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                    <CoWorkField
                        name="Paralelo"
                        cowork={cowork}
                        label="Paralelo"
                        placeholder="Ej: A"
                        onValueChange={(v) => onUpdate?.('Paralelo', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                    <CoWorkField
                        name="CorreoInstitucional"
                        cowork={cowork}
                        label="Correo Institucional"
                        placeholder="estudiante@istpet.edu.ec"
                        onValueChange={(v) => onUpdate?.('CorreoInstitucional', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                    <CoWorkField
                        name="RolEstudiante"
                        cowork={cowork}
                        label="Rol dentro del Proyecto"
                        placeholder="Estudiante participante"
                        onValueChange={(v) => onUpdate?.('RolEstudiante', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                    <CoWorkField
                        name="FechaIncorporacion"
                        cowork={cowork}
                        label="Fecha de Incorporación al Proyecto"
                        placeholder="dd/mm/aaaa"
                        onValueChange={(v) => onUpdate?.('FechaIncorporacion', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                    <CoWorkField
                        name="ResponsableAcompanamiento"
                        cowork={cowork}
                        label="Responsable del Acompañamiento"
                        placeholder="Docente tutor / Director"
                        onValueChange={(v) => onUpdate?.('ResponsableAcompanamiento', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-main outline-none focus:border-text-main"
                    />
                </div>

                <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-wider text-text-dim block">
                        Modalidad de Participación
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {MODALIDADES.map((mod) => {
                            const isSelected = currentModalidad.toLowerCase() === mod.toLowerCase();
                            return (
                                <button
                                    key={mod}
                                    type="button"
                                    disabled={readOnly}
                                    onClick={() => onUpdate?.('ModalidadParticipacion', mod)}
                                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 ${
                                        isSelected
                                            ? 'bg-text-main text-bg-deep border-text-main'
                                            : 'bg-bg-deep text-text-main border-border-thin hover:border-text-main/50'
                                    }`}
                                >
                                    {mod}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

export const OutcomesAndProfileOfficialBlock: React.FC<OfficialBlockProps> = ({
    cowork,
    onUpdate,
    readOnly = false
}) => {
    return (
        <div className="space-y-6 mt-6">
            {/* Resultados de Aprendizaje a Lograr */}
            <div className="p-5 bg-surface border border-border-thin rounded-2xl space-y-4">
                <h4 className="text-xs font-black uppercase tracking-widest text-text-main">
                    Resultados de Aprendizaje a Lograr por el Estudiante en el Proyecto
                </h4>
                <div className="grid grid-cols-1 gap-4">
                    <CoWorkField
                        name="ResultadoProcedimental"
                        type="textarea"
                        cowork={cowork}
                        label="Resultado Procedimental"
                        placeholder="[Escribe un párrafo los resultados esperados.]"
                        onValueChange={(v) => onUpdate?.('ResultadoProcedimental', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs text-text-main outline-none focus:border-text-main min-h-[84px]"
                    />
                    <CoWorkField
                        name="ResultadoCognitivo"
                        type="textarea"
                        cowork={cowork}
                        label="Resultado Cognitivo"
                        placeholder="[Escribe un párrafo los resultados esperados.]"
                        onValueChange={(v) => onUpdate?.('ResultadoCognitivo', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs text-text-main outline-none focus:border-text-main min-h-[84px]"
                    />
                </div>
            </div>

            {/* Relación con el Perfil de Egreso */}
            <div className="p-5 bg-surface border border-border-thin rounded-2xl space-y-4">
                <h4 className="text-xs font-black uppercase tracking-widest text-text-main">
                    Relación del Plan de Aprendizaje con el Perfil de Egreso
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CoWorkField
                        name="PerfilCompetencias"
                        type="textarea"
                        cowork={cowork}
                        label="Competencias del perfil de egreso relacionadas con el proyecto"
                        placeholder="Describa las competencias del perfil de egreso..."
                        onValueChange={(v) => onUpdate?.('PerfilCompetencias', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs text-text-main outline-none focus:border-text-main min-h-[80px]"
                    />
                    <CoWorkField
                        name="PerfilConocimientos"
                        type="textarea"
                        cowork={cowork}
                        label="Conocimientos de la carrera que aplicará el estudiante"
                        placeholder="Describa los conocimientos de la carrera..."
                        onValueChange={(v) => onUpdate?.('PerfilConocimientos', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs text-text-main outline-none focus:border-text-main min-h-[80px]"
                    />
                    <CoWorkField
                        name="PerfilHabilidades"
                        type="textarea"
                        cowork={cowork}
                        label="Habilidades técnicas o investigativas que fortalecerá"
                        placeholder="Describa las habilidades técnicas o investigativas..."
                        onValueChange={(v) => onUpdate?.('PerfilHabilidades', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs text-text-main outline-none focus:border-text-main min-h-[80px]"
                    />
                    <CoWorkField
                        name="PerfilAporteFormativo"
                        type="textarea"
                        cowork={cowork}
                        label="Aporte formativo de la participación del estudiante"
                        placeholder="Describa el aporte formativo..."
                        onValueChange={(v) => onUpdate?.('PerfilAporteFormativo', v)}
                        readOnly={readOnly}
                        className="w-full bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs text-text-main outline-none focus:border-text-main min-h-[80px]"
                    />
                </div>
            </div>
        </div>
    );
};
