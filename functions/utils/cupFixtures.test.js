import { describe, expect, it } from 'vitest';
import cupFixtures from './cupFixtures.js';

const {
    isTurkeyCupMatch,
    mergeCupFixtureMatches,
    mergeCupFixturesIntoCache,
    shouldFetchCupResults
} = cupFixtures;

const buildMatch = ({
    id,
    timestamp,
    tournamentId = 96,
    tournamentName = 'Türkiye Kupası',
    status = { type: 'notstarted', code: 0 }
}) => ({
    id,
    startTimestamp: timestamp,
    tournament: {
        uniqueTournament: { id: tournamentId, name: tournamentName }
    },
    status
});

describe('cupFixtures', () => {
    it('recognizes the tournament id and localized name fallbacks', () => {
        expect(isTurkeyCupMatch(buildMatch({ id: 1, timestamp: 1_800_000_000 }))).toBe(true);
        expect(isTurkeyCupMatch(buildMatch({
            id: 2,
            timestamp: 1_800_000_000,
            tournamentId: 999,
            tournamentName: 'Türkiye Kupası'
        }))).toBe(true);
        expect(isTurkeyCupMatch(buildMatch({
            id: 3,
            timestamp: 1_800_000_000,
            tournamentId: 999,
            tournamentName: 'Turkish Cup'
        }))).toBe(true);
        expect(isTurkeyCupMatch(buildMatch({
            id: 4,
            timestamp: 1_800_000_000,
            tournamentId: 52,
            tournamentName: 'Trendyol Süper Lig'
        }))).toBe(false);
    });

    it('merges updates by id, preserves old fixtures, and sorts chronologically', () => {
        const first = buildMatch({ id: 10, timestamp: Date.UTC(2026, 11, 15) / 1000 });
        const second = buildMatch({ id: 11, timestamp: Date.UTC(2027, 1, 10) / 1000 });
        const completedSecond = buildMatch({
            id: 11,
            timestamp: Date.UTC(2027, 1, 10) / 1000,
            status: { type: 'finished', code: 100 }
        });

        const merged = mergeCupFixtureMatches([second], [first, completedSecond], 2026);

        expect(merged.map(({ id }) => id)).toEqual([10, 11]);
        expect(merged[1].status.type).toBe('finished');
    });

    it('stores current-and-later coverage without discarding an existing fixture', () => {
        const existing = buildMatch({ id: 20, timestamp: Date.UTC(2026, 11, 15) / 1000 });
        const incoming = buildMatch({ id: 21, timestamp: Date.UTC(2027, 1, 10) / 1000 });
        const cache = {
            cupFixtures: {
                2026: { source: 'SofaScore', seasonStartYear: 2026, lastUpdate: 1, matches: [existing] }
            }
        };

        const updated = mergeCupFixturesIntoCache(cache, [incoming], {
            seasonStartYear: 2026,
            now: 2
        });

        expect(updated.cupFixtures[2026]).toMatchObject({
            source: 'SofaScore',
            seasonStartYear: 2026,
            lastUpdate: 2
        });
        expect(updated.cupFixtures[2026].matches.map(({ id }) => id)).toEqual([20, 21]);
    });

    it('keeps the Süper Kupa match next to the Türkiye Kupası ones', () => {
        const superCup = buildMatch({ id: 40, timestamp: Date.UTC(2027, 0, 5) / 1000, tournamentId: 505, tournamentName: 'TFF Süper Kupa' });
        const league = buildMatch({ id: 41, timestamp: Date.UTC(2027, 0, 16) / 1000, tournamentId: 52, tournamentName: 'Trendyol Süper Lig' });
        const uefa = buildMatch({ id: 42, timestamp: Date.UTC(2027, 0, 20) / 1000, tournamentId: 465, tournamentName: 'UEFA Super Cup' });

        expect(mergeCupFixtureMatches([], [league, superCup, uefa], 2026).map(({ id }) => id)).toEqual([40]);
        expect(isTurkeyCupMatch(superCup)).toBe(false);
    });

    it('keeps the kicks counted live only for a match that can have ended with them', () => {
        const timestamp = Date.UTC(2027, 0, 5) / 1000;
        const play = (code, home, away, winnerCode) => ({
            ...buildMatch({ id: 12, timestamp, status: { type: 'finished', code } }), homeScore: home, awayScore: away, winnerCode
        });
        const known = play(120, { current: 1, display: 1, penalties: 3 }, { current: 1, display: 1, penalties: 4 }, 2);
        const read = (answer) => {
            const [{ homeScore, awayScore }] = mergeCupFixtureMatches([known], [answer], 2026);
            return [homeScore.display, awayScore.display, homeScore.penalties, awayScore.penalties];
        };
        expect(read(play(120, { current: 4 }, { current: 5 }))).toEqual([1, 1, 3, 4]);
        expect(read(play(120, { current: 1 }, { current: 1 }, 2))).toEqual([1, 1, 3, 4]);
        expect(read(play(120, { current: 1, display: 1, penalties: 3 }, { current: 1, display: 1, penalties: 3 }, 2))).toEqual([1, 1, 3, 4]);
        expect(read(play(100, { current: 2 }, { current: 1 }, 1))).toEqual([2, 1, undefined, undefined]);
        expect(read(play(120, { current: 1, penalties: 5 }, { current: 1, penalties: 4 }, 1))).toEqual([1, 1, 5, 4]);
        expect(read(play(100, { current: 1, penalties: 0 }, { current: 2, penalties: 0 }, 2))).toEqual([1, 2, undefined, undefined]);
    });

    it('requests result refresh only for started, unfinished cup fixtures', () => {
        const started = buildMatch({ id: 30, timestamp: 1_800_000_000 });
        const finished = buildMatch({
            id: 31,
            timestamp: 1_800_000_000,
            status: { type: 'finished', code: 100 }
        });

        expect(shouldFetchCupResults([started], 1_800_000_001_000)).toBe(true);
        expect(shouldFetchCupResults([finished], 1_800_000_001_000)).toBe(false);
    });
});
