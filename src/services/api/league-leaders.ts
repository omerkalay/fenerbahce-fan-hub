import type { LeagueLeader, LeagueLeaders } from '../../types';
import { fetchWithSingleRetry, runSessionRequest } from './request-policy';

interface EspnLeader {
    value?: number;
    athlete?: { id?: string; displayName?: string; team?: { id?: string; displayName?: string } };
}

const readLeaders = (leaders: EspnLeader[] | undefined): LeagueLeader[] => {
    const rows = (leaders ?? []).flatMap(({ value, athlete }) => (
        athlete?.id && athlete.displayName && athlete.team?.id && Number(value) > 0
            ? [{ id: athlete.id, name: athlete.displayName, teamId: athlete.team.id, teamName: athlete.team.displayName ?? '', value: Number(value) }]
            : []
    ));
    // Players level on goals share their place.
    return rows.map((row) => ({ ...row, place: rows.findIndex(({ value }) => value === row.value) + 1 }));
};

const loadLeagueLeaders = async (slug: string, seasonStartYear: number): Promise<LeagueLeaders> => {
    const response = await fetchWithSingleRetry(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/statistics?season=${seasonStartYear}`);
    if (!response.ok) throw new Error(`ESPN leaders failed: ${response.status}`);
    const data = await response.json() as { stats?: Array<{ name?: string; leaders?: EspnLeader[] }> };
    const find = (name: string) => readLeaders(data.stats?.find((stat) => stat.name === name)?.leaders);
    return { goals: find('goalsLeaders'), assists: find('assistsLeaders') };
};

/** The first fifty scorers and assisters of a whole competition, straight from ESPN (no RapidAPI call). */
export const fetchLeagueLeaders = (slug: string, seasonStartYear: number): Promise<LeagueLeaders> => runSessionRequest(
    `espn-leaders:${slug}:${seasonStartYear}`,
    () => loadLeagueLeaders(slug, seasonStartYear)
);
