import { isDateInSeason } from '../../utils/seasons';
import { fetchWithSingleRetry, runSessionRequest } from './request-policy';

export const FENERBAHCE_ESPN_ID = '436';
export const GALATASARAY_ESPN_ID = '432';

interface EspnScheduleEvent {
    date?: string;
    competitions?: Array<{
        status?: { type?: { completed?: boolean } };
        competitors?: Array<{ id?: string; team?: { id?: string }; score?: { value?: number } }>;
    }>;
}

/** Points after each finished league match, starting from 0 before the first one. */
export const buildPointsRun = (events: EspnScheduleEvent[], teamId: string, seasonStartYear: number): number[] => {
    const results = events.flatMap((event) => {
        const competition = event.competitions?.[0];
        if (!event.date || !isDateInSeason(event.date, seasonStartYear) || competition?.status?.type?.completed !== true) return [];
        const isTeam = (item: { id?: string; team?: { id?: string } }) => String(item.team?.id ?? item.id) === teamId;
        const own = competition.competitors?.find(isTeam)?.score?.value;
        const other = competition.competitors?.find((item) => !isTeam(item))?.score?.value;
        if (typeof own !== 'number' || typeof other !== 'number') return [];
        return [{ time: new Date(event.date).getTime(), points: own > other ? 3 : own === other ? 1 : 0 }];
    });
    return results
        .sort((left, right) => left.time - right.time)
        .reduce((run, { points }) => [...run, run[run.length - 1] + points], [0]);
};

export const fetchPointsRun = (teamId: string, seasonStartYear: number): Promise<number[]> => runSessionRequest(
    `points-run:${teamId}:${seasonStartYear}`,
    async () => {
        const response = await fetchWithSingleRetry(
            `https://site.api.espn.com/apis/site/v2/sports/soccer/tur.1/teams/${teamId}/schedule?season=${seasonStartYear}`
        );
        if (!response.ok) throw new Error(`ESPN schedule failed: ${response.status}`);
        const data = await response.json() as { events?: EspnScheduleEvent[] };
        return buildPointsRun(Array.isArray(data.events) ? data.events : [], teamId, seasonStartYear);
    }
);
