import { describe, expect, it } from 'vitest';
import type { LeagueMatch, StandingsRow } from '../types';
import { calculateTitleChances, calculateTitleHistory, formatChance, listEnoughForTitle } from './titleChances';

const TEAMS = ['Fenerbahce', 'Galatasaray', 'Besiktas', 'Goztepe', 'Konyaspor', 'Rizespor'];
const DAY = 86_400_000;

/** A double round robin, one match a day; Fenerbahçe beat everyone by the given score. */
const season = (start: string, played: number, ownGoals: number): LeagueMatch[] => TEAMS
    .flatMap((home) => TEAMS.filter((away) => away !== home).map((away) => [home, away]))
    .map(([home, away], index) => {
        const completed = index < played;
        const goals = (team: string) => (team === 'Fenerbahce' ? ownGoals : 1);
        return {
            id: `${start}-${index}`, date: new Date(Date.parse(start) + index * 4 * DAY).toISOString(),
            timeValid: true, completed, postponed: false,
            home: { id: home, name: home, shortName: home }, away: { id: away, name: away, shortName: away },
            homeGoals: completed ? goals(home) : null, awayGoals: completed ? goals(away) : null
        };
    });
const rows = (points: Record<string, number> = {}, matches = -1) => TEAMS.map((name, index) => ({
    team: { id: name, name, logo: '' }, rank: index + 1, points: points[name] ?? 0, matches
}) as StandingsRow);
const FEW = 2000;
const last = season('2025-08-01', 30, 1);
const run = (matches: LeagueMatch[], table = rows()) => calculateTitleChances(table, matches, last, undefined, FEW);

describe('calculateTitleChances', () => {
    it('counts every place once and rewards a win in the next match', async () => {
        const result = (await run(season('2026-08-01', 7, 1)))!;
        expect(result.places.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
        expect(result.now.title).toBe(result.places[0]);
        expect(result.remaining).toBe(23);
        expect(result.next!.win.title).toBeGreaterThan(result.next!.draw.title);
        expect(result.next!.draw.title).toBeGreaterThan(result.next!.loss.title);
    });

    it('follows the title chance match by match up to today', async () => {
        const matches = season('2026-08-01', 7, 4);
        const history = (await calculateTitleHistory(rows(), matches, last, 0.9, undefined, 300))!;
        expect(history).toHaveLength(6);
        expect(history[4]).toBeGreaterThan(history[0]);
        expect(history[5]).toBe(0.9);
        expect(await calculateTitleHistory(rows(), season('2026-08-01', 0, 1), last, 0.2)).toEqual([]);
    });

    it('gives the same numbers for the same results and more after good ones', async () => {
        const good = (await run(season('2026-08-01', 5, 4)))!;
        expect(await run(season('2026-08-01', 5, 4))).toEqual(good);
        expect(good.now.title).toBeGreaterThan((await run(season('2026-08-01', 5, 0)))!.now.title);
    });

    it('keeps some doubt until the points settle it', async () => {
        // Fenerbahçe win every match by six: safe before the last one, but not half way.
        const early = (await run(season('2026-08-01', 14, 6)))!;
        expect(formatChance(early.now.title)).toBe('>%99');
        expect(Math.max(...early.places)).toBeLessThan(1);
        expect(formatChance((await run(season('2026-08-01', 7, 0)))!.now.title)).toBe('<%1');

        const safe = (await run(season('2026-08-01', 27, 6)))!;
        expect(safe.remaining).toBe(3);
        expect(safe.now).toEqual({ title: 1, topFour: 1 });
    });

    it('settles once nothing can change', async () => {
        expect((await run(season('2026-08-01', 30, 4)))!.now).toEqual({ title: 1, topFour: 1 });
    });

    it('puts the matches between level teams before the goal difference', async () => {
        // Fenerbahçe and Galatasaray end level; we won the first meeting, they have the better goal difference.
        const scores: Record<string, [number, number]> = {
            'Fenerbahce-Galatasaray': [1, 0], 'Galatasaray-Fenerbahce': [0, 0],
            'Galatasaray-Goztepe': [6, 0], 'Goztepe-Galatasaray': [0, 6],
            'Fenerbahce-Goztepe': [1, 0], 'Goztepe-Fenerbahce': [0, 0]
        };
        const three = season('2026-08-01', 30, 1).filter(({ home, away }) => `${home.id}-${away.id}` in scores)
            .map((match) => {
                const [homeGoals, awayGoals] = scores[`${match.home.id}-${match.away.id}`];
                return { ...match, homeGoals, awayGoals };
            });
        // Fenerbahçe 8 points, Galatasaray 7; one point taken off makes them level.
        const table = rows({ Fenerbahce: 7, Galatasaray: 7, Goztepe: 1 }, 4);
        expect((await run(three, table))!.now.title).toBe(1);
        // A match that cannot change the top leaves no doubt either.
        const open = { ...season('2026-08-01', 0, 1).find(({ home, away }) => home.id === 'Goztepe' && away.id === 'Konyaspor')!, id: 'open' };
        expect((await run([...three, open], table))!.now.title).toBe(1);
    });

    it('takes a point deduction from the table when both know the same matches', async () => {
        const matches = season('2026-08-01', 30, 4);
        const drawn = Object.fromEntries(TEAMS.map((name) => [name, 8]));
        expect((await run(matches, rows({ ...drawn, Fenerbahce: 0 }, 10)))!.now.title).toBe(0);
        expect((await run(matches, rows({ ...drawn, Fenerbahce: 0 }, 9)))!.now.title).toBe(1);
    });

    it('stops when the caller leaves and needs last season', async () => {
        const matches = season('2026-08-01', 7, 1);
        expect(await calculateTitleChances(rows(), matches, last, () => true, FEW)).toBeNull();
        expect(await calculateTitleChances(rows(), matches, [], undefined, FEW)).toBeNull();
    });
});

it('writes chances without a false zero or hundred', () => {
    expect([0, 0.004, 0.07, 0.995, 1].map(formatChance)).toEqual(['%0', '<%1', '%7', '>%99', '%100']);
});

describe('listEnoughForTitle', () => {
    it('lists a few totals up to the one that is nearly always enough', () => {
        const byPoints = new Map(Array.from({ length: 21 }, (_, index): [number, number[]] => [60 + index, [index * 5, 100 - index * 5]]));
        const enough = listEnoughForTitle(byPoints, 2100);
        expect(enough.map(({ points }) => points)).toEqual([64, 68, 72, 76, 80]);
        expect(enough[4].title).toBeGreaterThan(0.99);
        expect(listEnoughForTitle(new Map([[40, [0, 500]]]), 2100)).toEqual([]);
    });

    it('comes with the points and matches of today', async () => {
        const result = (await run(season('2026-08-01', 7, 4)))!;
        expect(result.points).toBe(18);
        expect(result.ownRemaining).toBe(4);
        expect(result.enough.length).toBeGreaterThan(0);
    });
});
