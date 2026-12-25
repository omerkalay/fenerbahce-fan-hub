import { describe, expect, it } from 'vitest';
import { buildTeamProfile } from './teamProfile';
import type { LeagueMatch, LiveLeagueMatch } from '../types';

const team = (id: string) => ({ id, name: id, shortName: id });
let day = 0;
const match = (home: string, away: string, score?: [number, number], extra: Partial<LeagueMatch> = {}): LeagueMatch => {
    day += 1;
    return {
        id: `m${day}`, date: new Date(Date.UTC(2026, 7, day)).toISOString(), timeValid: true, postponed: false,
        completed: score !== undefined, home: team(home), away: team(away),
        homeGoals: score?.[0] ?? null, awayGoals: score?.[1] ?? null, ...extra
    };
};
const onToday = (item: LeagueMatch, state: LiveLeagueMatch['state'], score: [number, number]): LiveLeagueMatch => ({
    ...item, state, completed: state === 'finished', homeGoals: score[0], awayGoals: score[1],
    clock: state === 'live' ? "58'" : null, homeLogo: null, awayLogo: null
});

const season = [
    match('ts', 'a', [2, 0]), match('b', 'ts', [1, 1]), match('ts', '436', [0, 1]), match('c', 'ts', [0, 3]),
    match('a', 'b', [1, 0]), match('ts', 'd', [1, 0]), match('e', 'ts', [2, 0]), match('ts', 'f'),
    match('g', 'ts', undefined, { postponed: true }), match('ts', 'h'), match('i', 'ts'), match('ts', 'j'), match('436', 'ts')
];

describe('buildTeamProfile', () => {
    it('lists the last five newest first, the next three and the meetings with Fenerbahçe', () => {
        const profile = buildTeamProfile(season, [], 'ts');
        expect(profile.recent.map(({ id }) => id)).toEqual(['m7', 'm6', 'm4', 'm3', 'm2']);
        expect(profile.next.map(({ id }) => id)).toEqual(['m8', 'm10', 'm11']);
        expect(profile.fenerbahce.map(({ id }) => id)).toEqual(['m3', 'm13']);
        expect(profile.home).toEqual({ wins: 2, draws: 0, losses: 1 });
        expect(profile.away).toEqual({ wins: 1, draws: 1, losses: 1 });
        expect(profile.current).toBeNull();
    });

    it('counts the running match in the record but keeps it out of the lists', () => {
        const profile = buildTeamProfile(season, [onToday(season[7], 'live', [2, 1])], 'ts');
        expect(profile.current?.clock).toBe("58'");
        expect(profile.recent[0].id).toBe('m7');
        expect(profile.next[0].id).toBe('m10');
        expect(profile.home.wins).toBe(3);
    });

    it('takes a match that has just ended from today, not from the older season list', () => {
        const profile = buildTeamProfile(season, [onToday(season[7], 'finished', [0, 0])], 'ts');
        expect(profile.recent[0]).toMatchObject({ id: 'm8', homeGoals: 0 });
        expect(profile.home.draws).toBe(1);
    });

    it('has no meetings with itself for Fenerbahçe', () => {
        expect(buildTeamProfile(season, [], '436').fenerbahce).toEqual([]);
    });
});
