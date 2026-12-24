import { describe, expect, it } from 'vitest';
import { rowsAroundFenerbahce } from './standings';
import type { StandingsRow } from '../types';

const table = (fenerbahceRank: number, size = 18): StandingsRow[] => Array.from({ length: size }, (_, index) => ({
    team: { id: String(index), name: index + 1 === fenerbahceRank ? 'Fenerbahçe' : `Takım ${index + 1}`, logo: '' },
    rank: index + 1, points: 0, matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0,
}));
const ranks = (rank: number, size?: number) => rowsAroundFenerbahce(table(rank, size)).map((row) => row.rank);

describe('rowsAroundFenerbahce', () => {
    it('keeps Fenerbahçe in the middle, and five rows at both ends of the table', () => {
        expect(ranks(6)).toEqual([4, 5, 6, 7, 8]);
        expect(ranks(1)).toEqual([1, 2, 3, 4, 5]);
        expect(ranks(18)).toEqual([14, 15, 16, 17, 18]);
        expect(ranks(2, 3)).toEqual([1, 2, 3]);
    });

    it('is empty when Fenerbahçe is not in the table', () => {
        expect(ranks(99)).toEqual([]);
    });
});
