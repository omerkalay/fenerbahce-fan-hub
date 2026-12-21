import { describe, expect, it } from 'vitest';
import { rankLeaderboard } from './predictions';
import { buildOverallTable, formatPoints, rankXiLeaderboard, xiPointsFor } from './xiPredictions';

describe('xi prediction helpers', () => {
    it('ranks the İlk 11 table by points, then perfect elevens', () => {
        const ranked = rankXiLeaderboard({
            a: { name: 'A', points: 16, correct: 11, perfect: 1, played: 1 },
            b: { name: 'B', points: 16, correct: 13, perfect: 0, played: 2 },
            c: { name: 'C', points: 0, played: 0 }
        });
        expect(ranked.map((entry) => [entry.uid, entry.rank])).toEqual([['a', 1], ['b', 2]]);
    });

    it('adds half of the İlk 11 points to the overall table', () => {
        const score = rankLeaderboard({ a: { name: 'A', points: 10, exact: 2, played: 4 }, b: { name: 'B', points: 12, exact: 1, played: 4 } });
        const xi = rankXiLeaderboard({ a: { name: 'A', points: 9, played: 1 }, c: { name: 'C', points: 30, played: 3 } });
        const overall = buildOverallTable(score, xi);
        expect(overall.map((entry) => [entry.uid, entry.points, entry.rank])).toEqual([['c', 15, 1], ['a', 14.5, 2], ['b', 12, 3]]);
        expect(formatPoints(14.5)).toBe('14,5');
        expect(formatPoints(12)).toBe('12');
    });

    it('matches the backend bonus rules', () => {
        expect([8, 9, 10, 11].map(xiPointsFor)).toEqual([8, 11, 12, 16]);
    });
});
