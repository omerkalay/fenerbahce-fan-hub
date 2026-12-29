// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LiveMatchData, MatchData } from '../types';
import DashboardMatchHero from './DashboardMatchHero';

vi.mock('./TeamLogo', () => ({ default: ({ name }: { name?: string }) => <span>{name} logo</span> }));
vi.mock('./MatchCountdown', () => ({ default: () => <div>Countdown</div> }));

const matchData = {
    id: 1,
    startTimestamp: Math.floor(Date.now() / 1000) + 86_400,
    homeTeam: { id: 3052, name: 'Fenerbahçe', shortName: 'Fenerbahçe' },
    awayTeam: { id: 167, name: 'Olympique Lyonnais', shortName: 'Lyon' },
    tournament: { name: 'UEFA Champions League' },
    roundInfo: { name: 'Playoffs' },
    status: { description: 'Not started', type: 'notstarted' },
} as MatchData;

const renderHero = (useModernUpcomingLayout?: boolean) => render(
    <DashboardMatchHero
        matchData={matchData}
        liveMatchState="countdown"
        liveMatchData={null}
        onCountdownEnd={vi.fn()}
        onOpenDetails={vi.fn()}
        {...(useModernUpcomingLayout === undefined ? {} : { useModernUpcomingLayout })}
    />
);

describe('DashboardMatchHero upcoming layout', () => {
    it('uses the modern countdown layout by default', () => {
        renderHero();

        expect(screen.getByRole('region')).toHaveClass('live-match-hero');
        expect(screen.getByRole('region')).toHaveClass('glass-panel');
        expect(screen.getByText('Countdown')).toBeInTheDocument();
        expect(screen.queryByText('VS')).not.toBeInTheDocument();
        expect(screen.queryByText(/TSİ/)).not.toBeInTheDocument();
    });

    it('keeps the legacy countdown layout available only when explicitly disabled', () => {
        renderHero(false);

        expect(screen.getByRole('region')).toHaveClass('glass-card');
        expect(screen.getByRole('region')).not.toHaveClass('live-match-hero');
    });

    it('lists every goal under the score, however many events follow it', () => {
        const onOpenDetails = vi.fn();
        const substitutions = ['A', 'B', 'C', 'D', 'E'].map((player, index) => ({
            clock: String(60 + index), player, team: '436', type: 'Substitution', isSubstitution: true,
        }));
        render(
            <DashboardMatchHero
                matchData={matchData}
                liveMatchState="in"
                liveMatchData={{
                    matchId: '1',
                    matchState: 'in',
                    displayClock: "68'",
                    homeTeam: { id: '436', name: 'Fenerbahçe', logo: '', score: '2' },
                    awayTeam: { id: '167', name: 'Olympique Lyonnais', logo: '', score: '0' },
                    events: [
                        { clock: '18', player: 'Anderson Talisca', team: '436', type: 'Goal', isGoal: true, assist: 'Marco Asensio' },
                        { clock: '30', player: 'Anderson Talisca', team: '436', type: 'Goal', isGoal: true, isPenalty: true },
                        ...substitutions,
                    ],
                    stats: [],
                } as unknown as LiveMatchData}
                onCountdownEnd={vi.fn()}
                onOpenDetails={onOpenDetails}
            />
        );

        const goals = within(screen.getByRole('list', { name: 'Fenerbahçe golleri ve kırmızı kartları' })).getAllByRole('listitem');
        expect(goals.map((goal) => goal.textContent)).toEqual(["Talisca 18'Asist: Asensio", "Talisca 30' (P)"]);
        expect(screen.getByRole('list', { name: 'Son olaylar' }).children).toHaveLength(3);
        fireEvent.click(screen.getByRole('button', { name: 'Maç merkezini aç' }));
        expect(onOpenDetails).toHaveBeenCalledTimes(1);
    });
});
