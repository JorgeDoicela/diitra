import { DraftBanner } from '../../../../core/drafts';

interface PendingDraft {
    type: 'new' | 'edit';
    uuid?: string;
    groupName: string;
    timestamp: number;
}

interface DraftRestoreBannerProps {
    pendingDraft: PendingDraft | null;
    handleRestoreDraft: () => void;
    handleDiscardDraft: () => void;
}

export const DraftRestoreBanner = ({
    pendingDraft,
    handleRestoreDraft,
    handleDiscardDraft,
}: DraftRestoreBannerProps) => {
    if (!pendingDraft) return null;

    return (
        <DraftBanner
            status="detected"
            variant="page"
            label={pendingDraft.groupName}
            timestamp={pendingDraft.timestamp}
            onRestore={handleRestoreDraft}
            onDiscard={handleDiscardDraft}
            className="mb-8"
        />
    );
};
