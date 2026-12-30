import { describe, expect, it } from 'vitest';
import type { LeagueMatch, StandingsRow } from '../types';
import { getPendingMatches, groupByWeek, pickRaceTeams, projectStandings, rankFixtureDifficulty } from './leagueRace';

const row = (id: string, rank: number, points: number, goalDiff = 0, name = `Team ${id}`): StandingsRow => ({
    team: { id, name, logo: '' },
    rank, points, goalDiff, matches: 10, wins: 0, draws: 0, losses: 0, goalsFor: 20, goalsAgainst: 20 - goalDiff
});

const match = (id: string, home: string, away: string, date: string, score?: [number, number], postponed = false): LeagueMatch => ({
    id, date, timeValid: true, completed: Boolean(score), postponed,
    home: { id: home, name: home, shortName: home },
    away: { id: away, name: away, shortName: away },
    homeGoals: score?.[0] ?? null,
    awayGoals: score?.[1] ?? null
});

const order = (rows: StandingsRow[]) => rows.map((item) => item.team.id);

describe('pickRaceTeams', () => {
    const league = (fenerRank: number) => Array.from({ length: 10 }, (_, index) => (
        row(String(index + 1), index + 1, 40 - index, 0, index + 1 === fenerRank ? 'Fenerbahce' : `Team ${index + 1}`)
    ));

    it.each([
        [1, ['1', '2', '3', '4']],
        [5, ['1', '2', '3', '4', '5']],
        [6, ['1', '2', '3', '4', '5', '6']],
        [9, ['1', '2', '3', '4', '5', '9']]
    ])('keeps Fenerbahçe in the race from rank %i', (rank, expected) => {
        expect(order(pickRaceTeams(league(rank)))).toEqual(expected);
    });
});

describe('groupByWeek', () => {
    it('splits weeks on a repeated team or a long gap and leaves postponed matches last', () => {
        const matches = [
            match('late', 'a', 'd', '2026-12-01T17:00Z', undefined, true),
            match('1', 'a', 'b', '2027-01-15T17:00Z'),
            match('2', 'c', 'd', '2027-01-17T17:00Z'),
            match('3', 'b', 'c', '2027-01-19T17:00Z'),
            match('4', 'e', 'f', '2027-01-23T17:00Z'),
            match('done', 'a', 'b', '2026-10-01T17:00Z', [1, 0])
        ];
        expect(groupByWeek(getPendingMatches(matches)).map((week) => week.map((item) => item.id)))
            .toEqual([['1', '2'], ['3'], ['4'], ['late']]);
    });
});

describe('projectStandings', () => {
    it('keeps the official order until a score is entered', () => {
        const rows = [row('a', 1, 20, 1), row('b', 2, 20, 9)];
        expect(order(projectStandings(rows, [match('1', 'a', 'b', '2027-01-15T17:00Z')], {}))).toEqual(['a', 'b']);
    });

    it('adds the entered result to both teams without changing the source rows', () => {
        const rows = [row('a', 1, 20, 5), row('b', 2, 18, 5), row('c', 3, 10)];
        const result = projectStandings(rows, [match('1', 'c', 'b', '2027-01-15T17:00Z')], { 1: { home: 1, away: 3 } });
        expect(order(result)).toEqual(['b', 'a', 'c']);
        expect(result[0]).toMatchObject({ points: 21, addedPoints: 3, previousRank: 2, rank: 1, matches: 11, wins: 1, goalDiff: 7, goalsFor: 23 });
        expect(result[2]).toMatchObject({ points: 10, losses: 1, goalDiff: -2 });
        expect(rows[1].points).toBe(18);
    });

    it('ignores an entry once the match has a real result', () => {
        const rows = [row('a', 1, 20), row('b', 2, 18)];
        const result = projectStandings(rows, [match('1', 'a', 'b', '2027-01-15T17:00Z', [0, 0])], { 1: { home: 0, away: 5 } });
        expect(result.map((item) => item.points)).toEqual([20, 18]);
    });

    it('uses goal difference while the head-to-head is unfinished, then the head-to-head', () => {
        const rows = [row('a', 1, 20, 2), row('b', 2, 17, 9), row('c', 3, 1)];
        const first = match('1', 'b', 'a', '2026-09-01T17:00Z', [0, 1]);
        const second = match('2', 'a', 'b', '2027-02-01T17:00Z');
        const other = match('3', 'b', 'c', '2027-01-15T17:00Z');
        expect(order(projectStandings(rows, [first, other, second], { 3: { home: 1, away: 0 } }))).toEqual(['b', 'a', 'c']);

        const afterDraw = projectStandings(
            [rows[0], { ...rows[1], points: 17 }, rows[2]],
            [first, other, second],
            { 2: { home: 0, away: 0 }, 3: { home: 1, away: 0 } }
        );
        expect(afterDraw.map((item) => item.points)).toEqual([21, 21, 1]);
        expect(order(afterDraw)).toEqual(['a', 'b', 'c']);
    });
});

describe('rankFixtureDifficulty', () => {
    const rows = [row('a', 1, 25), row('b', 2, 20), row('c', 7, 10), row('d', 8, 5)];
    const matches = [
        match('1', 'a', 'c', '2027-01-15T17:00Z'),
        match('2', 'd', 'a', '2027-01-22T17:00Z'),
        match('3', 'b', 'a', '2026-12-01T17:00Z', [0, 1]),
        match('4', 'b', 'a', '2027-01-29T17:00Z')
    ];

    it('sorts by the points per match of the opponents left', () => {
        const runs = rankFixtureDifficulty(rows.slice(0, 2), rows, matches);
        expect(runs.map(({ team, topSix, home }) => [team.id, topSix, home])).toEqual([['b', 1, 1], ['a', 1, 1]]);
        expect(runs[0].average).toBeCloseTo(2.5);
        expect(runs[1].average).toBeCloseTo((1 + 0.5 + 2) / 3);
    });

    it('stays away early in the season and once nothing is left', () => {
        expect(rankFixtureDifficulty(rows, rows.map((item) => ({ ...item, matches: 4 })), matches)).toEqual([]);
        expect(rankFixtureDifficulty(rows, rows, [matches[2]])).toEqual([]);
    });
});
