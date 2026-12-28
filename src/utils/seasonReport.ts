import { localizeCompetitionName } from './localize';
import { localizePlayerName } from './playerDisplay';
import type { FixtureMatch, PlayerMatchRecord, PlayerStat, SeasonState, StandingsRow, UefaJourneySummary } from '../types';

const FENERBAHCE_ESPN_ID = '436';

/** Before this day of December a next match in January would be a gap in the data, not the break. */
const BREAK_FIRST_DAY = 10;
const REPORT_LAST_JANUARY_DAY = 10;
/** Before this day of May an empty match list would be a gap in the data. */
const SEASON_END_FIRST_DAY = 15;
const MIN_MATCHES = 8;
/** Tied players beyond this are only counted. */
const MAX_TIED_NAMES = 2;

/** `half` is Devre Arası Karnesi, `full` is Sezon Karnesi. */
export type SeasonReportKind = 'half' | 'full';

export const SEASON_REPORT_TITLES: Record<SeasonReportKind, string> = { half: 'Devre Arası Karnesi', full: 'Sezon Karnesi' };

/** The first moment of the year in which the season ends. */
const getHalfSeasonEnd = (seasonStartYear: number): number => new Date(seasonStartYear + 1, 0, 1).getTime();

/** The report is out once the year's last match is behind, and until 10 January at the latest. */
const isHalfSeasonReportTime = (nextKickoffMs: number | null, seasonStartYear: number, now: number): boolean => {
    const newYear = getHalfSeasonEnd(seasonStartYear);
    return nextKickoffMs !== null
        && nextKickoffMs >= newYear
        && now >= new Date(seasonStartYear, 11, BREAK_FIRST_DAY).getTime()
        && now < new Date(seasonStartYear + 1, 0, REPORT_LAST_JANUARY_DAY + 1).getTime();
};

/** From the season's last match until the end of June, also when summer friendlies are already announced. */
const isFullSeasonReportTime = (nextKickoffMs: number | null, seasonState: SeasonState, now: number): boolean => {
    const year = new Date(now).getFullYear();
    const summer = new Date(year, 6, 1).getTime();
    return now >= new Date(year, 4, SEASON_END_FIRST_DAY).getTime()
        && now < summer
        && (nextKickoffMs === null ? seasonState === 'offseason' : nextKickoffMs >= summer);
};

/** The report that is out right now, if any. */
export const findSeasonReport = (
    nextKickoffMs: number | null,
    seasonState: SeasonState,
    seasonStartYear: number,
    now = Date.now()
): { kind: SeasonReportKind; seasonStartYear: number } | null => {
    if (isFullSeasonReportTime(nextKickoffMs, seasonState, now)) return { kind: 'full', seasonStartYear: new Date(now).getFullYear() - 1 };
    return isHalfSeasonReportTime(nextKickoffMs, seasonStartYear, now) ? { kind: 'half', seasonStartYear } : null;
};

export interface NamedCount {
    count: number;
    names: string[];
}

export interface SeasonReport {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    cleanSheets: number;
    /** Goal counts from the highest down, players with the same count together. */
    scorers: NamedCount[];
    /** From the season statistics: match events often leave the assist out. */
    assists: NamedCount[];
    biggestWin: { score: string; opponentName: string; date: string; competition: string; scorers: NamedCount[] } | null;
    /** Null unless every match has its lineup, otherwise the count would be too low. */
    mostStarts: (NamedCount & { goals: number }) | null;
}

/** Süper Kupa has no filter of its own in Fikstür, so only its key tells it apart. */
const findDomesticCupName = (match: FixtureMatch): string | null => {
    if (match.competitionKey === 'super-kupa') return 'Süper Kupa';
    return match.competitionGroup === 'cup' ? 'Türkiye Kupası' : null;
};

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

