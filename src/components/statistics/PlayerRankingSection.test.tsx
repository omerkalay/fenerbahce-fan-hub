// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerStat } from '../../types';

const api = vi.hoisted(() => ({ fetchPlayerDirectory: vi.fn() }));
vi.mock('../../services/api', () => api);

import PlayerRankingSection from './PlayerRankingSection';

const stat = (playerId: string, name: string, goals: number, europaGoals = 0): PlayerStat => ({
    playerId, name, goals, assists: 0, appearances: 1, leagueGoals: goals - europaGoals, leagueAssists: 0, europaGoals, europaAssists: 0
});

const renderGoals = () => render(
    <PlayerRankingSection
        title="Gol Krallığı"
        players={[stat('2', 'Eski Oyuncu', 4), stat('1', 'Milan Skriniar', 6, 2)]}
        loading={false}
        error={null}
        metric="goals"
        emptyMessage="yok"
        emptyTabMessage="yok"
    />
);

describe('PlayerRankingSection', () => {
    afterEach(() => { cleanup(); vi.clearAllMocks(); });

    it('shows the squad photo and spelling, and initials for unknown players', async () => {
        api.fetchPlayerDirectory.mockResolvedValue([{ id: 1, name: 'Milan Škriniar', position: 'D', photo: 'https://img.test/1.png' }]);
        const { container } = renderGoals();

        await waitFor(() => expect([...container.querySelectorAll('img')].map((image) => image.src)).toEqual(['https://img.test/1.png']));
        expect(screen.getByText('Milan Škriniar')).toBeTruthy();
        expect(screen.getByText('EO')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Avrupa' }));
        expect(screen.queryByText('Eski Oyuncu')).toBeNull();
    });

    it('keeps the ranking when the squad cannot be loaded', async () => {
        api.fetchPlayerDirectory.mockRejectedValue(new Error('offline'));
        const { container } = renderGoals();

        await waitFor(() => expect(api.fetchPlayerDirectory).toHaveBeenCalled());
        expect(screen.getByText('MŠ')).toBeTruthy();
        expect(container.querySelector('img')).toBeNull();
    });
});
