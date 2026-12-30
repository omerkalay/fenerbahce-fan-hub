// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LiveMatchState, MatchData } from '../types';

const listeners = vi.hoisted(() => new Map<string, (snapshot: { val: () => unknown }) => void>());
const empty = vi.hoisted(() => () => ({ default: () => null }));

vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        listeners.set(path, callback);
        return vi.fn();
    }
}));
vi.mock('../contexts/themeContextDef', () => ({ useTheme: () => ({ theme: 'dark' }) }));
vi.mock('../hooks/useRivalScores', () => ({ useRivalScores: () => ({ matches: [], standings: null }) }));
vi.mock('../hooks/useLineupChanges', () => ({ useLineupChanges: () => null }));
vi.mock('./DashboardMatchHero', empty);
vi.mock('./RivalScores', () => ({ default: () => <p>below the match card</p> }));
vi.mock('./MatchReactions', empty);
vi.mock('./Birthdays', empty);
vi.mock('./NationalMatches', empty);
vi.mock('./Transfers', empty);
vi.mock('./FanPolls', empty);
vi.mock('./OpponentAnalysis', empty);
vi.mock('./ScorePrediction', empty);
vi.mock('./XiPredictionCard', empty);
vi.mock('./ManOfTheMatch', empty);
vi.mock('./NextMatchesPanel', empty);
vi.mock('./DashboardStandingsPanel', empty);
vi.mock('./Poll', empty);
vi.mock('./StandingsModal', empty);
vi.mock('./MatchLineups', empty);

import Dashboard from './Dashboard';

const match = (id: number) => ({
    id, startTimestamp: 1_800_000_000, tournament: { name: 'Süper Lig' },
    homeTeam: { id: 3052, name: 'Fenerbahçe' }, awayTeam: { id: 3061, name: 'Konyaspor' }
}) as MatchData;
const dashboard = (id: number, liveMatchState: LiveMatchState = 'countdown') => (
    <Dashboard
        matchData={match(id)} next3Matches={[]} loading={false} onRetry={undefined} errorMessage={null} seasonState="active" season={null}
        liveMatchState={liveMatchState} liveMatchData={null} onCountdownEnd={vi.fn()}
    />
);
const side = { formation: '4-2-3-1', starters: [{ name: 'Fred', number: 7, position: 'M' }], substitutes: [] };
const publish = (id: number, open: boolean) => act(() => listeners.get(`cache/matchLineups/${id}`)?.({
    val: () => (open ? { matchId: String(id), homeTeam: { name: 'Fenerbahçe' }, awayTeam: { name: 'Konyaspor' }, lineups: { home: side, away: side } } : null)
}));

describe('Dashboard windows', () => {
    it('lets the page scroll again when the lineups behind an open window go away', () => {
        render(dashboard(1));
        publish(1, true);
        fireEvent.click(screen.getByRole('button', { name: /İlk 11/ }));
        expect(screen.getByRole('dialog', { name: 'İlk 11' })).toBeVisible();
        expect(document.body.style.overflow).toBe('hidden');

        publish(1, false);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.body.style.overflow).toBe('');
    });

    it('does not open the window of the last match again for the next one', () => {
        const { rerender } = render(dashboard(1));
        publish(1, true);
        fireEvent.click(screen.getByRole('button', { name: /İlk 11/ }));
        rerender(dashboard(2));
        publish(2, true);
        expect(screen.getByRole('button', { name: /İlk 11/ })).toBeVisible();
        expect(screen.queryByRole('dialog')).toBeNull();
    });
});

describe('Dashboard lineups', () => {
    const isOnTop = () => Boolean(screen.getByRole('button', { name: /İlk 11/ })
        .compareDocumentPosition(screen.getByText('below the match card')) & Node.DOCUMENT_POSITION_FOLLOWING);

    it('keeps the lineups right under the match card until the match ends', () => {
        const { rerender } = render(dashboard(1));
        publish(1, true);
        expect(isOnTop()).toBe(true);
        rerender(dashboard(1, 'in'));
        expect(isOnTop()).toBe(true);
        rerender(dashboard(1, 'post'));
        expect(isOnTop()).toBe(false);
    });
});
