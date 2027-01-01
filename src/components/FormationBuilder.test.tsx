// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FormationBuilder from './FormationBuilder';
import type { PlayerStatusEntry } from '../types';
import SiteNotice from './SiteNotice';
import { FORMATION_STORAGE_KEY, readFormationDraft } from '../utils/formationStorage';

const CANONICAL_SLOTS = ['GK', 'RB', 'LB', 'CDM1', 'CB2', 'CB1', 'RAM', 'CDM2', 'ST', 'CAM', 'LAM'];
const squad = CANONICAL_SLOTS.map((slot, index) => ({
    id: index + 1,
    name: index === 0 ? 'Test Goalkeeper' : `Test Player ${index + 1}`,
    position: index === 0 ? 'G' : 'M',
    number: index + 1,
    slot
}));

let playerStatuses: PlayerStatusEntry[] = [];

const { fetchSquadMock } = vi.hoisted(() => ({
    fetchSquadMock: vi.fn()
}));

vi.mock('../hooks/useRecentStarts', () => ({ default: () => null }));
vi.mock('../services/api', () => ({
    fetchSquad: fetchSquadMock,
    subscribePlayerStatus: (onData: (entries: PlayerStatusEntry[]) => void) => {
        onData(playerStatuses);
        return () => undefined;
    }
}));
const { loadPreviousLineupMock } = vi.hoisted(() => ({ loadPreviousLineupMock: vi.fn() }));
vi.mock('../hooks/useLineupChanges', () => ({ loadPreviousLineup: loadPreviousLineupMock }));
vi.mock('../contexts/dataSourceContextDef', () => ({ useDataSource: () => ({ modes: { fixtures: 'live' } }) }));
vi.mock('./XiPredictionPanel', () => ({ default: () => null }));

