import { RIVAL_TEAM_IDS } from './liveTable';
import { FENERBAHCE_ESPN_ID } from './uefaTies';
import type { LeagueMatch, LiveLeagueMatch, StandingsRow } from '../types';

export type TableView = 'all' | 'home' | 'away' | 'big';

const BIG_TEAM_IDS = [FENERBAHCE_ESPN_ID, ...RIVAL_TEAM_IDS];

const isBigMatch = ({ home, away }: LeagueMatch): boolean => BIG_TEAM_IDS.includes(home.id) && BIG_TEAM_IDS.includes(away.id);

/** The season's finished matches with today's running and newer scores over them. */
export const mergePlayedMatches = (season: LeagueMatch[], today: LiveLeagueMatch[]): LeagueMatch[] => {
    const merged = new Map<string, LeagueMatch>(season.map((match) => [match.id, match]));
    today.filter((match) => match.state !== 'pre').forEach((match) => merged.set(match.id, match));
    return [...merged.values()]
        .filter((match) => match.homeGoals !== null && match.awayGoals !== null)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
};

/** The matches the four big clubs played against each other. */
export const pickBigMatches = (played: LeagueMatch[]): LeagueMatch[] => played.filter(isBigMatch);

/** The league table counted from one kind of match only; equal teams keep their order in the real table. */
export const buildTableView = (rows: StandingsRow[], played: LeagueMatch[], view: Exclude<TableView, 'all'>): StandingsRow[] => {
    const matches = view === 'big' ? pickBigMatches(played) : played;
    return rows
        .filter(({ team }) => view !== 'big' || BIG_TEAM_IDS.includes(team.id))
        .map((row) => {
            const margins = matches.flatMap(({ home, away, homeGoals, awayGoals }) => {
                if (home.id === row.team.id && view !== 'away') return [[homeGoals!, awayGoals!]];
                if (away.id === row.team.id && view !== 'home') return [[awayGoals!, homeGoals!]];
                return [];
            });
            const wins = margins.filter(([scored, conceded]) => scored > conceded).length;
            const draws = margins.filter(([scored, conceded]) => scored === conceded).length;
            const goalsFor = margins.reduce((total, [scored]) => total + scored, 0);
            const goalsAgainst = margins.reduce((total, [, conceded]) => total + conceded, 0);
            return {
                ...row, wins, draws, goalsFor, goalsAgainst,
                matches: margins.length,
                losses: margins.length - wins - draws,
                goalDiff: goalsFor - goalsAgainst,
                points: wins * 3 + draws
            };
        })
        .sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor || a.rank - b.rank)
        .map((row, index) => ({ ...row, rank: index + 1 }));
};
