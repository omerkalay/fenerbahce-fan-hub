import { describe, expect, it } from 'vitest';
import { buildTableView, mergePlayedMatches, pickBigMatches } from './tableViews';
import type { LeagueMatch, LiveLeagueMatch, StandingsRow } from '../types';

const row = (id: string, rank: number): StandingsRow => ({
    team: { id, name: id, logo: '' }, rank, points: 0, matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0
});
const match = (id: string, home: string, away: string, homeGoals: number | null, awayGoals: number | null): LeagueMatch => ({
    id, date: `2026-10-0${id}T17:00Z`, timeValid: true, postponed: false, completed: homeGoals !== null,
    home: { id: home, name: home, shortName: home }, away: { id: away, name: away, shortName: away }, homeGoals, awayGoals
});
const rows = [row('7648', 1), row('432', 2), row('436', 3)];
const season = [match('1', '436', '432', 2, 0), match('2', '432', '7648', 3, 0), match('3', '7648', '436', 1, 1), match('4', '432', '436', null, null)];
const summarize = (table: StandingsRow[]) => table.map(({ team, matches, goalDiff, points }) => [team.id, matches, goalDiff, points]);

describe('buildTableView', () => {
    it('counts only home, away or big matches', () => {
        const played = mergePlayedMatches(season, []);
        expect(summarize(buildTableView(rows, played, 'home'))).toEqual([['432', 1, 3, 3], ['436', 1, 2, 3], ['7648', 1, 0, 1]]);
        expect(summarize(buildTableView(rows, played, 'away'))).toEqual([['436', 1, 0, 1], ['432', 1, -2, 0], ['7648', 1, -3, 0]]);
        expect(summarize(buildTableView(rows, played, 'big'))).toEqual([['436', 1, 2, 3], ['432', 1, -2, 0]]);
        expect(pickBigMatches(played).map(({ id }) => id)).toEqual(['1']);
    });

    it('counts a running match, but not one that has not started', () => {
        const live = { ...season[3], homeGoals: 1, awayGoals: 0, state: 'live', clock: "10'", homeLogo: null, awayLogo: null } as LiveLeagueMatch;
        expect(mergePlayedMatches(season, [live])).toHaveLength(4);
        expect(mergePlayedMatches(season, [{ ...live, homeGoals: null, awayGoals: null, state: 'pre' }])).toHaveLength(3);
    });
});
