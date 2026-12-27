import { describe, expect, it } from 'vitest';
import type { StandingsRow } from '../types';
import { listPlayoffPairs } from './playoffOpponents';

/** Clubs t1 to t36 in table order, with Fenerbahçe at the given rank. */
const table = (ownRank: number, size = 36): StandingsRow[] => Array.from({ length: size }, (_, index) => {
    const id = index + 1 === ownRank ? '436' : `t${index + 1}`;
    return { team: { id, name: id, logo: '' }, rank: index + 1, points: 0, matches: 6, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0 };
});
const even = new Array<number>(36).fill(1 / 36);
const rivals = (ownRank: number) => Object.fromEntries(listPlayoffPairs(table(ownRank), even).map(({ place, opponents }) => [place, opponents.map(({ id }) => id)]));

describe('listPlayoffPairs', () => {
    it('pairs the places the way UEFA draws them', () => {
        expect(rivals(30)).toEqual({
            9: ['t22', 't23'], 11: ['t20', 't21'], 13: ['t18', 't19'], 15: ['t16', 't17'],
            17: ['t15', 't16'], 19: ['t13', 't14'], 21: ['t11', 't12'], 23: ['t9', 't10']
        });
    });

    it('never lists Fenerbahçe as their own opponent and marks today’s place', () => {
        for (let rank = 1; rank <= 36; rank += 1) expect(Object.values(rivals(rank)).flat()).not.toContain('436');
        expect(rivals(17)[17]).toEqual(['t15', 't16']);
        expect(rivals(17)[15]).toEqual(['t16', 't18']);
        for (const rank of [17, 18]) {
            expect(listPlayoffPairs(table(rank), even).filter(({ isCurrent }) => isCurrent).map(({ place }) => place)).toEqual([17]);
        }
    });

    it('adds up both places and leaves out the ones that cannot happen', () => {
        const places = new Array<number>(36).fill(0);
        places[16] = 0.6;
        places[17] = 0.3;
        places[5] = 0.1;
        const pairs = listPlayoffPairs(table(17), places);
        expect(pairs).toHaveLength(1);
        expect(pairs[0].place).toBe(17);
        expect(pairs[0].chance).toBeCloseTo(0.9);
    });

    it('stays empty without Fenerbahçe or a full table', () => {
        expect(listPlayoffPairs(table(0), even)).toEqual([]);
        expect(listPlayoffPairs(table(3, 18), even)).toEqual([]);
    });
});
