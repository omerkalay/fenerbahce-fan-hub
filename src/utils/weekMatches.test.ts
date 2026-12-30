import { describe, expect, it } from 'vitest';
import type { LeagueMatch } from '../types';
import { findCurrentWeek, listMatchWeeks } from './weekMatches';

const team = (id: string) => ({ id, name: `Team ${id}`, shortName: id });
const match = (date: string, home: string, away: string, extra: Partial<LeagueMatch> = {}): LeagueMatch => ({
    id: `${home}-${away}`, date, timeValid: true, completed: false, postponed: false,
    home: team(home), away: team(away), homeGoals: null, awayGoals: null, ...extra
});

describe('listMatchWeeks', () => {
    it('keeps Friday to Monday together and a midweek round apart', () => {
        const weeks = listMatchWeeks([
            match('2026-12-18T17:00Z', '1', '2'), match('2026-12-21T17:00Z', '3', '4'),
            match('2026-12-22T17:00Z', '2', '3'), match('2026-12-24T17:00Z', '4', '1'),
            match('2026-12-25T17:00Z', '1', '3'), match('2026-12-28T17:00Z', '2', '4')
        ]);
        expect(weeks.map(({ number, matches }) => [number, matches.length])).toEqual([[1, 2], [2, 2], [3, 2]]);
    });

    it("uses Turkey's day for a match late on Monday", () => {
        // 23:30 UTC on Monday is already Tuesday in Turkey.
        expect(listMatchWeeks([match('2026-12-21T20:59Z', '1', '2'), match('2026-12-21T23:30Z', '3', '4')])).toHaveLength(2);
    });

    it('leaves the number out when moved matches make it unsure', () => {
        const weeks = listMatchWeeks([
            match('2026-08-14T17:00Z', '1', '2'), match('2026-08-15T17:00Z', '3', '4'),
            match('2026-08-19T17:00Z', '1', '3'),
            match('2026-08-21T17:00Z', '1', '4'), match('2026-08-22T17:00Z', '2', '3')
        ]);
        expect(weeks.map(({ number }) => number)).toEqual([1, null, null]);
    });
});

describe('findCurrentWeek', () => {
    const done = { completed: true, homeGoals: 1, awayGoals: 0 };
    it('is the first week with a match to play, past a postponed one', () => {
        const weeks = listMatchWeeks([
            match('2026-08-14T17:00Z', '1', '2', done), match('2026-08-15T17:00Z', '3', '4', { postponed: true }),
            match('2026-08-21T17:00Z', '1', '3', done), match('2026-08-22T17:00Z', '2', '4')
        ]);
        expect(findCurrentWeek(weeks)).toBe(1);
    });

    it('is the last week once the season is over', () => {
        expect(findCurrentWeek(listMatchWeeks([match('2026-08-14T17:00Z', '1', '2', done), match('2026-08-21T17:00Z', '2', '1', done)]))).toBe(1);
    });
});
