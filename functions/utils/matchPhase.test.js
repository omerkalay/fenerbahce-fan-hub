import { describe, expect, it } from 'vitest';
import matchPhase from './matchPhase.js';

const { isLateMatchStillOpen, isUnplayedMatch } = matchPhase;
const HOUR = 60 * 60 * 1000;

describe('isUnplayedMatch', () => {
    it('spots postponed and abandoned matches that read as finished', () => {
        expect(isUnplayedMatch({ state: 'post', completed: false, name: 'STATUS_POSTPONED' })).toBe(true);
        expect(isUnplayedMatch({ state: 'post', completed: true })).toBe(false);
        expect(isUnplayedMatch({ state: 'post' })).toBe(false);
        expect(isUnplayedMatch({ state: 'in', completed: false })).toBe(false);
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
