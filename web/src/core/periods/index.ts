export {
    fetchAcademicPeriods,
    normalizeAcademicPeriod,
    formatPeriodLabel,
    resolveActivePeriod,
    clearAcademicPeriodsCache,
} from './periodsService';

export { useAcademicPeriods } from './useAcademicPeriods';

export type { AcademicPeriod, FetchAcademicPeriodsOptions } from './types';
export type { UseAcademicPeriodsOptions, UseAcademicPeriodsResult } from './useAcademicPeriods';