/** Sums up the league and European matches, for the half-season report only those before the new year. */
export const buildSeasonReport = (
    matches: FixtureMatch[],
    records: Record<string, PlayerMatchRecord>,
    stats: PlayerStat[],
    seasonStartYear: number,
    kind: SeasonReportKind = 'half'
): SeasonReport | null => {
    const end = kind === 'half' ? getHalfSeasonEnd(seasonStartYear) : Infinity;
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

    // Sezon Karnesi speaks of the whole season, so a cup win counts here too.
    const cupMatches = kind === 'full'
        ? matches.filter((match) => findDomesticCupName(match) && match.status.completed && match.resultCode)
        : [];
    const biggest = [...played, ...cupMatches]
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
        assists: groupByCount(stats.map((entry): [string, number] => [localizePlayerName(entry.name), entry.assists])),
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

export interface SeasonSummary {
    /** Our final place, only once every team has played all its matches. */
    league: StandingsRow | null;
    /** League, European and domestic cup matches together. */
    played: number;
    wins: number;
    draws: number;
    losses: number;
    competitions: string;
    /** How far we got in each cup, Süper Kupa included. */
    cups: Array<{ name: string; stage: string }>;
}

const findFinalPlace = (rows: StandingsRow[]): StandingsRow | null => {
    const matches = 2 * (rows.length - 1);
    if (rows.length < 2 || rows.some((row) => row.matches !== matches)) return null;
    return rows.find((row) => String(row.team.id) === FENERBAHCE_ESPN_ID) ?? null;
};

const findDomesticCup = (matches: FixtureMatch[], name: string): SeasonSummary['cups'] => {
    const last = matches
        .filter((match) => findDomesticCupName(match) === name)
        .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime())[0];
    if (!last) return [];
    const label = localizeCompetitionName(last.roundLabel ?? '');
    // Group matches only carry a number.
    const round = !label || /^\d/.test(label) ? 'Grup maçları' : label;
    return [{ name, stage: round === 'Final' && last.resultCode === 'G' ? 'Kazandık' : round }];
};

const findEuropeanCup = (journey: UefaJourneySummary | null): SeasonSummary['cups'] => {
    const name = journey?.competitionName ?? journey?.qualifierName;
    if (!journey?.phaseLabel || !name) return [];
    const won = journey.phaseLabel === 'Final' && journey.state !== 'eliminated';
    return [{ name: name.replace(/^UEFA /, ''), stage: won ? 'Kazandık' : journey.phaseLabel }];
};

/** The whole season at a glance, for Sezon Karnesi only. */
export const buildSeasonSummary = (
    matches: FixtureMatch[],
    table: StandingsRow[],
    journey: UefaJourneySummary | null
): SeasonSummary => {
    const played = matches.filter((match) => (
        (findDomesticCupName(match) || match.competitionGroup === 'superlig' || match.competitionGroup === 'europe') && match.status.completed && match.resultCode
    ));
    const countResults = (code: string) => played.filter((match) => match.resultCode === code).length;
    const names = [
        played.some((match) => match.competitionGroup === 'superlig') && 'Süper Lig',
        played.some((match) => match.competitionGroup === 'europe') && 'Avrupa',
        played.some(findDomesticCupName) && 'kupa'
    ].filter((name): name is string => Boolean(name));
    return {
        league: findFinalPlace(table),
        played: played.length,
        wins: countResults('G'),
        draws: countResults('B'),
        losses: countResults('M'),
        competitions: `${joinNames(names, names.length)} maçları`,
        cups: [...findEuropeanCup(journey), ...findDomesticCup(played, 'Türkiye Kupası'), ...findDomesticCup(played, 'Süper Kupa')]
    };
};

/** Players by how often fans chose them as Maçın Oyuncusu. */
export const groupAwards = (awards: Array<{ name: string; count: number }>): NamedCount[] => (
    groupByCount(awards.map(({ name, count }): [string, number] => [localizePlayerName(name), count]))
);

/** "A", "A ve B" or "A, B ve 2 kişi daha". */
export const joinNames = (names: string[], limit = MAX_TIED_NAMES): string => (
    names.length > limit
        ? `${names.slice(0, limit).join(', ')} ve ${names.length - limit} kişi daha`
        : names.length > 1 ? `${names.slice(0, -1).join(', ')} ve ${names[names.length - 1]}` : names[0] ?? ''
);

const EACH_SUFFIXES: Record<number, string> = { 1: 'er', 2: 'şer', 3: 'er', 4: 'er', 5: 'er', 6: 'şar', 7: 'şer', 8: 'er', 9: 'ar', 10: 'ar', 20: 'şer', 30: 'ar' };

/** "4 gol" for one player, "5’er gol" when several share the count. */
export const formatGoals = ({ count, names }: NamedCount, unit = 'gol'): string => (
    names.length > 1 ? `${count}’${EACH_SUFFIXES[count % 10 || count] ?? 'er'} ${unit}` : `${count} ${unit}`
);
