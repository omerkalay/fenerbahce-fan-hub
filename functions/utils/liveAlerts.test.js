import { describe, expect, it } from 'vitest';
import { buildLiveAlertData, planLiveAlerts } from './liveAlerts.js';

const snap = (overrides = {}) => ({
    matchState: 'in',
    statusName: 'STATUS_FIRST_HALF',
    period: 1,
    homeId: '436',
    awayId: '999',
    homeName: 'Fenerbahçe',
    awayName: 'Konyaspor',
    homeScore: '0',
    awayScore: '0',
    events: [],
    ...overrides
});

const baseline = (overrides = {}) => planLiveAlerts({ previous: null, snapshot: snap(overrides), now: 1 }).state;

describe('planLiveAlerts', () => {
    it('only records a baseline on the first snapshot', () => {
        const plan = planLiveAlerts({ previous: null, snapshot: snap({ homeScore: '2' }), now: 1 });
        expect(plan.alerts).toEqual([]);
        expect(plan.state.score).toEqual({ home: 2, away: 0 });
        expect(plan.state.phases.kickoff).toBe(true);
    });

    it('announces kickoff after a pre-match baseline', () => {
        const previous = baseline({ matchState: 'pre', statusName: 'STATUS_SCHEDULED', period: 0 });
        const plan = planLiveAlerts({ previous, snapshot: snap(), now: 2 });
        expect(plan.alerts.map((alert) => alert.kind)).toEqual(['kickoff']);
    });

    it('sends a Fenerbahçe goal with the scorer and minute', () => {
        const previous = baseline();
        const plan = planLiveAlerts({
            previous,
            snapshot: snap({ homeScore: '1', events: [{ isGoal: true, team: '436', player: 'Edin Dzeko', clock: "34'", isPenalty: true }] }),
            now: 2
        });
        expect(plan.alerts).toEqual([{
            kind: 'goal',
            side: 'home',
            title: '⚽ GOOOL! Fenerbahçe',
            body: "Fenerbahçe 1-0 Konyaspor · Edin Dzeko (P) 34'"
        }]);
        expect(plan.state.score).toEqual({ home: 1, away: 0 });
    });

    it('names the opponent for their goal and reports a goal taken back', () => {
        const previous = { ...baseline(), score: { home: 1, away: 1 } };
        const conceded = planLiveAlerts({ previous: baseline(), snapshot: snap({ awayScore: '1' }), now: 2 });
        expect(conceded.alerts[0]).toMatchObject({ kind: 'goal', title: '⚽ Gol: Konyaspor', body: 'Fenerbahçe 0-1 Konyaspor' });

        const disallowed = planLiveAlerts({ previous, snapshot: snap({ homeScore: '1', awayScore: '0' }), now: 3 });
        expect(disallowed.alerts).toEqual([{
            kind: 'disallowed',
            side: 'away',
            title: '❌ Gol iptal edildi',
            body: 'Konyaspor golü geçersiz sayıldı · Fenerbahçe 1-0 Konyaspor'
        }]);
    });

    it('sends half time and full time once', () => {
        const previous = baseline();
        const half = planLiveAlerts({ previous, snapshot: snap({ statusName: 'STATUS_HALFTIME' }), now: 2 });
        expect(half.alerts.map((alert) => alert.kind)).toEqual(['halftime']);
        const again = planLiveAlerts({ previous: half.state, snapshot: snap({ statusName: 'STATUS_HALFTIME' }), now: 3 });
        expect(again.changed).toBe(false);
        expect(again.alerts).toEqual([]);

        const full = planLiveAlerts({ previous: half.state, snapshot: snap({ matchState: 'post', homeScore: '2', period: 2, statusName: 'STATUS_FULL_TIME' }), now: 4 });
        expect(full.alerts.map((alert) => alert.kind)).toEqual(['goal', 'fulltime']);
        expect(full.alerts[1].body).toBe('Fenerbahçe 2-0 Konyaspor · Kazandık! 💛💙');
        expect(planLiveAlerts({ previous: full.state, snapshot: snap({ matchState: 'post', homeScore: '2', period: 2 }), now: 5 }).alerts).toEqual([]);
    });

    it('skips a missed half time once the second half is under way', () => {
        const plan = planLiveAlerts({ previous: baseline(), snapshot: snap({ period: 2, statusName: 'STATUS_SECOND_HALF' }), now: 2 });
        expect(plan.alerts).toEqual([]);
        expect(plan.state.phases.halftime).toBe(true);
    });

    it('names nobody while the goal list is behind the score', () => {
        const previous = { ...baseline(), score: { home: 1, away: 0 } };
        const events = [{ isGoal: true, team: '436', player: 'Edin Dzeko', clock: "34'" }];
        const plan = planLiveAlerts({ previous, snapshot: snap({ homeScore: '2', events }), now: 2 });
        expect(plan.alerts[0].body).toBe('Fenerbahçe 2-0 Konyaspor');
    });

    it('builds a data-only payload', () => {
        expect(buildLiveAlertData({ kind: 'goal', title: 'T', body: 'B' }, 42)).toEqual({
            title: 'T', body: 'B', url: 'https://omerkalay.com/fenerbahce-fan-hub/', type: 'live-goal', matchId: '42'
        });
    });
});