describe('FormationBuilder touch editing', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        playerStatuses = [];
        fetchSquadMock.mockResolvedValue(squad);
        Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 1 });
    });

    it('lets a touch user fill a pitch slot by tapping and reports the admin draft', async () => {
        const onDraftChange = vi.fn();
        render(<FormationBuilder adminMode onDraftChange={onDraftChange} />);

        fireEvent.click(screen.getAllByText('+')[0]);
        expect(screen.getByRole('dialog', { name: 'Oyuncu Seç' })).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Oyuncular' })).not.toBeInTheDocument();

        fireEvent.click(await screen.findByRole('button', { name: /Test Goalkeeper Kaleci 1$/i }));

        await waitFor(() => {
            expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({
                formation: '4-2-3-1',
                players: [expect.objectContaining({ id: 1, number: 1 })]
            }));
        });
        const placedPlayer = screen.getByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' });
        expect(placedPlayer).toHaveAttribute('draggable', 'false');
    });

    it('removes or replaces a placed player from the bottom panel', async () => {
        localStorage.setItem(FORMATION_STORAGE_KEY, JSON.stringify({
            formation: '4-2-3-1', players: [{ slot: 'GK', id: 1, name: 'Test Goalkeeper', position: 'Goalkeeper', number: 1 }]
        }));
        render(<FormationBuilder />);
        await waitFor(() => expect(fetchSquadMock).toHaveBeenCalledOnce());

        fireEvent.click(screen.getByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' }));
        const panel = screen.getByRole('dialog', { name: 'Test Goalkeeper' });
        // The page behind stays still.
        expect(document.body.style.overflow).toBe('hidden');
        fireEvent.keyDown(panel, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' }));
        fireEvent.click(screen.getByRole('button', { name: 'Başka oyuncu seç' }));
        // Nothing leaves the pitch until a new player is picked.
        expect(screen.getByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' })).toBeInTheDocument();
        fireEvent.click(await screen.findByRole('button', { name: /Test Player 2 Orta saha 2$/ }));
        expect(screen.queryByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Test Player 2, değiştir veya kaldır' }));
        fireEvent.click(screen.getByRole('button', { name: 'Kaldır' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByLabelText('0/11 oyuncu')).toBeInTheDocument();
    });

    it('swaps two placed players, brings back a cleared lineup and everyone a formation left out', async () => {
        localStorage.setItem(FORMATION_STORAGE_KEY, JSON.stringify({ formation: '4-2-3-1', players: squad }));
        render(<><FormationBuilder /><SiteNotice /></>);
        await waitFor(() => expect(fetchSquadMock).toHaveBeenCalledOnce());
        const saved = () => Object.fromEntries((readFormationDraft()?.players ?? []).map(({ slot, id }) => [slot, id]));
        const before = saved();

        fireEvent.click(screen.getByRole('button', { name: 'Test Player 9, değiştir veya kaldır' }));
        fireEvent.click(screen.getByRole('button', { name: 'Yerini değiştir' }));
        expect(screen.getByText(/nereye geçsin/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Test Player 10, değiştir veya kaldır' }));
        expect(saved()).toEqual({ ...before, ST: 10, CAM: 9 });

        const formation = screen.getByRole('combobox');
        fireEvent.change(formation, { target: { value: '3-5-2' } });
        expect(Object.keys(saved()).length).toBeLessThan(11);
        fireEvent.change(formation, { target: { value: '4-2-3-1' } });
        expect(saved()).toEqual({ ...before, ST: 10, CAM: 9 });

        fireEvent.click(screen.getByRole('button', { name: 'Temizle' }));
        expect(screen.getByLabelText('0/11 oyuncu')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Geri al' }));
        expect(saved()).toEqual({ ...before, ST: 10, CAM: 9 });
    });

    it('serializes a restored manual draft in canonical wire order', async () => {
        const onDraftChange = vi.fn();
        const initialDraft = {
            formation: '4-2-3-1' as const,
            players: [...squad].reverse().map((player) => ({
                slot: player.slot,
                id: player.id,
                name: player.name,
                position: player.position,
                number: player.number
            }))
        };

        render(
            <FormationBuilder
                adminMode
                initialDraft={initialDraft}
                onDraftChange={onDraftChange}
            />
        );

        await waitFor(() => {
            const latestCall = onDraftChange.mock.calls[onDraftChange.mock.calls.length - 1];
            const latestDraft = latestCall?.[0];
            expect(latestDraft?.players).toHaveLength(11);
            expect(latestDraft.players.map((player: { slot: string }) => player.slot)).toEqual(CANONICAL_SLOTS);
        });
    });

    it('restores formation and selected players after leaving and reopening the builder', async () => {
        const { unmount } = render(<FormationBuilder />);
        fireEvent.change(screen.getByRole('combobox'), { target: { value: '4-3-3' } });
        fireEvent.click(screen.getAllByText('+')[0]);
        fireEvent.click(await screen.findByRole('button', { name: /Test Goalkeeper Kaleci 1$/i }));
        await screen.findByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' });
        unmount();

        render(<FormationBuilder />);
        expect(screen.getByRole('combobox')).toHaveValue('4-3-3');
        expect(screen.getByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Temizle' }));
        await waitFor(() => expect(JSON.parse(localStorage.getItem(FORMATION_STORAGE_KEY)!).players).toEqual([]));
    });

    it('keeps the saved lineup on a squad failure and reconciles players by ID after recovery', async () => {
        localStorage.setItem(FORMATION_STORAGE_KEY, JSON.stringify({
            formation: '4-3-3', players: [
                { slot: 'GK', id: 1, name: 'Old Name', position: 'Goalkeeper', number: 1 },
                { slot: 'ST', id: 999, name: 'Departed Player', position: 'Forward', number: 9 },
            ],
        }));
        fetchSquadMock.mockResolvedValueOnce([]);
        const { unmount } = render(<FormationBuilder />);
        await waitFor(() => expect(fetchSquadMock).toHaveBeenCalledOnce());
        expect(screen.getByRole('button', { name: 'Old Name, değiştir veya kaldır' })).toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem(FORMATION_STORAGE_KEY)!).players).toHaveLength(2);
        unmount();

        render(<FormationBuilder />);
        await screen.findByRole('button', { name: 'Test Goalkeeper, değiştir veya kaldır' });
        expect(screen.queryByRole('button', { name: 'Departed Player, değiştir veya kaldır' })).not.toBeInTheDocument();
        await waitFor(() => expect(JSON.parse(localStorage.getItem(FORMATION_STORAGE_KEY)!).players).toHaveLength(1));
    });

    it('does not read or overwrite the public draft in the administrator editor', async () => {
        const saved = JSON.stringify({ formation: '4-3-3', players: [] });
        localStorage.setItem(FORMATION_STORAGE_KEY, saved);
        render(<FormationBuilder adminMode />);
        await waitFor(() => expect(fetchSquadMock).toHaveBeenCalledOnce());
        expect(screen.getByRole('combobox')).toHaveValue('4-2-3-1');
        fireEvent.change(screen.getByRole('combobox'), { target: { value: '3-5-2' } });
        expect(localStorage.getItem(FORMATION_STORAGE_KEY)).toBe(saved);
    });

    it('opens safely when the saved draft is malformed', () => {
        localStorage.setItem(FORMATION_STORAGE_KEY, '{broken');
        render(<FormationBuilder />);
        expect(screen.getByRole('combobox')).toHaveValue('4-2-3-1');
    });

    it('marks injured and suspended players but not those one card away', async () => {
        const status = (id: number, value: PlayerStatusEntry['status']): PlayerStatusEntry => ({
            playerId: String(id), source: 'squad', name: `Test Player ${id}`, status: value, detail: '', returnDate: '', updatedAt: 1
        });
        playerStatuses = [status(2, 'injured'), status(3, 'suspended'), status(4, 'card-risk')];
        render(<FormationBuilder />);
        await waitFor(() => expect(fetchSquadMock).toHaveBeenCalledOnce());
        expect(screen.queryByRole('heading', { name: 'Oyuncular' })).not.toBeInTheDocument();
        fireEvent.click(screen.getAllByText('+')[0]);
        expect(await screen.findAllByRole('img', { name: 'Sakat' })).toHaveLength(1);
        expect(screen.getAllByRole('img', { name: 'Cezalı' })).toHaveLength(1);
    });

    it('fills an empty pitch with the last lineup and then offers Temizle in its place', async () => {
        loadPreviousLineupMock.mockResolvedValueOnce(null).mockResolvedValueOnce({
            opponentName: 'Eyüpspor',
            date: '2026-09-20T14:00Z',
            lineup: {
                formation: '4-2-3-1',
                starters: squad.map(({ name, slot }) => ({ name, formationSlot: slot })),
                bench: [],
                substitutions: []
            }
        });
        render(<FormationBuilder />);
        await waitFor(() => expect(screen.getByRole('button', { name: "Son maçın ilk 11'ini göster" })).toBeEnabled());
        expect(screen.queryByRole('button', { name: 'Temizle' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: "Son maçın ilk 11'ini göster" }));
        expect(await screen.findByLabelText('11/11 oyuncu')).toBeInTheDocument();
        // The first answer was empty, so the season before was asked too.
        expect(loadPreviousLineupMock).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByRole('button', { name: 'Temizle' }));
        expect(screen.getByLabelText('0/11 oyuncu')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: "Son maçın ilk 11'ini göster" })).toBeInTheDocument();
    });

    it('keeps the administrator editor without the last lineup button', () => {
        render(<FormationBuilder adminMode />);
        expect(screen.getByRole('button', { name: 'Temizle' })).toBeDisabled();
        expect(screen.queryByRole('button', { name: "Son maçın ilk 11'ini göster" })).not.toBeInTheDocument();
    });
});
