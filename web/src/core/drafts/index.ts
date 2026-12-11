export {
    DRAFT_STORAGE_PREFIX,
    DRAFT_CHANGED_EVENT,
    DEFAULT_DRAFT_TTL_MS,
    resolveUserScope,
    buildDraftKey,
    readDraft,
    writeDraft,
    removeDraft,
    listDraftsByPrefix,
    purgeExpiredDrafts,
    purgeLegacyDraftKeysOnce,
    stableEqual,
} from './draftStorage';

export { useFormDraft } from './useFormDraft';
export { useExternalDraft } from './useExternalDraft';
export { DraftBanner } from './components/DraftBanner';

export type {
    DraftRestoreMode,
    DraftActionType,
    DraftEnvelope,
    DraftMeta,
    UseFormDraftOptions,
    UseFormDraftResult,
} from './types';
export type { UseExternalDraftResult } from './useExternalDraft';
export type { DraftBannerProps } from './components/DraftBanner';
