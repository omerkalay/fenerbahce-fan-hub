import { getCurrentSeasonStartYear, isDateInSeason } from '../../utils/seasons';
import type { LeagueMatch, LiveLeagueMatch } from '../../types';
import { fetchWithSingleRetry, runSessionRequest } from './request-policy';

const SUPER_LIG = 'tur.1';
const getScoreboardUrl = (slug: string): string => `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`;

interface EspnScoreboardCompetitor {
    id?: string;
    homeAway?: string;
    score?: string | { value?: number };
    team?: { id?: string; displayName?: string; shortDisplayName?: string; logo?: string };
}

export interface EspnScoreboardEvent {
    id?: string;
    date?: string;
    season?: { year?: number; slug?: string };
    status?: { type?: { name?: string; state?: string; completed?: boolean } };
    competitions?: Array<{
        date?: string;
        timeValid?: boolean;
        competitors?: EspnScoreboardCompetitor[];
        status?: { displayClock?: string; type?: { name?: string; state?: string; completed?: boolean } };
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

/** Unlike the season list, this one keeps the running score and clock. */
export const normalizeLiveLeagueMatch = (event: EspnScoreboardEvent): LiveLeagueMatch | null => {
    const match = normalizeLeagueMatch(event);
    if (!match) return null;
    const competition = event.competitions![0];
    const competitor = (side: string) => competition.competitors!.find((item) => item.homeAway === side)!;
    const home = competitor('home');
    const away = competitor('away');
    const status = competition.status?.type ?? event.status?.type;
    const homeGoals = parseGoals(home.score);
    const awayGoals = parseGoals(away.score);
    const live = status?.state === 'in' && !match.postponed && homeGoals !== null && awayGoals !== null;
    // ESPN writes stoppage time as 45'+2'.
    const clock = /HALF_?TIME/i.test(String(status?.name ?? ''))
        ? 'Devre'
        : competition.status?.displayClock?.replace("'+", '+') || 'Canlı';
    return {
        ...match,
        state: match.completed ? 'finished' : live ? 'live' : 'pre',
        clock: live ? clock : null,
        homeGoals: live ? homeGoals : match.homeGoals,
        awayGoals: live ? awayGoals : match.awayGoals,
        homeLogo: home.team?.logo ?? null,
        awayLogo: away.team?.logo ?? null
    };
};

const getUtcDay = (now = new Date()): string => now.toISOString().slice(0, 10).replace(/-/g, '');

/** Knockout ties of a European cup are no part of its table. */
const countsForTable = (event: EspnScoreboardEvent, slug: string): boolean => (
    !slug.startsWith('uefa.') || event.season?.slug === 'league-phase'
);

/** Today's matches that count for the table. Every kick-off and final whistle falls on the same UTC day. */
export const fetchTodaysLeagueMatches = async (slug = SUPER_LIG): Promise<LiveLeagueMatch[] | null> => {
    try {
        const response = await fetchWithSingleRetry(`${getScoreboardUrl(slug)}?dates=${getUtcDay()}`);
        if (!response.ok) return null;
        const data = await response.json() as { events?: EspnScoreboardEvent[] };
        return (data.events ?? [])
            .filter((event) => countsForTable(event, slug))
            .map(normalizeLiveLeagueMatch)
            .filter((match): match is LiveLeagueMatch => match !== null);
    } catch {
        return null;
    }
};

const loadLeagueFixtures = async (seasonStartYear: number, slug: string): Promise<LeagueMatch[] | null> => {
    try {
        // Half a season is worse than none here: missing matches would give wrong totals.
        const pages = await Promise.all([seasonStartYear, seasonStartYear + 1].map(async (year) => {
            const response = await fetchWithSingleRetry(`${getScoreboardUrl(slug)}?dates=${year}&limit=1000`);
            if (!response.ok) throw new Error(`ESPN league fixtures failed: ${response.status}`);
            return response.json() as Promise<{ events?: EspnScoreboardEvent[] }>;
        }));
        const matches = pages
            .flatMap((page) => page.events ?? [])
            .filter((event) => event.season?.year === undefined || event.season.year === seasonStartYear)
            .filter((event) => countsForTable(event, slug))
            .map(normalizeLeagueMatch)
            .filter((match): match is LeagueMatch => match !== null && isDateInSeason(match.date, seasonStartYear));
        const unique = Array.from(new Map(matches.map((match) => [match.id, match])).values());
        return unique.length > 0
            ? unique.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
            : null;
    } catch (error) {
        console.error('Error fetching league fixtures:', error);
        return null;
    }
};

/** Every match behind a league table, straight from ESPN (no RapidAPI call). Read once a day per page. */
export const fetchLeagueFixtures = (
    seasonStartYear = getCurrentSeasonStartYear(),
    slug = SUPER_LIG,
    options: { force?: boolean } = {}
): Promise<LeagueMatch[] | null> => runSessionRequest(
    `espn-league-fixtures:${slug}:${seasonStartYear}:${getUtcDay()}`,
    () => loadLeagueFixtures(seasonStartYear, slug),
    options.force === true,
    (data) => data !== null
);
