import { isDateInSeason } from '../../utils/seasons';
import { fetchWithSingleRetry, runSessionRequest } from './request-policy';

export const FENERBAHCE_ESPN_ID = '436';

interface EspnScheduleCompetitor {
    id?: string;
    homeAway?: string;
    team?: { id?: string; displayName?: string };
    score?: { value?: number };
}

interface EspnScheduleEvent {
    id?: string;
    date?: string;
    competitions?: Array<{
        status?: { type?: { completed?: boolean } };
        competitors?: EspnScheduleCompetitor[];
    }>;
}

export interface LeagueResult {
    id: string;
    date: string;
    isHome: boolean;
    opponentId: string;
    opponentName: string;
    own: number;
    other: number;
}

/** A team's finished league matches of one season, oldest first. */
export const readLeagueResults = (events: EspnScheduleEvent[], teamId: string, seasonStartYear: number): LeagueResult[] => events
    .flatMap((event) => {
        const competition = event.competitions?.[0];
        if (!event.date || !isDateInSeason(event.date, seasonStartYear) || competition?.status?.type?.completed !== true) return [];
        const idOf = (item: EspnScheduleCompetitor) => String(item.team?.id ?? item.id);
        const team = competition.competitors?.find((item) => idOf(item) === teamId);
        const opponent = competition.competitors?.find((item) => idOf(item) !== teamId);
        const own = team?.score?.value;
        const other = opponent?.score?.value;
        if (!team || !opponent || typeof own !== 'number' || typeof other !== 'number') return [];
        return [{
            id: String(event.id ?? event.date),
            date: event.date,
            isHome: team.homeAway === 'home',
            opponentId: idOf(opponent),
            opponentName: opponent.team?.displayName ?? '',
            own,
            other
        }];
    })
    .sort((left, right) => new Date(left.date).getTime() - new Date(right.date).getTime());

export const pointsOf = (own: number, other: number): number => (own > other ? 3 : own === other ? 1 : 0);

/** Points after each finished league match, starting from 0 before the first one. */
export const buildPointsRun = (events: EspnScheduleEvent[], teamId: string, seasonStartYear: number): number[] =>
    readLeagueResults(events, teamId, seasonStartYear)
        .reduce((run, { own, other }) => [...run, run[run.length - 1] + pointsOf(own, other)], [0]);

const fetchSchedule = (teamId: string, seasonStartYear: number): Promise<EspnScheduleEvent[]> => runSessionRequest(
    `league-schedule:${teamId}:${seasonStartYear}`,
    async () => {
        const response = await fetchWithSingleRetry(
            `https://site.api.espn.com/apis/site/v2/sports/soccer/tur.1/teams/${teamId}/schedule?season=${seasonStartYear}`
        );
        if (!response.ok) throw new Error(`ESPN schedule failed: ${response.status}`);
        const data = await response.json() as { events?: EspnScheduleEvent[] };
        return Array.isArray(data.events) ? data.events : [];
    }
);

export const fetchPointsRun = async (teamId: string, seasonStartYear: number): Promise<number[]> =>
    buildPointsRun(await fetchSchedule(teamId, seasonStartYear), teamId, seasonStartYear);

export const fetchLeagueResults = async (teamId: string, seasonStartYear: number): Promise<LeagueResult[]> =>
    readLeagueResults(await fetchSchedule(teamId, seasonStartYear), teamId, seasonStartYear);
