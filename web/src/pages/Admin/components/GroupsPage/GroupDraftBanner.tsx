import React from 'react';
import { DraftBanner } from '../../../../core/drafts';
import type { PendingDraft } from './types';

interface GroupDraftBannerProps {
    pendingDraft: PendingDraft;
    onRestore: () => void;
    onDiscard: () => void;
}

export const GroupDraftBanner: React.FC<GroupDraftBannerProps> = ({
    pendingDraft,
    onRestore,
    onDiscard,
}) => {
    return (
        <DraftBanner
            status="detected"
            variant="page"
            contextText="del grupo"
            label={pendingDraft.groupName}
            timestamp={pendingDraft.timestamp}
            onRestore={onRestore}
            onDiscard={onDiscard}
            className="mb-8"
        />
    );
};
