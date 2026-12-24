// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminPlayerStatusManager from './AdminPlayerStatusManager';
import type { AdminPlayerStatusState } from '../../services/admin';

const emptyState: AdminPlayerStatusState = {
    published: [],
    draft: null,
    revision: 0,
    lastPublishedAt: null
};

const squad = [
    { id: 10, name: 'Test Player', position: 'Forward', number: 10, photo: 'https://example.com/player.png' }
];

describe('AdminPlayerStatusManager', () => {
    it('adds a squad player, edits status fields and saves only the draft callback', async () => {
        const onSave = vi.fn().mockResolvedValue(undefined);
        const onPublish = vi.fn().mockResolvedValue(undefined);
        render(
            <AdminPlayerStatusManager
                state={emptyState}
                squad={squad}
                busy={false}
                onSave={onSave}
                onPublish={onPublish}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Oyuncu ekle' }));
        fireEvent.click(screen.getByRole('button', { name: /Test Player/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Cezalı' }));
        fireEvent.change(screen.getByLabelText('Sebep'), { target: { value: 'One match ban' } });
        fireEvent.click(screen.getByRole('button', { name: 'Listeye ekle' }));
        fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
        expect(onSave.mock.calls[0][0]).toEqual([
            expect.objectContaining({ playerId: '10', source: 'squad', name: 'Test Player', status: 'suspended', detail: 'One match ban', returnDate: '' })
        ]);
        expect(onPublish).not.toHaveBeenCalled();
    });

    it('removes only the local draft entry and displays the 14-day stale warning', async () => {
        const onSave = vi.fn().mockResolvedValue(undefined);
        const state: AdminPlayerStatusState = {
            published: [{
                playerId: '10',
                source: 'squad',
                name: 'Test Player',
                status: 'injured',
                detail: 'Ankle',
                returnDate: 'Two weeks',
                updatedAt: Date.now() - 15 * 24 * 60 * 60 * 1000
            }],
            draft: null,
            revision: 2,
            lastPublishedAt: Date.now() - 15 * 24 * 60 * 60 * 1000
        };
        render(
            <AdminPlayerStatusManager
                state={state}
                squad={squad}
                busy={false}
                onSave={onSave}
                onPublish={vi.fn().mockResolvedValue(undefined)}
            />
        );

        expect(screen.getByText(/14 günden eski/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Test Player listeden çıkar' }));
        expect(screen.getByText('Listede oyuncu yok.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledWith([], []));
    });

    it('supports a manual player fallback without accepting an empty name', () => {
        render(
            <AdminPlayerStatusManager
                state={emptyState}
                squad={[]}
                busy={false}
                onSave={vi.fn().mockResolvedValue(undefined)}
                onPublish={vi.fn().mockResolvedValue(undefined)}
            />
        );
        fireEvent.click(screen.getByRole('button', { name: 'Oyuncu ekle' }));
        fireEvent.click(screen.getByRole('button', { name: 'Listede yok, adını yaz' }));
        expect(screen.getByRole('button', { name: 'Listeye ekle' })).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Oyuncu'), { target: { value: 'Manual Player' } });
        expect(screen.getByRole('button', { name: 'Listeye ekle' })).not.toBeDisabled();
    });

    it('offers status-specific description and estimated-return presets', async () => {
        const onSave = vi.fn().mockResolvedValue(undefined);
        render(
            <AdminPlayerStatusManager
                state={emptyState}
                squad={squad}
                busy={false}
                onSave={onSave}
                onPublish={vi.fn().mockResolvedValue(undefined)}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Oyuncu ekle' }));
        fireEvent.click(screen.getByRole('button', { name: /Test Player/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Düşük kondisyon' }));
        fireEvent.click(screen.getByRole('button', { name: '2 hafta' }));
        fireEvent.click(screen.getByRole('button', { name: 'Listeye ekle' }));
        fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));

        await waitFor(() => expect(onSave).toHaveBeenCalledWith([
            expect.objectContaining({ status: 'injured', detail: 'Düşük kondisyon', returnDate: '2 hafta' })
        ], []));
    });

    it('limits card-risk presets to 3, 7 and 11 yellow cards', () => {
        render(
            <AdminPlayerStatusManager
                state={emptyState}
                squad={squad}
                busy={false}
                onSave={vi.fn().mockResolvedValue(undefined)}
                onPublish={vi.fn().mockResolvedValue(undefined)}
            />
        );
        fireEvent.click(screen.getByRole('button', { name: 'Oyuncu ekle' }));
        fireEvent.click(screen.getByRole('button', { name: /Test Player/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Kart sınırında' }));

        expect(screen.getByRole('button', { name: '3 sarı kart' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '7 sarı kart' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '11 sarı kart' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '15 sarı kart' })).not.toBeInTheDocument();
        expect(screen.queryByText('Ne zaman döner?')).not.toBeInTheDocument();
    });

    const autoState: AdminPlayerStatusState = {
        ...emptyState,
        published: [{
            playerId: '10', source: 'squad', name: 'Test Player', status: 'card-risk',
            detail: '3 sarı kart', returnDate: '', updatedAt: Date.now(), auto: true
        }],
        cards: {
            checkedAt: Date.now(), matchCount: 16, incompleteMatches: [],
            players: [{ playerKey: '276221', name: 'Test Player', inSquad: true, yellows: 3, reds: 0, adjustment: 0 }]
        }
    };

    const renderAuto = (state = autoState) => {
        const props = {
            onSave: vi.fn().mockResolvedValue(undefined),
            onPublish: vi.fn().mockResolvedValue(undefined),
            onRefreshCards: vi.fn().mockResolvedValue(undefined),
            onAdjustCards: vi.fn().mockResolvedValue(undefined)
        };
        render(<AdminPlayerStatusManager state={state} squad={squad} busy={false} {...props} />);
        return props;
    };

    it('turns an edited automatic entry into the admin\'s own', () => {
        const { onPublish } = renderAuto();
        expect(screen.getByText('Kart sayımından geldi')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /^Test Player.*Kart sınırında/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Cezalı' }));
        fireEvent.click(screen.getByRole('button', { name: 'Tamam' }));
        expect(screen.queryByText('Kart sayımından geldi')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Yayınla' }));
        fireEvent.click(screen.getByRole('button', { name: 'Evet, yayınla' }));
        expect(onPublish).toHaveBeenCalledWith([expect.objectContaining({ playerId: '10', status: 'suspended' })], []);
        expect(onPublish.mock.calls[0][0][0]).not.toHaveProperty('auto');
    });

    it('reports a removed automatic entry and leaves untouched ones out of the draft', () => {
        const { onPublish } = renderAuto();
        fireEvent.click(screen.getByRole('button', { name: 'Yayınla' }));
        fireEvent.click(screen.getByRole('button', { name: 'Evet, yayınla' }));
        expect(onPublish).toHaveBeenLastCalledWith([], []);
        fireEvent.click(screen.getByRole('button', { name: 'Test Player listeden çıkar' }));
        fireEvent.click(screen.getByRole('button', { name: 'Yayınla' }));
        fireEvent.click(screen.getByRole('button', { name: 'Evet, yayınla' }));
        expect(onPublish).toHaveBeenLastCalledWith([], ['10']);
    });

    it('keeps live automatic entries next to a saved draft and corrects a count', () => {
        const { onAdjustCards } = renderAuto({ ...autoState, draft: { baseRevision: 0, entries: [], hiddenAuto: [] } });
        expect(screen.getByText('Kart sayımından geldi')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Test Player sarı kart artır' }));
        expect(onAdjustCards).toHaveBeenCalledWith('276221', 1);
    });
});
