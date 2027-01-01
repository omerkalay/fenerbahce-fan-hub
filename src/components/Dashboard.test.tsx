// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LiveMatchData, LiveMatchState, MatchData } from '../types';

const listeners = vi.hoisted(() => new Map<string, (snapshot: { val: () => unknown }) => void>());
const empty = vi.hoisted(() => () => ({ default: () => null }));
const named = vi.hoisted(() => (name: string) => () => ({ default: () => <p data-testid="section">{name}</p> }));

const prediction = vi.hoisted(() => (name: string) => () => ({
    default: ({ matchData, showResult = true }: { matchData: unknown; showResult?: boolean }) => (
        <p data-testid="section">{name} {[showResult && 'result', matchData && 'next match'].filter(Boolean).join(' + ')}</p>
    )
}));

vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        listeners.set(path, callback);
        return vi.fn();
    }
}));
vi.mock('../hooks/useRivalScores', () => ({ useRivalScores: () => ({ matches: [], standings: null }) }));
vi.mock('../hooks/useLineupChanges', () => ({ useLineupChanges: () => null }));
vi.mock('./DashboardMatchHero', empty);
vi.mock('./RivalScores', () => ({ default: () => <p>below the match card</p> }));
vi.mock('./MatchReactions', named('MatchReactions'));
vi.mock('./Birthdays', named('Birthdays'));
vi.mock('./NationalMatches', named('NationalMatches'));
vi.mock('./Transfers', named('Transfers'));
vi.mock('./FanPolls', named('FanPolls'));
vi.mock('./OpponentAnalysis', named('OpponentAnalysis'));
vi.mock('./ScorePrediction', prediction('ScorePrediction'));
vi.mock('./XiPredictionCard', prediction('XiPredictionCard'));
vi.mock('./ManOfTheMatch', named('ManOfTheMatch'));
vi.mock('./NextMatchesPanel', named('NextMatchesPanel'));
vi.mock('./DashboardStandingsPanel', empty);
vi.mock('./Poll', empty);
vi.mock('./StandingsModal', empty);
vi.mock('./MatchLineups', empty);

import Dashboard from './Dashboard';

const match = (id: number) => ({
    id, startTimestamp: 1_800_000_000, tournament: { name: 'Süper Lig' },
    homeTeam: { id: 3052, name: 'Fenerbahçe' }, awayTeam: { id: 3061, name: 'Konyaspor' }
}) as MatchData;
const dashboard = (id: number, liveMatchState: LiveMatchState = 'countdown', liveMatchData: LiveMatchData | null = null) => (
    <Dashboard
        matchData={match(id)} next3Matches={[]} loading={false} onRetry={undefined} errorMessage={null} seasonState="active" season={null}
        liveMatchState={liveMatchState} liveMatchData={liveMatchData} onCountdownEnd={vi.fn()}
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

    it('keeps the lineups near the match card, below the reactions, until the match ends', () => {
        const { rerender } = render(dashboard(1));
        publish(1, true);
        expect(isOnTop()).toBe(true);
        expect(screen.getByRole('button', { name: /İlk 11’ler Açıklandı/ })).toBeVisible();
        rerender(dashboard(1, 'in'));
        expect(isOnTop()).toBe(true);
        expect(screen.queryByText(/Açıklandı/)).toBeNull();
        expect(screen.getByText('MatchReactions').compareDocumentPosition(screen.getByRole('button', { name: /İlk 11/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        rerender(dashboard(1, 'post'));
        expect(isOnTop()).toBe(false);
    });
});

describe('Dashboard lineups during the match', () => {
    const live = (lineups: unknown) => ({ matchState: 'in', lineups }) as LiveMatchData;
    const card = () => screen.queryByRole('button', { name: /İlk 11/ });

    it('leaves them to the match centre, and keeps them while a side is missing there', () => {
        const { rerender } = render(dashboard(1, 'in', live({ home: side, away: side })));
        publish(1, true);
        expect(card()).toBeNull();
        rerender(dashboard(1, 'in', live({ home: side, away: null })));
        expect(card()).toBeVisible();
        rerender(dashboard(1, 'in', live(null)));
        expect(card()).toBeVisible();
        rerender(dashboard(1, 'post', live({ home: side, away: side })));
        expect(card()).toBeVisible();
    });
});

describe('Dashboard order', () => {
    const sections = () => screen.getAllByTestId('section').map((section) => section.textContent);
    const CLUB_NEWS = ['FanPolls', 'Birthdays', 'NationalMatches', 'Transfers', 'NextMatchesPanel'];

    it('keeps the opponent on top until kickoff, and brings both predictions up with the lineups', () => {
        render(dashboard(1));
        expect(sections()).toEqual([
            'MatchReactions', 'OpponentAnalysis', 'ScorePrediction result', 'XiPredictionCard result', 'ManOfTheMatch',
            'ScorePrediction next match', 'XiPredictionCard next match', ...CLUB_NEWS
        ]);
        const score = screen.getByText('ScorePrediction next match');
        publish(1, true);
        expect(sections()).toEqual([
            'MatchReactions', 'OpponentAnalysis', 'XiPredictionCard next match', 'ScorePrediction next match',
            'ScorePrediction result', 'XiPredictionCard result', 'ManOfTheMatch', ...CLUB_NEWS
        ]);
        // The same card moved, so a score being chosen is not lost.
        expect(screen.getByText('ScorePrediction next match')).toBe(score);
        const lineups = screen.getByRole('button', { name: /İlk 11’ler Açıklandı/ });
        expect(screen.getByText('OpponentAnalysis').compareDocumentPosition(lineups) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(lineups.compareDocumentPosition(screen.getByText('XiPredictionCard next match')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it.each(['in', 'post'] as const)('keeps club news below the sections of the match (%s)', (state) => {
        render(dashboard(1, state));
        expect(screen.getAllByTestId('section').map((section) => section.textContent)).toEqual([
            'MatchReactions', 'ScorePrediction result', 'XiPredictionCard result', 'ManOfTheMatch',
            'OpponentAnalysis', 'ScorePrediction next match', 'XiPredictionCard next match',
            'FanPolls', 'Birthdays', 'NationalMatches', 'Transfers', 'NextMatchesPanel'
        ]);
    });
});
