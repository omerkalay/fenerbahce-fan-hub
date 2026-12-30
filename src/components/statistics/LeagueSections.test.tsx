// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { MatchTurn, LeagueMatches, LeagueTeamTotals } from '../../types';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import DroppedPoints from './DroppedPoints';
import LeaguePlaces from './LeaguePlaces';

const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref, next) => { next({ val: () => stored.value }); return vi.fn(); })
}));

const totals = (goals: number): LeagueTeamTotals => ({
    matches: 16, goals, conceded: 15, shots: 200 + goals, shotsOnTarget: 90 + goals, shotsAgainst: 200, possession: 800 + goals, corners: 80, passes: 8000, accuratePasses: 7000 + goals
});
const drop = (teamId: string, opponentId: string, isHome: boolean, points: number): MatchTurn => ({
    matchId: `${teamId}-${opponentId}`, date: '2026-11-21T16:00Z', teamId, opponentId, isHome, points,
    lead: { own: 1, other: 0 }, score: points === 2 ? { own: 2, other: 2 } : { own: 1, other: 2 }
});
const season: LeagueMatches = {
    seasonStartYear: getCurrentSeasonStartYear(), updatedAt: 1,
    teams: { 436: 'Fenerbahce', 1895: 'Besiktas', 995: 'Kocaelispor', 789: 'Goztepe' },
    droppedLeads: [drop('436', '995', false, 2), drop('789', '995', true, 3)],
    totals: { 436: totals(39), 1895: totals(40), 995: totals(20), 789: totals(26) }
};

beforeEach(() => { stored.value = season; });

it('stays hidden until the matches are stored', () => {
    stored.value = null;
    expect(render(<><LeaguePlaces /><DroppedPoints /></>).container).toBeEmptyDOMElement();
});

it('shows our places with the leader and opens the best clubs', async () => {
    render(<LeaguePlaces />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
    const goals = screen.getByRole('button', { name: /Attığı gol/ });
    expect(goals).toHaveTextContent('Attığı gol 39Lider Beşiktaş, 402. sıra');
    await userEvent.click(goals);
    expect(within(screen.getByRole('dialog')).getAllByRole('listitem').map((row) => row.textContent)).toEqual(['1Beşiktaş40', '2Fenerbahçe39', '3Göztepe26', '4Kocaelispor20']);
});

it('lists our dropped leads home side first, then every club', async () => {
    render(<DroppedPoints />);
    expect(screen.getByText('0-1 öndeydik, 2-2 bitti')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Süper Lig' }));
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(['1Göztepe3 puan', '2Fenerbahçe2 puan', '3Beşiktaş0 puan']);
});

it('switches to the points saved after trailing and keeps the buttons away without any', async () => {
    render(<DroppedPoints />);
    expect(screen.queryByRole('button', { name: 'Kurtarılan' })).not.toBeInTheDocument();
    cleanup();
    stored.value = { ...season, comebacks: [{ ...drop('436', '995', true, 3), lead: { own: 0, other: 1 }, score: { own: 3, other: 1 } }] };
    render(<DroppedPoints />);
    await userEvent.click(screen.getByRole('button', { name: 'Kurtarılan' }));
    expect(screen.getByRole('heading', { name: 'Kurtarılan Puanlar' })).toBeInTheDocument();
    expect(screen.getByText('0-1 gerideydik, 3-1 bitti')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Süper Lig' }));
    expect(screen.getByText('1. sıradayız')).toBeInTheDocument();
});
