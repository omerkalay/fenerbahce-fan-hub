import { getTeamMatches } from './leagueRace';
import { FENERBAHCE_ESPN_ID } from './uefaTies';
import { shortTeamName } from './localize';
import type { ClubTable, LeagueMatch, LiveLeagueMatch } from '../types';

const RECENT_COUNT = 5;
const NEXT_COUNT = 3;

export interface TeamRecord {
    wins: number;
    draws: number;
    losses: number;
}

export interface TeamProfile {
    current: LiveLeagueMatch | null;
    /** Newest first. */
    recent: LeagueMatch[];
    next: LeagueMatch[];
    /** Meetings with Fenerbahçe this season that are not already in `next`. */
    fenerbahce: LeagueMatch[];
    home: TeamRecord;
    away: TeamRecord;
}

/** Above zero when the team is ahead, null before there is a score. */
export const getGoalMargin = (match: LeagueMatch, teamId: string): number | null => {
    if (match.homeGoals === null || match.awayGoals === null) return null;
    const margin = match.homeGoals - match.awayGoals;
    return match.home.id === teamId ? margin : -margin;
};

const countResults = (matches: LeagueMatch[], teamId: string): TeamRecord => {
    const margins = matches.map((match) => getGoalMargin(match, teamId) ?? 0);
    return {
        wins: margins.filter((margin) => margin > 0).length,
        draws: margins.filter((margin) => margin === 0).length,
        losses: margins.filter((margin) => margin < 0).length
    };
};

/** One team's season, from the league's match list with today's newer scores put over it. */
export const buildTeamProfile = (season: LeagueMatch[], today: LiveLeagueMatch[], teamId: string): TeamProfile => {
    const current = today.find((match) => match.state === 'live' && getTeamMatches([match], teamId).length > 0) ?? null;
    const newer = new Map<string, LeagueMatch>(today.map((match) => [match.id, match]));
    const matches = getTeamMatches(season, teamId)
        .map((match) => newer.get(match.id) ?? match)
        .filter((match) => match.id !== current?.id);
    const finished = matches.filter((match) => match.completed);
    const next = matches.filter((match) => !match.completed && !match.postponed).slice(0, NEXT_COUNT);
    // The table already counts the running match, so the two records do too.
    const counted = current ? [...finished, current] : finished;

    return {
        current,
        recent: finished.slice(-RECENT_COUNT).reverse(),
        next,
        fenerbahce: teamId === FENERBAHCE_ESPN_ID
            ? []
            : getTeamMatches(matches, FENERBAHCE_ESPN_ID).filter((match) => !next.includes(match)),
        home: countResults(counted.filter((match) => match.home.id === teamId), teamId),
        away: countResults(counted.filter((match) => match.away.id === teamId), teamId)
    };
};

/** The head of a team's page. */
export const describeTeam = ({ row, leagueName }: ClubTable) => ({
    title: shortTeamName(row.team.name),
    subtitle: `${row.rank}. sıra · ${row.points} puan · ${leagueName}`
});
