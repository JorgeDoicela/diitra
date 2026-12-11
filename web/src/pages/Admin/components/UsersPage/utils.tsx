import { formatCarrera as formatCarreraBase } from '../../../../utils/textFormat';

export const formatCarrera = (carrera: string | null | undefined): string => {
    if (!carrera || carrera.toLowerCase().trim() === 'docente') return 'Planta Institucional';
    return formatCarreraBase(carrera);
};

export { formatNombre } from '../../../../utils/textFormat';
export { highlightText } from '../../../../utils/highlightText';
