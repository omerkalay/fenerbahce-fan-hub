import { describe, expect, it } from 'vitest';
import type { Player } from '../types';
import { formatMarketValue, summarizeSquadValue } from './marketValue';

const player = (id: number, marketValue?: number, former = false): Player => ({ id, name: `P${id}`, position: 'M', marketValue, former });

describe('formatMarketValue', () => {
    it('writes millions with one decimal and smaller sums in thousands', () => {
        expect(formatMarketValue(18_600_000)).toBe('18,6 milyon €');
        expect(formatMarketValue(39_000_000)).toBe('39 milyon €');
        expect(formatMarketValue(825_000)).toBe('825 bin €');
        expect(formatMarketValue(999_800)).toBe('1 milyon €');
    });
});

describe('summarizeSquadValue', () => {
    it('sorts by value and leaves out former players and players without a value', () => {
        const { players, total } = summarizeSquadValue([player(1, 5), player(2), player(3, 9), player(4, 50, true)]);
        expect(players.map(({ id }) => id)).toEqual([3, 1]);
        expect(total).toBe(14);
    });
});
