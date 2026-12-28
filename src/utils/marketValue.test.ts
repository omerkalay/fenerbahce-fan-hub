import { describe, expect, it } from 'vitest';
import type { Player, SquadValues } from '../types';
import { formatMarketValue, rankLeagueClubs, rankLeaguePlayers, summarizeSquadValue } from './marketValue';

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

describe('league rankings', () => {
    const club = (name: string, updatedAt: number, players: Array<[string, number]>) => ({
        name, updatedAt, total: players.reduce((sum, [, value]) => sum + value, 0), players: players.map(([id, value]) => ({ id, name: id, value }))
    });
    const values: SquadValues = {
        leagueTeamIds: ['1', '2', '3', '4'],
        clubs: { 1: club('Eski', 1, [['a', 50], ['b', 5]]), 2: club('Yeni', 2, [['a', 40], ['c', 40]]), 9: club('Lig dışı', 1, [['x', 900]]) }
    };

    it('ranks league clubs only, once nearly all of them are known', () => {
        expect(rankLeagueClubs(values).map(({ teamId }) => teamId)).toEqual(['2', '1']);
        expect(rankLeagueClubs({ ...values, leagueTeamIds: ['1', '2', '3', '4', '5'] })).toEqual([]);
        expect(rankLeagueClubs(null)).toEqual([]);
    });

    it('lists a transferred player for the newer club and shares places', () => {
        expect(rankLeaguePlayers(values).map(({ id, place, teamName }) => [id, place, teamName])).toEqual([['a', 1, 'Yeni'], ['c', 1, 'Yeni'], ['b', 3, 'Eski']]);
    });
});
