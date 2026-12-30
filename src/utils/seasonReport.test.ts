import { describe, expect, it } from 'vitest';
import { buildSeasonReport, buildSeasonSummary, findSeasonReport, formatGoals, getReportTitle, groupAwards, isYearReportTime, joinNames } from './seasonReport';
import { EARLY_2026 } from '../data/earlyYear2026';
import type { FixtureMatch, PlayerMatchRecord, PlayerStat, StandingsRow, UefaJourneySummary } from '../types';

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
        expect(buildSeasonReport(matches, records, [], 2026)).toMatchObject({
            played: 8, wins: 5, draws: 2, losses: 1, goalsFor: 15, goalsAgainst: 6, cleanSheets: 4
        });
    });

    it('picks the widest win, then the one with more goals', () => {
        expect(buildSeasonReport(matches, records, [], 2026)?.biggestWin).toMatchObject({
            score: '5-2', opponentName: 'Rakip 8', competition: 'Şampiyonlar Ligi elemesi',
            scorers: [{ count: 1, names: ['Fred', 'Vedat Muriqi'] }]
        });
    });

    it('puts players with the same goals together and finds who started most', () => {
        const report = buildSeasonReport(matches, records, [], 2026);
        expect(report?.scorers).toEqual([{ count: 7, names: ['Fred', 'Vedat Muriqi'] }, { count: 1, names: ['Milan Škriniar'] }]);
        expect(report?.mostStarts).toEqual({ count: 8, names: ['Milan Škriniar'], goals: 1 });
    });

    it('uses the season statistics and leaves out starts when a lineup is missing', () => {
        const { 3: _missing, ...rest } = records;
        const report = buildSeasonReport(matches, rest, [{ name: 'Mason Greenwood', goals: 15, assists: 6 } as PlayerStat], 2026);
        expect(report?.scorers).toEqual([{ count: 15, names: ['Mason Greenwood'] }]);
        expect(report?.assists).toEqual([{ count: 6, names: ['Mason Greenwood'] }]);
        expect(report?.mostStarts).toBeNull();
    });

    it('stays away with too few matches', () => {
        expect(buildSeasonReport(matches.slice(0, 7), records, [], 2026)).toBeNull();
    });

    it('sums up a calendar year from both its seasons, month by month', () => {
        const spring = [1, 2, 3].map((day) => match(20 + day, 1, 0, { id: `s${day}`, date: `2027-03-0${day}T17:00Z` }));
        const autumn = matches.slice(0, 8).map((item) => ({ ...item, id: `a${item.id}`, date: item.date.replace('2026', '2027') }));
        const rows = Object.fromEntries([...spring, ...autumn].map(({ id }) => [id, record(['Fred', 1])]));
        const year = buildSeasonReport([...matches.slice(0, 8), ...spring, ...autumn], { ...records, ...rows }, [], 2027, 'year');
        expect(year).toMatchObject({ played: 11, wins: 8, scorers: [{ count: 11, names: ['Fred'] }] });
        expect(year?.months?.all.map(({ month, wins }) => [month, wins])).toEqual([[2, 3], [9, 5]]);
        expect(year?.months?.best?.month).toBe(2);
        // Without every lineup the season statistics would count the wrong months.
        const { s1: _missing, ...some } = rows;
        expect(buildSeasonReport([...spring, ...autumn], some, [{ name: 'Fred', goals: 9, assists: 0 } as PlayerStat], 2027, 'year')?.scorers).toEqual([]);
    });

    it('adds the first months of 2026, whose player rows were never stored', () => {
        const early = EARLY_2026.matchIds.slice(0, 1).map((id) => match(1, 1, 0, { id, date: '2026-01-18T17:00Z' }));
        const report = buildSeasonReport([...early, ...matches], records, [], 2026, 'year');
        expect(report?.played).toBe(9);
        expect(report?.scorers[0]).toEqual({ count: 10, names: ['Fred', 'Talisca'] });
    });

    it('looks back at the year from 26 December until 10 January', () => {
        const next = new Date(2027, 0, 5).getTime();
        const at = (year: number, month: number, day: number) => isYearReportTime(next, 2026, new Date(year, month, day, 12).getTime());
        expect([at(2026, 11, 25), at(2026, 11, 26), at(2027, 0, 10), at(2027, 0, 11)]).toEqual([false, true, true, false]);
        expect(isYearReportTime(new Date(2026, 11, 30).getTime(), 2026, new Date(2026, 11, 28).getTime())).toBe(false);
        expect(getReportTitle('year', 2026)).toBe('2026 Özeti');
    });

    it('is out from the last match of the year until 10 January', () => {
        const next = new Date(2027, 0, 5, 20, 30).getTime();
        const half = { kind: 'half', seasonStartYear: 2026 };
        expect(findSeasonReport(next, 'active', 2026, new Date(2026, 11, 25).getTime())).toEqual(half);
        expect(findSeasonReport(next, 'active', 2026, new Date(2027, 0, 10, 23).getTime())).toEqual(half);
        expect(findSeasonReport(next, 'active', 2026, new Date(2027, 0, 11).getTime())).toEqual(null);
        expect(findSeasonReport(new Date(2026, 11, 28).getTime(), 'active', 2026, new Date(2026, 11, 25).getTime())).toEqual(null);
        expect(findSeasonReport(next, 'active', 2026, new Date(2026, 10, 25).getTime())).toEqual(null);
        expect(findSeasonReport(null, 'active', 2026, new Date(2026, 11, 25).getTime())).toEqual(null);
    });

    it('is out again from the last match until the end of June, for the season just played', () => {
        const at = (month: number, day: number) => new Date(2027, month, day, 12).getTime();
        const full = { kind: 'full', seasonStartYear: 2026 };
        expect(findSeasonReport(null, 'offseason', 2026, at(4, 24))).toEqual(full);
        expect(findSeasonReport(at(6, 12), 'active', 2026, at(5, 20))).toEqual(full);
        expect(findSeasonReport(null, 'offseason', 2026, at(5, 30))).toEqual(full);
        expect(findSeasonReport(null, 'offseason', 2027, at(6, 1))).toBeNull();
        expect(findSeasonReport(at(4, 30), 'active', 2026, at(4, 24))).toBeNull();
        expect(findSeasonReport(null, 'unknown', 2026, at(4, 24))).toBeNull();
        expect(findSeasonReport(null, 'offseason', 2026, at(4, 10))).toBeNull();
    });

    it('counts the whole season for Sezon Karnesi, with a cup win as the widest', () => {
        const report = buildSeasonReport(matches, records, [], 2026, 'full');
        expect(report).toMatchObject({ played: 9, wins: 6 });
        expect(report?.biggestWin).toMatchObject({ score: '9-0', opponentName: 'Rakip 11' });
        expect(buildSeasonReport([...matches, match(12, 10, 0, { competitionGroup: 'cup', competitionLabel: 'Türkiye Kupası' })], records, [], 2026, 'full')?.biggestWin)
            .toMatchObject({ score: '10-0', competition: 'Türkiye Kupası' });
    });

    it('gives the final place only once every team has played all its matches', () => {
        const row = (id: string, rank: number, played: number) => ({ team: { id }, rank, matches: played }) as unknown as StandingsRow;
        expect(buildSeasonSummary(matches, [row('1', 1, 4), row('436', 2, 4), row('2', 3, 4)], null).league?.rank).toBe(2);
        expect(buildSeasonSummary(matches, [row('1', 1, 4), row('436', 2, 4), row('2', 3, 3)], null).league).toBeNull();
        expect(buildSeasonSummary(matches, [], null).league).toBeNull();
    });

    it('says how far each cup went and leaves friendlies out', () => {
        const journey = (extra: Partial<UefaJourneySummary>) => ({
            competitionName: 'UEFA Avrupa Ligi', qualifierName: 'UEFA Şampiyonlar Ligi Elemeleri', phaseLabel: 'Son 16', state: 'eliminated', ...extra
        }) as UefaJourneySummary;
        const cup = (roundLabel: string, scored: number) => match(20, scored, 1, { competitionGroup: 'cup', roundLabel });
        const season = buildSeasonSummary([...matches, cup('Final', 2)], [], journey({}));
        expect(season).toMatchObject({ played: 11, competitions: 'Süper Lig, Avrupa ve kupa maçları' });
        expect(season.cups).toEqual([{ name: 'Avrupa Ligi', stage: 'Son 16' }, { name: 'Türkiye Kupası', stage: 'Kazandık' }]);
        expect(buildSeasonSummary([cup('Final', 0)], [], journey({ phaseLabel: 'Final', state: 'knockout' })).cups.map(({ stage }) => stage)).toEqual(['Kazandık', 'Final']);
        expect(buildSeasonSummary([cup('3. Tur', 0)], [], null).cups).toEqual([{ name: 'Türkiye Kupası', stage: 'Grup maçları' }]);
    });

    it('counts Süper Kupa too, with round names as the server saves them', () => {
        const superCup = (day: string, roundLabel: string, scored: number) => match(30, scored, 1, {
            id: day, date: `2027-01-${day}T17:00Z`, competitionGroup: null, competitionKey: 'super-kupa', competitionLabel: 'Süper Kupa', roundLabel
        });
        const semifinal = superCup('05', 'Semifinals', 0);
        expect(buildSeasonSummary([semifinal], [], null)).toMatchObject({ played: 1, losses: 1, cups: [{ name: 'Süper Kupa', stage: 'Yarı Final' }] });
        expect(buildSeasonSummary([superCup('05', 'Semifinals', 2), superCup('10', 'Final', 3)], [], null).cups).toEqual([{ name: 'Süper Kupa', stage: 'Kazandık' }]);
        expect(buildSeasonReport([...matches, superCup('10', 'Final', 12)], records, [], 2026, 'full')?.biggestWin).toMatchObject({ score: '12-1', competition: 'Süper Kupa' });
    });

    it('puts equally chosen players of the match together', () => {
        expect(groupAwards([{ name: 'Fred', count: 2 }, { name: 'Milan Skriniar', count: 5 }])).toEqual([
            { count: 5, names: ['Milan Škriniar'] }, { count: 2, names: ['Fred'] }
        ]);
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
