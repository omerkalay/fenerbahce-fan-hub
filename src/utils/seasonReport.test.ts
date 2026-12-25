import { describe, expect, it } from 'vitest';
import { buildHalfSeasonReport, formatGoals, isHalfSeasonReportTime, joinNames } from './seasonReport';
import type { FixtureMatch, PlayerMatchRecord, PlayerStat } from '../types';

const match = (id: number, scored: number, conceded: number, extra: Partial<FixtureMatch> = {}) => ({
    id: String(id),
    date: `2026-10-${String(id).padStart(2, '0')}T17:00Z`,
    competitionGroup: 'superlig',
    competitionLabel: 'Süper Lig',
    status: { completed: true },
    fbTeam: { score: String(scored) },
    opponentTeam: { name: `Rakip ${id}`, score: String(conceded) },
    resultCode: scored > conceded ? 'G' : scored < conceded ? 'M' : 'B',
    ...extra
}) as unknown as FixtureMatch;

const record = (...players: Array<[string, number, boolean?]>) => ({
    players: players.map(([name, goals, started = true]) => ({ name, goals, started, jersey: '1' }))
}) as unknown as PlayerMatchRecord;

const matches = [
    match(1, 2, 0), match(2, 4, 1), match(3, 0, 0), match(4, 1, 2),
    match(5, 1, 0), match(6, 1, 0), match(7, 1, 1), match(8, 5, 2, { competitionGroup: 'europe', competitionLabel: 'UEFA Şampiyonlar Ligi Elemeleri' }),
    match(9, 9, 0, { competitionGroup: 'cup' }),
    match(10, 9, 0, { competitionGroup: 'friendly' }),
    match(11, 9, 0, { date: '2027-01-02T17:00Z' })
];
const records = Object.fromEntries(matches.map(({ id }) => [id, record(['Vedat Muriqi', 1], ['Milan Skriniar', 0], ['Fred', 1, false])]));
records['4'] = record(['Milan Skriniar', 1], ['Fred', 0]);

describe('half-season report', () => {
    it('counts league and European matches before the new year only', () => {
        expect(buildHalfSeasonReport(matches, records, [], 2026)).toMatchObject({
            played: 8, wins: 5, draws: 2, losses: 1, goalsFor: 15, goalsAgainst: 6, cleanSheets: 4
        });
    });

    it('picks the widest win, then the one with more goals', () => {
        expect(buildHalfSeasonReport(matches, records, [], 2026)?.biggestWin).toMatchObject({
            score: '5-2', opponentName: 'Rakip 8', competition: 'Şampiyonlar Ligi elemesi',
            scorers: [{ count: 1, names: ['Fred', 'Vedat Muriqi'] }]
        });
    });

    it('puts players with the same goals together and finds who started most', () => {
        const report = buildHalfSeasonReport(matches, records, [], 2026);
        expect(report?.scorers).toEqual([{ count: 7, names: ['Fred', 'Vedat Muriqi'] }, { count: 1, names: ['Milan Škriniar'] }]);
        expect(report?.mostStarts).toEqual({ count: 8, names: ['Milan Škriniar'], goals: 1 });
    });

    it('uses the season statistics and leaves out starts when a lineup is missing', () => {
        const { 3: _missing, ...rest } = records;
        const report = buildHalfSeasonReport(matches, rest, [{ name: 'Mason Greenwood', goals: 15 } as PlayerStat], 2026);
        expect(report?.scorers).toEqual([{ count: 15, names: ['Mason Greenwood'] }]);
        expect(report?.mostStarts).toBeNull();
    });

    it('stays away with too few matches', () => {
        expect(buildHalfSeasonReport(matches.slice(0, 7), records, [], 2026)).toBeNull();
    });

    it('is out from the last match of the year until 10 January', () => {
        const next = new Date(2027, 0, 5, 20, 30).getTime();
        expect(isHalfSeasonReportTime(next, 2026, new Date(2026, 11, 25).getTime())).toBe(true);
        expect(isHalfSeasonReportTime(next, 2026, new Date(2027, 0, 10, 23).getTime())).toBe(true);
        expect(isHalfSeasonReportTime(next, 2026, new Date(2027, 0, 11).getTime())).toBe(false);
        expect(isHalfSeasonReportTime(new Date(2026, 11, 28).getTime(), 2026, new Date(2026, 11, 25).getTime())).toBe(false);
        expect(isHalfSeasonReportTime(next, 2026, new Date(2026, 10, 25).getTime())).toBe(false);
        expect(isHalfSeasonReportTime(null, 2026, new Date(2026, 11, 25).getTime())).toBe(false);
    });

    it('writes shared counts the Turkish way', () => {
        expect(joinNames(['A', 'B', 'C', 'D'])).toBe('A, B ve 2 kişi daha');
        expect(joinNames(['A', 'B', 'C'], 3)).toBe('A, B ve C');
        expect([1, 2, 5, 6, 9, 10, 12, 20].map((count) => formatGoals({ count, names: ['A', 'B'] }))).toEqual(
            ['1’er gol', '2’şer gol', '5’er gol', '6’şar gol', '9’ar gol', '10’ar gol', '12’şer gol', '20’şer gol']
        );
        expect(formatGoals({ count: 4, names: ['A'] })).toBe('4 gol');
    });
});
