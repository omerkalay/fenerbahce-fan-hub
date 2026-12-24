import { describe, expect, it } from 'vitest';
import { buildFanProfile, findBestMonth, formatHitRate, getSeasonMonthKeys } from './fanProfile';

const score = {
    a: { name: 'Ömer K.', points: 12, exact: 2, outcome: 6, played: 12, streak: 3, bestStreak: 4 },
    b: { name: 'Ayşe Y.', points: 4, exact: 0, outcome: 4, played: 5, streak: 0, bestStreak: 1 }
};
const xi = { b: { name: 'Ayşe Y.', points: 20, correct: 17, perfect: 0, best: 10, played: 2 } };

describe('buildFanProfile', () => {
    it('sums up a fan like the overall table does', () => {
        expect(buildFanProfile('b', score, xi, null)).toMatchObject({ rank: 1, points: 14, played: 5, known: 4, exact: 0, xiAverage: 8.5, badges: [], full: true });
        const first = buildFanProfile('a', score, xi, { a: { name: 'Ömer K.', points: 10 } });
        expect(first).toMatchObject({ rank: 1, points: 22, known: 8, streak: 3, bestStreak: 4, xiAverage: null });
        expect(first.badges.map((badge) => badge.id)).toEqual(['first-exact', 'streak-3', 'loyal', 'leader']);
    });

    it('keeps an unknown fan empty', () => {
        expect(buildFanProfile('x', null, null, null)).toMatchObject({ rank: null, points: 0, played: 0, badges: [], full: false });
    });
});

describe('formatHitRate', () => {
    it('shows a percentage only once there are enough matches', () => {
        expect(formatHitRate({ known: 0, played: 0 })).toBe('-');
        expect(formatHitRate({ known: 1, played: 2 })).toBe('1/2');
        expect(formatHitRate({ known: 8, played: 12 })).toBe('%67');
    });
});

describe('best month', () => {
    it('lists the season months up to today', () => {
        expect(getSeasonMonthKeys(2026, Date.UTC(2027, 0, 10))).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
        expect(getSeasonMonthKeys(2026, Date.UTC(2028, 0, 10))).toHaveLength(12);
    });

    it('counts half of the lineup points and prefers the later month on a tie', () => {
        const month = (key: string, points: number, xiPoints = 0) => ({ key, score: { points, played: 1 }, xi: xiPoints ? { points: xiPoints, played: 1 } : null });
        expect(findBestMonth([month('2026-10', 5), month('2026-11', 3, 9), month('2026-12', 6)])).toEqual({ key: '2026-11', points: 7.5 });
        expect(findBestMonth([month('2026-10', 5), month('2026-11', 5)])?.key).toBe('2026-11');
        expect(findBestMonth([month('2026-10', 0), { key: '2026-11', score: null, xi: null }])).toBeNull();
    });
});
