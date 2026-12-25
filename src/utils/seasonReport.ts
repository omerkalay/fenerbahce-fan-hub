import { localizePlayerName } from './playerDisplay';
import type { FixtureMatch, PlayerMatchRecord, PlayerStat } from '../types';

/** Before this day of December a next match in January would be a gap in the data, not the break. */
const BREAK_FIRST_DAY = 10;
const REPORT_LAST_JANUARY_DAY = 10;
const MIN_MATCHES = 8;
/** Tied players beyond this are only counted. */
const MAX_TIED_NAMES = 2;

/** The first moment of the year in which the season ends. */
export const getHalfSeasonEnd = (seasonStartYear: number): number => new Date(seasonStartYear + 1, 0, 1).getTime();

/** The report is out once the year's last match is behind, and until 10 January at the latest. */
export const isHalfSeasonReportTime = (nextKickoffMs: number | null, seasonStartYear: number, now = Date.now()): boolean => {
    const newYear = getHalfSeasonEnd(seasonStartYear);
    return nextKickoffMs !== null
        && nextKickoffMs >= newYear
        && now >= new Date(seasonStartYear, 11, BREAK_FIRST_DAY).getTime()
        && now < new Date(seasonStartYear + 1, 0, REPORT_LAST_JANUARY_DAY + 1).getTime();
};

export interface NamedCount {
    count: number;
    names: string[];
}

export interface HalfSeasonReport {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    cleanSheets: number;
    /** Goal counts from the highest down, players with the same count together. */
    scorers: NamedCount[];
    biggestWin: { score: string; opponentName: string; date: string; competition: string; scorers: NamedCount[] } | null;
    /** Null unless every match has its lineup, otherwise the count would be too low. */
    mostStarts: (NamedCount & { goals: number }) | null;
}

const groupByCount = (counts: Iterable<[string, number]>): NamedCount[] => {
    const groups = new Map<number, string[]>();
    for (const [name, count] of counts) {
        if (count > 0) groups.set(count, [...(groups.get(count) ?? []), name]);
    }
    return [...groups]
        .map(([count, names]) => ({ count, names: names.sort((left, right) => left.localeCompare(right, 'tr')) }))
        .sort((left, right) => right.count - left.count);
};

const goalsOf = (match: FixtureMatch) => ({
    scored: Number(match.fbTeam?.score),
    conceded: Number(match.opponentTeam?.score)
});

const competitionName = (match: FixtureMatch): string => (
    match.competitionGroup === 'superlig'
        ? 'Süper Lig'
        : String(match.competitionLabel || '').replace(/^UEFA /, '').replace(/ Elemeleri$/, ' elemesi')
);

/** Sums up the league and European matches played before the new year. */
export const buildHalfSeasonReport = (
    matches: FixtureMatch[],
    records: Record<string, PlayerMatchRecord>,
    stats: PlayerStat[],
    seasonStartYear: number
): HalfSeasonReport | null => {
    const end = getHalfSeasonEnd(seasonStartYear);
    const played = matches.filter((match) => (
        (match.competitionGroup === 'superlig' || match.competitionGroup === 'europe')
        && match.status.completed
        && match.resultCode
        && new Date(match.date).getTime() < end
    ));
    if (played.length < MIN_MATCHES) return null;

    const goals = new Map<string, number>();
    const starts = new Map<string, number>();
    let complete = true;
    for (const match of played) {
        const rows = Object.values(records[match.id]?.players ?? {});
        if (rows.length === 0) complete = false;
        for (const row of rows) {
            const name = localizePlayerName(row.name);
            goals.set(name, (goals.get(name) ?? 0) + (row.goals || 0));
            if (row.started) starts.set(name, (starts.get(name) ?? 0) + 1);
        }
    }

    const biggest = played
        .filter((match) => match.resultCode === 'G')
        .sort((left, right) => {
            const [a, b] = [goalsOf(left), goalsOf(right)];
            return (b.scored - b.conceded) - (a.scored - a.conceded)
                || b.scored - a.scored
                || new Date(right.date).getTime() - new Date(left.date).getTime();
        })[0];
    const [mostStarts] = complete ? groupByCount(starts) : [];
    const countResults = (code: string) => played.filter((match) => match.resultCode === code).length;
    const sum = (key: 'scored' | 'conceded') => played.reduce((total, match) => total + goalsOf(match)[key], 0);

    return {
        played: played.length,
        wins: countResults('G'),
        draws: countResults('B'),
        losses: countResults('M'),
        goalsFor: sum('scored'),
        goalsAgainst: sum('conceded'),
        cleanSheets: played.filter((match) => goalsOf(match).conceded === 0).length,
        scorers: groupByCount(complete ? goals : stats.map((entry): [string, number] => [localizePlayerName(entry.name), entry.goals])),
        biggestWin: biggest ? {
            score: `${goalsOf(biggest).scored}-${goalsOf(biggest).conceded}`,
            opponentName: biggest.opponentTeam.name,
            date: biggest.date,
            competition: competitionName(biggest),
            scorers: groupByCount(Object.values(records[biggest.id]?.players ?? {})
                .map((row): [string, number] => [localizePlayerName(row.name), row.goals || 0]))
        } : null,
        mostStarts: mostStarts
            ? { ...mostStarts, goals: mostStarts.names.length === 1 ? goals.get(mostStarts.names[0]) ?? 0 : 0 }
            : null
    };
};

/** "A", "A ve B" or "A, B ve 2 kişi daha". */
export const joinNames = (names: string[], limit = MAX_TIED_NAMES): string => (
    names.length > limit
        ? `${names.slice(0, limit).join(', ')} ve ${names.length - limit} kişi daha`
        : names.length > 1 ? `${names.slice(0, -1).join(', ')} ve ${names[names.length - 1]}` : names[0] ?? ''
);

const EACH_SUFFIXES: Record<number, string> = { 1: 'er', 2: 'şer', 3: 'er', 4: 'er', 5: 'er', 6: 'şar', 7: 'şer', 8: 'er', 9: 'ar', 10: 'ar', 20: 'şer', 30: 'ar' };

/** "4 gol" for one player, "5’er gol" when several share the count. */
export const formatGoals = ({ count, names }: NamedCount): string => (
    names.length > 1 ? `${count}’${EACH_SUFFIXES[count % 10 || count] ?? 'er'} gol` : `${count} gol`
);
