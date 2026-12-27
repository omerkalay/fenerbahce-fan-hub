import { describe, expect, it } from 'vitest';
import type { LeagueMatch } from '../types';
import { calculateEuropeChances } from './europeChances';

const TEAMS = ['436', ...Array.from({ length: 35 }, (_, index) => `t${index}`)];
const FEW = 1500;

/** Eight rounds of 36 clubs; Fenerbahçe finish the played ones with the given score. */
const phase = (year: number, rounds: number, own: [number, number]): LeagueMatch[] => Array.from({ length: 8 }, (_, round) => (
    Array.from({ length: 18 }, (_, pair) => {
        const [home, away] = [TEAMS[pair], TEAMS[18 + (pair + round) % 18]];
        const completed = round < rounds;
        const [homeGoals, awayGoals] = home === '436' ? own : [(pair + round) % 3, (pair * 2 + round) % 3];
        return {
            id: `${year}-${round}-${pair}`, date: new Date(Date.UTC(year, 8, 1 + round * 14)).toISOString(), timeValid: true, completed, postponed: false,
            home: { id: home, name: home, shortName: home }, away: { id: away, name: away, shortName: away },
            homeGoals: completed ? homeGoals : null, awayGoals: completed ? awayGoals : null
        };
    })
)).flat();
const last = phase(2025, 8, [1, 1]);
const run = (matches: LeagueMatch[], previous = last, cancelled = false) => calculateEuropeChances([], matches, previous, () => cancelled, FEW);

describe('calculateEuropeChances', () => {
    it('counts every place once and rewards a better result in the next match', async () => {
        const result = (await run(phase(2026, 6, [1, 1])))!;
        expect(result.places.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
        expect(result).toMatchObject({ points: 6, ownRemaining: 2, remaining: 36 });
        expect(result.next!.win.top24).toBeGreaterThan(result.next!.draw.top24);
        expect(result.next!.draw.top24).toBeGreaterThan(result.next!.loss.top24);
    });

    it('shows how many points are enough, up to the first safe total', async () => {
        const { enough } = (await run(phase(2026, 6, [1, 1])))!;
        expect(enough.length).toBeGreaterThan(0);
        expect(enough.slice(0, -1).every(({ top24 }) => top24 >= 0.01 && top24 <= 0.99)).toBe(true);
        expect(enough[enough.length - 1].points).toBeLessThanOrEqual(12);
    });

    it('lets goal difference decide between level teams', async () => {
        const heavy = (await run(phase(2026, 7, [0, 5])))!;
        const narrow = (await run(phase(2026, 7, [0, 1])))!;
        expect(narrow.points).toBe(heavy.points);
        expect(narrow.now.top24).toBeGreaterThanOrEqual(heavy.now.top24);
    });

    it('never promises a certain place while matches are left', async () => {
        const { now } = (await run(phase(2026, 7, [4, 0])))!;
        expect(now.top24).toBeLessThan(1);
        expect(now.top24).toBeGreaterThan(0.99);
    });

    it('has nothing to count after the last round, without last season or once closed', async () => {
        expect(await run(phase(2026, 8, [1, 1]))).toBeNull();
        expect(await run(phase(2026, 6, [1, 1]), [])).toBeNull();
        expect(await run(phase(2026, 6, [1, 1]), last, true)).toBeNull();
    });
});
