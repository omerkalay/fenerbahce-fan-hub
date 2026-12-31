import { describe, expect, it } from 'vitest';
import matchPhase from './matchPhase.js';

const { describeEspnBreak, isLateMatchStillOpen, isScoreMissing, isUnplayedMatch } = matchPhase;
const HOUR = 60 * 60 * 1000;

describe('isUnplayedMatch', () => {
    it('spots postponed and abandoned matches that read as finished', () => {
        expect(isUnplayedMatch({ state: 'post', completed: false, name: 'STATUS_POSTPONED' })).toBe(true);
        expect(isUnplayedMatch({ state: 'post', completed: true })).toBe(false);
        expect(isUnplayedMatch({ state: 'post' })).toBe(false);
        expect(isUnplayedMatch({ state: 'in', completed: false })).toBe(false);
    });
});

describe('isScoreMissing', () => {
    it('only wants a score once the match has started', () => {
        expect(isScoreMissing({ matchState: 'in', homeScore: '1' })).toBe(true);
        expect(isScoreMissing({ matchState: 'post', homeScore: '', awayScore: '0' })).toBe(true);
        expect(isScoreMissing({ matchState: 'in', homeScore: '0', awayScore: 2 })).toBe(false);
        expect(isScoreMissing({ matchState: 'pre' })).toBe(false);
    });
});

describe('isLateMatchStillOpen', () => {
    const matchTime = Date.UTC(2026, 11, 20, 17);
    const scheduledMatch = {
        id: 1,
        startTimestamp: matchTime / 1000,
        homeTeam: { name: 'Fenerbahçe' },
        awayTeam: { name: 'Konyaspor' }
    };
    const liveMatch = {
        matchId: 'espn-1',
        date: new Date(matchTime).toISOString(),
        matchState: 'in',
        homeTeam: { name: 'Fenerbahce' },
        awayTeam: { name: 'Konyaspor' }
    };
    const check = (overrides) => isLateMatchStillOpen({
        liveMatch, scheduledMatch, matchTime, now: matchTime + 3.5 * HOUR, ...overrides
    });

    it('keeps polling a match that started late, up to five hours', () => {
        expect(check()).toBe(true);
        expect(check({ now: matchTime + 5 * HOUR })).toBe(false);
    });

    it('stays closed without a running record or before kickoff', () => {
        expect(check({ liveMatch: null })).toBe(false);
        expect(check({ liveMatch: { ...liveMatch, matchState: 'pre' } })).toBe(false);
        expect(check({ now: matchTime - 2 * HOUR })).toBe(false);
    });
});

describe('breaks around extra time', () => {
    it.each([
        ['STATUS_HALFTIME', 1, {}],
        ['STATUS_END_OF_REGULATION', 2, { statusDetail: 'Extra Time Break', displayClock: "90'" }],
        ['STATUS_OVERTIME', 3, {}],
        ['STATUS_HALFTIME_ET', 3, { statusDetail: 'Extra Time Break', displayClock: "105'" }],
        ['STATUS_SHOOTOUT', 5, { statusDetail: 'Penalties', displayClock: "120'" }]
    ])('%s in period %i', (name, period, expected) => {
        expect(describeEspnBreak({ period, type: { name, state: 'in' } })).toEqual(expected);
    });

    it('leaves a finished match as ESPN describes it', () => {
        expect(describeEspnBreak({ period: 5, type: { name: 'STATUS_FINAL_PEN', state: 'post' } })).toEqual({});
    });
});
