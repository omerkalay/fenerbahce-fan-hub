import { getCurrentSeasonStartYear, isDateInSeason } from '../../utils/seasons';
import type { LeagueMatch } from '../../types';
import { fetchWithSingleRetry, runSessionRequest } from './request-policy';

const SCOREBOARD_URL = 'https://site.api.espn.com/apis/site/v2/sports/soccer/tur.1/scoreboard';

interface EspnScoreboardCompetitor {
    id?: string;
    homeAway?: string;
    score?: string | { value?: number };
    team?: { id?: string; displayName?: string; shortDisplayName?: string };
}

export interface EspnScoreboardEvent {
    id?: string;
    date?: string;
    season?: { year?: number };
    status?: { type?: { name?: string; state?: string; completed?: boolean } };
    competitions?: Array<{
        date?: string;
        timeValid?: boolean;
        competitors?: EspnScoreboardCompetitor[];
        status?: { type?: { name?: string; state?: string; completed?: boolean } };
    }>;
}

const parseTeam = (competitor: EspnScoreboardCompetitor) => {
    const name = competitor.team?.displayName ?? 'Takım';
    return {
        id: String(competitor.team?.id ?? competitor.id ?? ''),
        name,
        shortName: competitor.team?.shortDisplayName ?? name
    };
};

const parseGoals = (score: EspnScoreboardCompetitor['score']): number | null => {
    const raw = score && typeof score === 'object' ? score.value : score;
    if (raw === undefined || raw === null || raw === '') return null;
    const goals = Number(raw);
    return Number.isFinite(goals) ? goals : null;
};

export const normalizeLeagueMatch = (event: EspnScoreboardEvent): LeagueMatch | null => {
    const competition = event.competitions?.[0];
    const home = competition?.competitors?.find((item) => item.homeAway === 'home');
    const away = competition?.competitors?.find((item) => item.homeAway === 'away');
    const date = event.date ?? competition?.date;
    if (!event.id || !date || !home || !away) return null;

    const status = competition?.status?.type ?? event.status?.type;
    const statusName = String(status?.name ?? '');
    if (/CANCEL/i.test(statusName)) return null;
    const homeGoals = parseGoals(home.score);
    const awayGoals = parseGoals(away.score);
    const completed = status?.completed === true && homeGoals !== null && awayGoals !== null;

    return {
        id: String(event.id),
        date,
        timeValid: competition?.timeValid !== false,
        completed,
        postponed: !completed && /POSTPONED|ABANDONED|SUSPENDED/i.test(statusName),
        home: parseTeam(home),
        away: parseTeam(away),
        homeGoals: completed ? homeGoals : null,
        awayGoals: completed ? awayGoals : null
    };
};

const loadLeagueFixtures = async (seasonStartYear: number): Promise<LeagueMatch[] | null> => {
    try {
        // Half a season is worse than none here: missing matches would give wrong totals.
        const pages = await Promise.all([seasonStartYear, seasonStartYear + 1].map(async (year) => {
            const response = await fetchWithSingleRetry(`${SCOREBOARD_URL}?dates=${year}&limit=1000`);
            if (!response.ok) throw new Error(`ESPN league fixtures failed: ${response.status}`);
            return response.json() as Promise<{ events?: EspnScoreboardEvent[] }>;
        }));
        const matches = pages
            .flatMap((page) => page.events ?? [])
            .filter((event) => event.season?.year === undefined || event.season.year === seasonStartYear)
            .map(normalizeLeagueMatch)
            .filter((match): match is LeagueMatch => match !== null && isDateInSeason(match.date, seasonStartYear));
        const unique = Array.from(new Map(matches.map((match) => [match.id, match])).values());
        return unique.length > 0
            ? unique.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
            : null;
    } catch (error) {
        console.error('Error fetching Süper Lig fixtures:', error);
        return null;
    }
};

/** Every Süper Lig match of the season, straight from ESPN (no RapidAPI call). */
export const fetchLeagueFixtures = (
    seasonStartYear = getCurrentSeasonStartYear()
): Promise<LeagueMatch[] | null> => runSessionRequest(
    `espn-league-fixtures:${seasonStartYear}`,
    () => loadLeagueFixtures(seasonStartYear),
    false,
    (data) => data !== null
);
