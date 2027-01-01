import { describe, expect, it } from 'vitest';
import type { LeagueMatch, LiveLeagueMatch, StandingsRow } from '../types';
import { buildLiveTable, describePlace, getLiveScores, getNextPollDelay, pickRivalMatches, withoutRunningMatches } from './liveTable';

const NOW = Date.parse('2027-01-15T18:00:00Z');
const HOUR = 3_600_000;
const names: Record<string, string> = { 432: 'Galatasaray', 1895: 'Besiktas', 997: 'Trabzonspor', 436: 'Fenerbahce', 9: 'Goztepe' };
const team = (id: string) => ({ id, name: names[id], shortName: names[id] });
const done = (id: string, home: string, away: string, homeGoals: number, awayGoals: number): LeagueMatch => ({
    id, date: `2026-09-0${id}T17:00Z`, timeValid: true, completed: true, postponed: false,
    home: team(home), away: team(away), homeGoals, awayGoals
});
const today = (home: string, away: string, state: LiveLeagueMatch['state'], score: [number, number], hoursAgo = 1): LiveLeagueMatch => ({
    ...done('9', home, away, ...score), id: `${home}-${away}`, date: new Date(NOW - hoursAgo * HOUR).toISOString(),
    completed: state === 'finished', state, clock: state === 'live' ? "60'" : null, homeLogo: null, awayLogo: null
});
const row = (id: string, rank: number, points: number, matches: number): StandingsRow => ({
    team: { id, name: names[id], logo: '' }, rank, points, matches,
    wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0
});
// Galatasaray 3, Fenerbahçe 3 (better difference), Göztepe 0.
const season = [done('1', '432', '9', 1, 0), done('2', '436', '9', 3, 0)];
const rows = [row('436', 1, 3, 1), row('432', 2, 3, 1), row('9', 3, 0, 2)];

describe('pickRivalMatches', () => {
    it('keeps rivals that play or have just finished, live ones first', () => {
        const picked = pickRivalMatches([
            today('432', '9', 'finished', [1, 0], 3),
            today('1895', '9', 'live', [0, 0]),
            today('997', '9', 'pre', [0, 0], -2),
            today('9', '997', 'finished', [0, 1], 5),
        ], NOW);
        expect(picked.map((match) => match.id)).toEqual(['1895-9', '432-9']);
    });

    it('leaves out our own matches and those without a rival', () => {
        expect(pickRivalMatches([today('436', '432', 'live', [0, 0]), today('9', '9', 'live', [0, 0])], NOW)).toEqual([]);
    });
});

describe('buildLiveTable', () => {
    it('moves Fenerbahçe with the running score', () => {
        const table = buildLiveTable(rows, season, [today('432', '9', 'live', [0, 0])])!;
        expect(table.now.map((item) => [item.team.id, item.points])).toEqual([['432', 4], ['436', 3], ['9', 1]]);
        expect(describePlace(table, true)).toEqual({
            direction: 'down', place: 'Skorlar böyle kalırsa 1. sıradan 2. sıraya düşüyoruz', gap: 'Liderle fark 1 puan'
        });
    });

    it('does not count a score twice when the official table already has it', () => {
        const ahead = [row('432', 1, 4, 2), row('436', 2, 3, 1), row('9', 3, 1, 3)];
        const table = buildLiveTable(ahead, season, [today('432', '9', 'live', [0, 0])])!;
        expect(table.now[0]).toMatchObject({ points: 4, matches: 2 });
    });

    it('does not take an older score in the official table for a points deduction', () => {
        // The official row still says 0-0, the match is 1-0 by now.
        const behind = [{ ...row('432', 1, 4, 2), wins: 1, draws: 1 }, rows[0], { ...row('9', 3, 1, 3), draws: 1, losses: 2 }];
        const table = buildLiveTable(behind, season, [today('432', '9', 'live', [1, 0])])!;
        expect(table.now[0]).toMatchObject({ team: { id: '432' }, points: 6, matches: 2 });
        expect(table.before.find((item) => item.team.id === '432')?.points).toBe(3);
    });

    it('keeps points taken off by the league', () => {
        const table = buildLiveTable([rows[0], { ...row('432', 3, -3, 1), wins: 1 }, rows[2]], season, [today('432', '9', 'live', [1, 0])])!;
        expect(table.now.find((item) => item.team.id === '432')?.points).toBe(0);
    });

    it('counts our own match too and speaks in the past once all is over', () => {
        const table = buildLiveTable(rows, season, [today('432', '9', 'finished', [2, 0]), today('9', '436', 'finished', [1, 0])])!;
        expect(describePlace(table, false)).toEqual({
            direction: 'down', place: '1. sıradan 2. sıraya düştük', gap: 'Liderle fark 3 puan'
        });
    });

    it('has no table without the official rows or the season', () => {
        expect(buildLiveTable([], season, [])).toBeNull();
        expect(buildLiveTable(rows, [], [])).toBeNull();
    });
});

describe('getLiveScores', () => {
    it('writes each side from its own view and skips finished matches', () => {
        expect(getLiveScores([today('432', '9', 'live', [1, 2]), today('997', '436', 'finished', [1, 0])]))
            .toEqual({ 432: '1-2', 9: '2-1' });
    });
});

describe('getNextPollDelay', () => {
    it('asks often while live, waits for the kick-off, and stops on empty days', () => {
        expect(getNextPollDelay([today('432', '9', 'live', [0, 0])], NOW)).toBe(30_000);
        expect(getNextPollDelay([today('432', '9', 'pre', [0, 0], -2)], NOW)).toBe(2 * HOUR);
        expect(getNextPollDelay([today('432', '9', 'pre', [0, 0], 0.1)], NOW)).toBe(60_000);
        expect(getNextPollDelay([today('432', '9', 'finished', [0, 0], 3)], NOW)).toBe(HOUR);
        expect(getNextPollDelay([], NOW)).toBeNull();
    });
});

describe('withoutRunningMatches', () => {
    it('leaves a running match out of a table that already holds it', () => {
        const running = { ...done('3', '9', '432', 1, 0), completed: false, date: new Date(NOW - HOUR).toISOString() };
        const early = [row('9', 1, 3, 3), row('436', 2, 3, 1), row('432', 3, 3, 2)].map((entry) => ({ ...entry, wins: 1 }));
        const table = withoutRunningMatches(early, [...season, running], NOW);
        expect(Object.fromEntries(table.map((entry) => [entry.team.id, [entry.points, entry.matches]])))
            .toEqual({ 436: [3, 1], 432: [3, 1], 9: [0, 2] });
        expect(withoutRunningMatches(early, season, NOW)).toBe(early);
        // The first match of the season, with three points taken off by the league.
        const first = withoutRunningMatches([{ ...row('9', 1, 0, 1), wins: 1 }, row('432', 2, 0, 1)], [running], NOW);
        expect(first.map((entry) => [entry.team.id, entry.points, entry.matches])).toEqual([['9', -3, 0], ['432', 0, 0]]);
    });
});
