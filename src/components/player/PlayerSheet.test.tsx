// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    fetchPlayerDirectory: vi.fn(),
    fetchPlayerStatus: vi.fn(),
    fetchSeasonPlayerData: vi.fn(),
    fetchSeasonStats: vi.fn()
}));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('../../services/api', () => api);
vi.mock('../../services/api/data-source', () => ({ DEFAULT_DATA_SOURCE_MODES: { fixtures: 'espn', standings: 'espn', statistics: 'espn' } }));

import { PlayerSheetProvider } from '../../contexts/PlayerSheetContext';
import PlayerButton from './PlayerButton';

const matches = Object.fromEntries(Array.from({ length: 7 }, (_, index) => [String(index), {
    date: Date.UTC(2026, 10, index + 1),
    opponentName: `Rakip ${index}`,
    fenerbahceIsHome: index % 2 === 0,
    score: { fenerbahce: '2', opponent: '1' },
    players: [{ name: 'Kerem Akturkoglu', jersey: '9', started: true, out: 70, goals: 1, rating: 8 }]
}]));

const openSheet = () => {
    render(<PlayerSheetProvider><PlayerButton name="Kerem Akturkoglu">Kerem</PlayerButton></PlayerSheetProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Kerem' }));
};

describe('PlayerSheet', () => {
    beforeEach(() => {
        api.fetchPlayerDirectory.mockResolvedValue([{ id: 7, name: 'Kerem Aktürkoğlu', position: 'F', number: 9 }]);
        api.fetchPlayerStatus.mockResolvedValue([{ playerId: '7', source: 'squad', name: 'Kerem Aktürkoğlu', status: 'card-risk', detail: '3 sarı kart', returnDate: '', updatedAt: 1 }]);
        api.fetchSeasonStats.mockResolvedValue([{ playerId: '1', name: 'Kerem Aktürkoğlu', goals: 9, assists: 5, appearances: 21, leagueGoals: 6, leagueAssists: 4, europaGoals: 3, europaAssists: 1 }]);
        api.fetchSeasonPlayerData.mockResolvedValue({
            matches,
            xiPicks: { 1: { predictions: 4, picks: { 7: 3 } } },
            cards: { 7: { yellows: 3, reds: 0 } },
            awards: [{ name: 'Kerem Aktürkoğlu', count: 2 }]
        });
    });
    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
        document.body.style.overflow = '';
    });

    it('shows the season, status, awards, cards, picks and recent matches', async () => {
        openSheet();
        const dialog = await screen.findByRole('dialog', { name: 'Kerem Aktürkoğlu' });
        await screen.findByText('21');
        expect(dialog).toHaveTextContent('9 numara · Forvet');
        expect(dialog).toHaveTextContent('Kart sınırında · 3 sarı kart');
        expect(dialog).toHaveTextContent('2 kez');
        expect(dialog).toHaveTextContent('%75');
        expect(screen.getAllByRole('listitem')).toHaveLength(5);
        fireEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
        expect(screen.getAllByRole('listitem')).toHaveLength(7);
    });

    it('opens the minutes per competition with friendlies last and outside the total', async () => {
        const players = [{ name: 'Kerem Akturkoglu', jersey: '9', started: true, out: 70 }];
        api.fetchSeasonPlayerData.mockResolvedValue({
            matches: {
                a: { ...matches[0], league: 'turkiye-kupasi', players },
                b: { ...matches[1], league: 'club.friendly', players },
                c: { ...matches[2], league: 'club.friendly', minutesUnknown: true, players: [{ ...players[0], out: null }] }
            },
            xiPicks: {}, cards: {}, awards: []
        });
        openSheet();
        const toggle = await screen.findByRole('button', { name: /Dakikalar/ });
        // ESPN counts 21 appearances, so rows are still missing here.
        await waitFor(() => expect(toggle).toHaveTextContent('70+ dk'));
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
        fireEvent.click(toggle);
        const rows = screen.getAllByRole('listitem').slice(0, 2);
        expect(rows[0]).toHaveTextContent('Türkiye Kupası1 maç70 dk');
        expect(rows[1]).toHaveTextContent('Hazırlık2 maç70+ dk');
        expect(screen.getByText(/Hazırlık · İlk 11 · süresi bilinmiyor/)).toBeInTheDocument();
    });

    it('shows a goalkeeper saves instead of goals', async () => {
        const detail = { matches: 7, shots: 0, shotsOnTarget: 0, foulsCommitted: 0, foulsSuffered: 0, offsides: 0, saves: 58, conceded: 13 };
        api.fetchPlayerDirectory.mockResolvedValue([{ id: 7, name: 'Kerem Aktürkoğlu', position: 'G' }]);
        api.fetchSeasonStats.mockResolvedValue([{
            playerId: '1', name: 'Kerem Aktürkoğlu', goals: 0, assists: 0, appearances: 7, leagueGoals: 0, leagueAssists: 0, europaGoals: 0, europaAssists: 0, leagueDetail: detail
        }]);
        openSheet();
        expect(await screen.findByRole('row', { name: 'Kurtarış yüzdesi %82' })).toBeInTheDocument();
        expect(screen.queryByText('Asist')).toBeNull();
    });

    it('still opens when only the statistics are available', async () => {
        api.fetchSeasonPlayerData.mockRejectedValue(new Error('offline'));
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        openSheet();
        expect(await screen.findByText('21')).toBeInTheDocument();
        expect(screen.queryByText('Son maçları')).toBeNull();
        log.mockRestore();
    });

    it('closes on Escape without reaching the dialog underneath and restores its scroll lock', async () => {
        document.body.style.overflow = 'hidden';
        const underneath = vi.fn();
        document.addEventListener('keydown', underneath);
        openSheet();
        fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(underneath).not.toHaveBeenCalled();
        expect(document.body.style.overflow).toBe('hidden');
        document.removeEventListener('keydown', underneath);
    });

    it('compares with a picked player in the same window, swaps one and goes back', async () => {
        const stat = { assists: 0, leagueAssists: 0, europaGoals: 0, europaAssists: 0 };
        api.fetchSeasonStats.mockResolvedValue([
            { ...stat, playerId: '1', name: 'Kerem Akturkoglu', goals: 9, leagueGoals: 9, appearances: 7 },
            { ...stat, playerId: '2', name: 'Vedat Muriqi', goals: 11, leagueGoals: 11, appearances: 20 },
            { ...stat, playerId: '3', name: 'Ederson', goals: 0, leagueGoals: 0, appearances: 18 },
            { ...stat, playerId: '4', name: 'Hiç Oynamayan', goals: 0, leagueGoals: 0, appearances: 0 }
        ]);
        api.fetchPlayerDirectory.mockResolvedValue([
            { id: 7, name: 'Kerem Aktürkoğlu', position: 'F' }, { id: 8, name: 'Vedat Muriqi', position: 'F' }, { id: 9, name: 'Ederson', position: 'G' }
        ]);
        openSheet();
        fireEvent.click(await screen.findByRole('button', { name: 'Karşılaştır' }));
        expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            expect.stringContaining('Vedat Muriqi'), expect.stringContaining('Ederson')
        ]);
        fireEvent.click(screen.getByRole('button', { name: /Vedat Muriqi/ }));
        await waitFor(() => expect(screen.getByRole('row', { name: 'Gol 9 11' })).toBeInTheDocument());
        expect(screen.getByRole('dialog', { name: 'Karşılaştırma' })).toHaveFocus();

        fireEvent.click(screen.getByRole('button', { name: 'Vedat Muriqi, oyuncuyu değiştir' }));
        fireEvent.click(screen.getByRole('button', { name: /Ederson/ }));
        expect(await screen.findByRole('row', { name: 'Gol 9 0' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Geri' }));
        expect(screen.getByRole('dialog', { name: 'Kerem Aktürkoğlu' })).toBeInTheDocument();
    });

    it('leaves plain text where player pages are off', () => {
        render(<PlayerButton name="Fred">Fred</PlayerButton>);
        expect(screen.queryByRole('button')).toBeNull();
    });
});
