import React from 'react';
import { DraftBanner } from '../../../../core/drafts';
import type { PendingUserDraft, PendingExternalDraft } from '../../hooks/useUsersPage';

interface DraftBannersProps {
    pendingUserDraft: PendingUserDraft | null;
    handleRestoreUserDraft: () => void;
    handleDiscardUserDraft: () => void;
    pendingExternalDraft: PendingExternalDraft | null;
    handleRestoreExternalDraft: () => void;
    handleDiscardExternalDraft: () => void;
}

export const DraftBanners: React.FC<DraftBannersProps> = ({
    pendingUserDraft,
    handleRestoreUserDraft,
    handleDiscardUserDraft,
    pendingExternalDraft,
    handleRestoreExternalDraft,
    handleDiscardExternalDraft,
}) => {
    if (!pendingUserDraft && !pendingExternalDraft) return null;

    return (
        <div className="space-y-4 mb-8">
            {pendingUserDraft && (
                <DraftBanner
                    status="detected"
                    variant="page"
                    contextText="en el perfil de"
                    label={pendingUserDraft.userName}
                    timestamp={pendingUserDraft.timestamp}
                    onRestore={handleRestoreUserDraft}
                    onDiscard={handleDiscardUserDraft}
                />
            )}

            {pendingExternalDraft && (
                <DraftBanner
                    status="detected"
                    variant="page"
                    contextText="de nuevo evaluador externo"
                    label={pendingExternalDraft.name}
                    timestamp={pendingExternalDraft.timestamp}
                    onRestore={handleRestoreExternalDraft}
                    onDiscard={handleDiscardExternalDraft}
                />
            )}
        </div>
    );
};
