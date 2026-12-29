// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LeagueLeader, PlayerStat, UefaCompetition } from '../../types';

const api = vi.hoisted(() => ({ fetchPlayerDirectory: vi.fn(), fetchLeagueLeaders: vi.fn() }));
vi.mock('../../services/api', () => api);
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref, next) => { next({ val: () => ({ 11: 777 }) }); return vi.fn(); })
}));

import PlayerRankingSection from './PlayerRankingSection';

const stat = (playerId: string, name: string, goals: number, europaGoals = 0): PlayerStat => ({
    playerId, name, goals, assists: 0, appearances: 1, leagueGoals: goals - europaGoals, leagueAssists: 0, europaGoals, europaAssists: 0
});
const leader = (id: string, value: number, place: number, teamId = '1'): LeagueLeader => ({ id, name: `Oyuncu ${id}`, teamId, teamName: 'Besiktas', value, place });
const champions = { mainSlug: 'uefa.champions', shortName: 'Şampiyonlar Ligi' } as UefaCompetition;

const renderGoals = (europe: UefaCompetition | null = null) => render(
    <PlayerRankingSection
        title="Gol Krallığı"
        players={[stat('2', 'Eski Oyuncu', 4), stat('1', 'Milan Skriniar', 6, 2)]}
        loading={false}
        error={null}
        metric="goals"
        europe={europe}
        emptyMessage="yok"
        seasonStartYear={2026}
    />
);

describe('PlayerRankingSection', () => {
    afterEach(() => { cleanup(); vi.clearAllMocks(); });

    it('shows the squad photo and spelling, the split by competition and initials for unknown players', async () => {
        api.fetchPlayerDirectory.mockResolvedValue([{ id: 1, name: 'Milan Škriniar', position: 'D', photo: 'https://img.test/1.png' }]);
        const { container } = renderGoals();

        await waitFor(() => expect([...container.querySelectorAll('img')].map((image) => image.src)).toEqual(['https://img.test/1.png']));
        expect(screen.getByText('Milan Škriniar')).toBeTruthy();
        expect(screen.getByText('4 Süper Lig, 2 Avrupa')).toBeTruthy();
        expect(screen.getByText('4 Süper Lig')).toBeTruthy();
        expect(screen.getByText('EO')).toBeTruthy();
        expect(api.fetchLeagueLeaders).not.toHaveBeenCalled();
    });

    it('keeps the ranking when the squad cannot be loaded', async () => {
        api.fetchPlayerDirectory.mockRejectedValue(new Error('offline'));
        const { container } = renderGoals();

        await waitFor(() => expect(api.fetchPlayerDirectory).toHaveBeenCalled());
        expect(screen.getByText('MŠ')).toBeTruthy();
        expect(container.querySelector('img')).toBeNull();
    });

    it('lists three players of the league, and ours once the list is open', async () => {
        api.fetchPlayerDirectory.mockResolvedValue([]);
        api.fetchLeagueLeaders.mockResolvedValue({
            goals: [leader('11', 9, 1), leader('12', 8, 2), leader('13', 8, 2), leader('14', 7, 4), leader('15', 6, 5, '436'), leader('16', 5, 6, '436')],
            assists: []
        });
        const { container } = renderGoals(champions);
        fireEvent.click(screen.getByRole('button', { name: 'Süper Lig' }));

        expect(await screen.findByText('Oyuncu 13')).toBeTruthy();
        expect(api.fetchLeagueLeaders).toHaveBeenCalledWith('tur.1', 2026);
        expect(screen.queryByText('Oyuncu 14')).toBeNull();
        expect(screen.queryByText('Oyuncu 15')).toBeNull();
        expect(screen.getAllByText('Beşiktaş')).toHaveLength(3);
        const images = [...container.querySelectorAll('img')].map((image) => image.src);
        expect(images[0]).toMatch(/\/player-image\/777$/);
        expect(images[1]).toContain('/soccer/500/1.png');

        fireEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
        expect(screen.getByText('Oyuncu 15')).toHaveClass('text-yellow-400');
    });

    it('offers the European list only when there was a European cup, and says when a list fails', async () => {
        api.fetchPlayerDirectory.mockResolvedValue([]);
        api.fetchLeagueLeaders.mockRejectedValue(new Error('down'));
        const { unmount } = renderGoals();
        expect(screen.queryByRole('button', { name: 'Şampiyonlar Ligi' })).toBeNull();
        unmount();

        renderGoals(champions);
        fireEvent.click(screen.getByRole('button', { name: 'Şampiyonlar Ligi' }));
        expect(await screen.findByText('Sıralama şu anda yüklenemedi.')).toBeTruthy();
    });
});
