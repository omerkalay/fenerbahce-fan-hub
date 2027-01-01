import { describe, expect, it } from 'vitest';
import cacheRefresh from './cacheRefresh.js';

const {
    createRefreshCache,
    applyMatchFetchSuccess,
    applyMatchFetchFailure
} = cacheRefresh;

describe('cacheRefresh', () => {
    const oldMatch = { id: 10, startTimestamp: 1_800_000_000 };
    const oldSquad = [{ id: 1, name: 'Player' }];
    const oldFinishedMatch = { id: 9 };

    it('starts a refresh without discarding the last good cache', () => {
        const cache = createRefreshCache({
            existingCache: {
                nextMatch: oldMatch,
                next3Matches: [oldMatch],
                lastFinishedMatch: oldFinishedMatch,
                squad: oldSquad,
                lastUpdate: 123,
                seasonState: 'active'
            },
            now: 456,
            referenceDate: new Date('2026-07-17T03:00:00Z')
        });

        expect(cache).toMatchObject({
            nextMatch: oldMatch,
            next3Matches: [oldMatch],
            lastFinishedMatch: oldFinishedMatch,
            squad: oldSquad,
            lastUpdate: 123,
            lastAttempt: 456,
            matchFetchStatus: 'pending',
            seasonState: 'active',
            season: { startYear: 2026, label: '2026/27' }
        });
    });

    it('keeps the last good match data when the provider fails', () => {
        const initial = createRefreshCache({
            existingCache: {
                nextMatch: oldMatch,
                next3Matches: [oldMatch],
                squad: oldSquad,
                lastUpdate: 123,
                seasonState: 'active'
            },
            now: 456
        });

        expect(applyMatchFetchFailure(initial)).toMatchObject({
            nextMatch: oldMatch,
            next3Matches: [oldMatch],
            squad: oldSquad,
            lastUpdate: 123,
            lastAttempt: 456,
            matchFetchStatus: 'error',
            seasonState: 'active'
        });
    });

    it('replaces cached matches only after a successful provider response', () => {
        const newMatches = [
            { id: 21, startTimestamp: 1_900_100_000 },
            { id: 20, startTimestamp: 1_900_000_000 },
            { id: 22, startTimestamp: 1_900_200_000 },
            { id: 23, startTimestamp: 1_900_300_000 }
        ];
        const initial = createRefreshCache({ existingCache: { nextMatch: oldMatch } });
        const refreshed = applyMatchFetchSuccess(initial, newMatches, {
            now: 789,
            referenceDate: new Date('2026-08-01T00:00:00Z')
        });

        expect(refreshed).toMatchObject({
            nextMatch: newMatches[1],
            next3Matches: [newMatches[1], newMatches[0], newMatches[2], newMatches[3]],
            lastUpdate: 789,
            matchFetchStatus: 'ok',
            seasonState: 'active'
        });
    });

    it('places a cup fixture between league fixtures by kickoff time', () => {
        const leagueOne = { id: 30, startTimestamp: 1_900_000_000, tournament: { name: 'Süper Lig' } };
        const cup = { id: 31, startTimestamp: 1_900_050_000, tournament: { name: 'Türkiye Kupası' } };
        const leagueTwo = { id: 32, startTimestamp: 1_900_100_000, tournament: { name: 'Süper Lig' } };

        const refreshed = applyMatchFetchSuccess({}, [leagueTwo, leagueOne, cup]);

        expect(refreshed.next3Matches.map(({ id }) => id)).toEqual([30, 31, 32]);
    });

    it('skips postponed and cancelled matches when picking the next one', () => {
        const event = (id, type) => ({ id, startTimestamp: 1_800_000_000 + id, status: { type } });
        const cache = createRefreshCache({ existingCache: {}, now: 1, referenceDate: new Date('2026-12-24T03:00:00Z') });
        const refreshed = applyMatchFetchSuccess(cache, [event(1, 'postponed'), event(2, 'canceled'), event(3, 'notstarted')]);
        expect(refreshed.nextMatch.id).toBe(3);
        expect(refreshed.next3Matches.map(({ id }) => id)).toEqual([3]);
    });

    it('takes an empty answer for a broken one while a match is still to come', () => {
        const initial = createRefreshCache({ existingCache: { nextMatch: oldMatch } });
        const kickoff = oldMatch.startTimestamp * 1000;
        expect(() => applyMatchFetchSuccess(initial, [], { now: kickoff - 1 })).toThrow();
        const later = [{ id: 'later', startTimestamp: oldMatch.startTimestamp + 1000 }];
        expect(() => applyMatchFetchSuccess(initial, later, { brokenCount: 1, now: kickoff - 1 })).toThrow();
        expect(applyMatchFetchSuccess(initial, later, { now: kickoff - 1 }).nextMatch.id).toBe('later');
        expect(applyMatchFetchSuccess(initial, [oldMatch, ...later], { brokenCount: 1, now: kickoff - 1 }).nextMatch.id).toBe(oldMatch.id);
        expect(applyMatchFetchSuccess(initial, [], { now: kickoff + 6 * 3600_000 })).toMatchObject({ nextMatch: null, matchFetchStatus: 'ok' });
    });

    it('keeps the match being played until its result has settled', () => {
        const kickoff = 1_799_170_200_000;
        const playing = { id: 1, startTimestamp: kickoff / 1000, homeTeam: { name: 'Trabzonspor' }, awayTeam: { name: 'Fenerbahçe' } };
        const coming = [{ id: 2, startTimestamp: kickoff / 1000 + 8 * 86400 }];
        const refresh = (minute, lastFinishedMatch = null) => applyMatchFetchSuccess(
            { nextMatch: playing, lastFinishedMatch }, coming, { now: kickoff + minute * 60_000 }
        );
        expect(refresh(30)).toMatchObject({ nextMatch: { id: 1 }, next3Matches: [{ id: 1 }, { id: 2 }] });
        const finished = { ...playing, startTimestamp: kickoff, finalizedAt: kickoff + 110 * 60_000 };
        expect(refresh(112, finished).nextMatch.id).toBe(1);
        expect(refresh(125, finished).nextMatch.id).toBe(2);
        expect(refresh(301).nextMatch.id).toBe(2);
    });
});
