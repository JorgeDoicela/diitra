import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DraftBanner } from '../components/DraftBanner';
import { DraftStatusIndicator } from '../components/DraftStatusIndicator';
import type { DraftMeta, UseFormDraftResult } from '../types';

function makeFormDraft(overrides: Partial<UseFormDraftResult> = {}): UseFormDraftResult {
    return {
        hasPendingDraft: false,
        draftMeta: null,
        isRestored: false,
        isDirty: false,
        saveStatus: 'idle',
        lastSavedAt: null,
        noticeDismissed: false,
        restore: vi.fn(),
        discard: vi.fn(),
        clear: vi.fn(),
        flush: vi.fn(),
        dismissNotice: vi.fn(),
        ...overrides,
    };
}

describe('core/drafts — DraftBanner', () => {
    it('renderiza modo controlado detected y dispara onRestore / onDiscard', () => {
        const onRestore = vi.fn();
        const onDiscard = vi.fn();

        render(
            <DraftBanner
                status="detected"
                variant="page"
                label="Proyecto Solar"
                contextText="de una postulación"
                actionType="new"
                timestamp={Date.now() - 120_000}
                onRestore={onRestore}
                onDiscard={onDiscard}
            />
        );

        expect(screen.getByText('Borrador detectado')).toBeInTheDocument();
        expect(screen.getByText(/Proyecto Solar/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Restaurar borrador' }));
        expect(onRestore).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
        expect(onDiscard).toHaveBeenCalledTimes(1);
    });

    it('renderiza modo controlado restored con opción de ocultar aviso', () => {
        const onDiscard = vi.fn();
        const onDismiss = vi.fn();

        render(
            <DraftBanner
                status="restored"
                variant="inline"
                onDiscard={onDiscard}
                onDismiss={onDismiss}
            />
        );

        expect(screen.getByText(/Borrador restaurado/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Descartar borrador' }));
        expect(onDiscard).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: /Ocultar aviso/i }));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('conectado a draft (useFormDraft) cambia automáticamente entre pending, restored y null', () => {
        const pendingDraft = makeFormDraft({
            hasPendingDraft: true,
            draftMeta: {
                draftId: 'test:1',
                label: 'Mi Borrador',
                actionType: 'edit',
                timestamp: Date.now() - 60_000,
            },
        });

        const { rerender, container } = render(
            <DraftBanner draft={pendingDraft} variant="inline" contextText="del grupo" />
        );

        expect(screen.getByText('Borrador detectado')).toBeInTheDocument();
        expect(screen.getByText(/Tienes cambios sin guardar/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));
        expect(pendingDraft.restore).toHaveBeenCalledTimes(1);

        const restoredDraft = makeFormDraft({
            isRestored: true,
            draftMeta: pendingDraft.draftMeta,
        });
        rerender(<DraftBanner draft={restoredDraft} variant="inline" />);
        expect(screen.getByText(/Borrador restaurado/)).toBeInTheDocument();

        const dismissedDraft = makeFormDraft({
            isRestored: true,
            noticeDismissed: true,
        });
        rerender(<DraftBanner draft={dismissedDraft} variant="inline" />);
        expect(container.firstChild).toBeNull();
    });

    it('soporta múltiples borradores externos con lista expandible y descartar todos', () => {
        const items: DraftMeta[] = [
            { draftId: 'group:edit:1', label: 'Grupo Alpha', actionType: 'edit', entityId: '1', timestamp: Date.now() - 30_000 },
            { draftId: 'group:new', label: 'Grupo Beta', actionType: 'new', timestamp: Date.now() - 90_000 },
        ];
        const onRestoreItem = vi.fn();
        const onDiscardItem = vi.fn();
        const onDiscardAll = vi.fn();

        render(
            <DraftBanner
                items={items}
                variant="page"
                contextText="del grupo"
                onRestoreItem={onRestoreItem}
                onDiscardItem={onDiscardItem}
                onDiscardAll={onDiscardAll}
            />
        );

        expect(screen.getByText('Borradores detectados (2)')).toBeInTheDocument();
        expect(screen.getByText(/Grupo Alpha/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /\+1 más/i }));
        expect(screen.getByText('Grupo Beta')).toBeInTheDocument();

        const restoreButtons = screen.getAllByRole('button', { name: /Restaurar/i });
        fireEvent.click(restoreButtons[1]);
        expect(onRestoreItem).toHaveBeenCalledWith(items[1]);

        fireEvent.click(screen.getByRole('button', { name: /Descartar todos los borradores/i }));
        expect(onDiscardAll).toHaveBeenCalledTimes(1);
    });

    it('DraftStatusIndicator muestra estado real y oculta en idle', () => {
        const { rerender, container } = render(<DraftStatusIndicator status="idle" />);
        expect(container.firstChild).toBeNull();

        rerender(<DraftStatusIndicator status="saving" />);
        expect(screen.getByText('Guardando borrador...')).toBeInTheDocument();

        rerender(<DraftStatusIndicator status="saved" lastSavedAt={Date.now()} />);
        expect(screen.getByText(/Borrador guardado/)).toBeInTheDocument();

        rerender(<DraftStatusIndicator status="error" />);
        expect(screen.getByText('Error al guardar borrador')).toBeInTheDocument();
    });
});
