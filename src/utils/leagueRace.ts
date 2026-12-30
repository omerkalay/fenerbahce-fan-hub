import type { LeagueMatch, StandingsRow } from '../types';
import { isFenerbahceTeamName } from '../theme/teamCrest';

export interface ScoreEntry {
    home: number;
    away: number;
}

export type ScoreEntries = Record<string, ScoreEntry>;

export interface ProjectedRow extends StandingsRow {
    previousRank: number;
    addedPoints: number;
}

interface PlayedMatch {
    homeId: string;
    awayId: string;
    homeGoals: number;
    awayGoals: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_RACE_TEAMS = 4;
const MAX_RACE_TEAMS = 6;

/** The top four, stretched down to Fenerbahçe when they are lower, never more than six teams. */
export const pickRaceTeams = (rows: StandingsRow[]): StandingsRow[] => {
    const sorted = [...rows].sort((a, b) => a.rank - b.rank);
    const fenerIndex = sorted.findIndex((row) => isFenerbahceTeamName(row.team.name));
    const wanted = Math.min(MAX_RACE_TEAMS, Math.max(MIN_RACE_TEAMS, fenerIndex + 1));
    if (fenerIndex < wanted) return sorted.slice(0, wanted);
    return [...sorted.slice(0, wanted - 1), sorted[fenerIndex]];
};

export const getPendingMatches = (matches: LeagueMatch[]): LeagueMatch[] => matches
    .filter((match) => !match.completed)
    .sort((a, b) => Number(a.postponed) - Number(b.postponed)
        || new Date(a.date).getTime() - new Date(b.date).getTime());

export const getTeamMatches = (matches: LeagueMatch[], teamId: string): LeagueMatch[] =>
    matches.filter((match) => match.home.id === teamId || match.away.id === teamId);

const TOP_TEAMS = 6;
/** Before this many matches a points average says little about a team. */
const MIN_MATCHES_FOR_AVERAGE = 5;

export interface RemainingRun {
    team: StandingsRow['team'];
    /** Points per match of the opponents still to come; one met twice counts twice. */
    average: number;
    topSix: number;
    home: number;
}

/** The given teams by the strength of their remaining opponents, the hardest first. */
export const rankFixtureDifficulty = (race: StandingsRow[], rows: StandingsRow[], matches: LeagueMatch[]): RemainingRun[] => {
    if (rows.some((row) => row.matches < MIN_MATCHES_FOR_AVERAGE)) return [];
    const averages = new Map(rows.map((row) => [row.team.id, row.points / row.matches]));
    const topSix = new Set(rows.filter((row) => row.rank <= TOP_TEAMS).map((row) => row.team.id));
    const pending = getPendingMatches(matches);
    return race.flatMap(({ team }) => {
        const left = getTeamMatches(pending, team.id);
        const home = left.filter((match) => match.home.id === team.id).length;
        const opponents = left.map((match) => (match.home.id === team.id ? match.away.id : match.home.id));
        if (opponents.length === 0) return [];
        return [{
            team,
            average: opponents.reduce((sum, id) => sum + (averages.get(id) ?? 0), 0) / opponents.length,
            topSix: opponents.filter((id) => topSix.has(id)).length,
            home
        }];
    }).sort((a, b) => b.average - a.average);
};

/**
 * ESPN gives no week number, so a week is a run of matches in which nobody plays twice
 * and no two neighbours are more than two days apart. Postponed matches come last.
 */
export const groupByWeek = (pending: LeagueMatch[]): LeagueMatch[][] => {
    const weeks: LeagueMatch[][] = [];
    let teams = new Set<string>();
    for (const match of pending) {
        const week = weeks[weeks.length - 1];
        const previous = week?.[week.length - 1];
        const startsNew = !previous
            || previous.postponed !== match.postponed
            || (!match.postponed && (
                teams.has(match.home.id)
                || teams.has(match.away.id)
                || new Date(match.date).getTime() - new Date(previous.date).getTime() > 2 * DAY_MS
            ));
        if (startsNew) {
            weeks.push([match]);
            teams = new Set();
        } else {
            week.push(match);
        }
        teams.add(match.home.id);
        teams.add(match.away.id);
    }
    return weeks;
};

const applyResult = (row: ProjectedRow, scored: number, conceded: number): void => {
    const points = scored > conceded ? 3 : scored === conceded ? 1 : 0;
    row.matches += 1;
    row.goalsFor += scored;
    row.goalsAgainst += conceded;
    row.goalDiff += scored - conceded;
    row.points += points;
    row.addedPoints += points;
    if (points === 3) row.wins += 1;
    else if (points === 1) row.draws += 1;
    else row.losses += 1;
};

const compareOverall = (a: ProjectedRow, b: ProjectedRow): number => (
    b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor || a.previousRank - b.previousRank
);

/**
 * Süper Lig ties go to the head-to-head record first. That only settles once the tied
 * teams have played all their matches against each other; until then goal difference decides.
 */
const orderTiedTeams = (tied: ProjectedRow[], played: PlayedMatch[]): ProjectedRow[] => {
    if (tied.length < 2) return tied;
    const ids = new Set(tied.map((row) => row.team.id));
    const mutual = played.filter((match) => ids.has(match.homeId) && ids.has(match.awayId));
    if (mutual.length < tied.length * (tied.length - 1)) return [...tied].sort(compareOverall);

    const records = new Map(tied.map((row) => [row.team.id, { points: 0, goalDiff: 0 }]));
    for (const { homeId, awayId, homeGoals, awayGoals } of mutual) {
        const home = records.get(homeId)!;
        const away = records.get(awayId)!;
        home.goalDiff += homeGoals - awayGoals;
        away.goalDiff += awayGoals - homeGoals;
        if (homeGoals === awayGoals) {
            home.points += 1;
            away.points += 1;
        } else if (homeGoals > awayGoals) home.points += 3;
        else away.points += 3;
    }
    return [...tied].sort((a, b) => {
        const first = records.get(a.team.id)!;
        const second = records.get(b.team.id)!;
        return second.points - first.points
            || second.goalDiff - first.goalDiff
            || compareOverall(a, b);
    });
};

/** The league table as it would look with the entered scores added to the real one. */
export const projectStandings = (
    rows: StandingsRow[],
    matches: LeagueMatch[],
    entries: ScoreEntries
): ProjectedRow[] => {
    const projected = rows.map((row): ProjectedRow => ({ ...row, previousRank: row.rank, addedPoints: 0 }));
    const entered = matches.filter((match) => !match.completed && entries[match.id]);
    // Without a score the official order stands, whatever our own tie-break would say.
    if (entered.length === 0) return projected.sort((a, b) => a.rank - b.rank);

    const byId = new Map(projected.map((row) => [row.team.id, row]));
    const played: PlayedMatch[] = matches
        .filter((match) => match.completed)
        .map((match) => ({
            homeId: match.home.id,
            awayId: match.away.id,
            homeGoals: match.homeGoals ?? 0,
            awayGoals: match.awayGoals ?? 0
        }));
    for (const match of entered) {
        const { home, away } = entries[match.id];
        const homeRow = byId.get(match.home.id);
        const awayRow = byId.get(match.away.id);
        if (homeRow) applyResult(homeRow, home, away);
        if (awayRow) applyResult(awayRow, away, home);
        played.push({ homeId: match.home.id, awayId: match.away.id, homeGoals: home, awayGoals: away });
    }

    const byPoints = new Map<number, ProjectedRow[]>();
    projected.forEach((row) => byPoints.set(row.points, [...(byPoints.get(row.points) ?? []), row]));
    return [...byPoints.entries()]
        .sort(([a], [b]) => b - a)
        .flatMap(([, tied]) => orderTiedTeams(tied, played))
        .map((row, index) => ({ ...row, rank: index + 1 }));
};
