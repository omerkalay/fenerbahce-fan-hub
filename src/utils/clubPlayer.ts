import type { ClubPlayer, ClubPlayerMatch, ClubPlayerNumbers } from '../types';
import { toTurkishCountry } from './countryNames';
import { localizeCompetitionName } from './localize';
import { isFenerbahce } from './uefaTies';

/** The parts of ESPN's player answers that the card reads. */
export interface EspnPlayerOverview {
    statistics?: { names?: string[]; splits?: Array<{ displayName: string; leagueSlug: string; stats: string[] }> };
    gameLog?: { statistics?: Array<{ names: string[]; events: EspnMatchStats[] }>; events?: Record<string, EspnPlayerMatch> };
}

interface EspnMatchStats {
    eventId: string;
    stats: string[];
}

interface EspnPlayerMatch {
    id: string;
    gameDate: string;
    leagueName?: string;
    homeTeamId: string;
    awayTeamId: string;
    homeTeamScore?: string;
    awayTeamScore?: string;
    gameResult?: string;
    opponent: { id: string; displayName: string; logo?: string };
}

export interface EspnPlayerLog {
    names?: string[];
    events?: Record<string, EspnPlayerMatch>;
    seasonTypes?: Array<{ categories?: Array<{ events?: EspnMatchStats[] }> }>;
}

export interface EspnPlayerBio {
    teamHistory?: Array<{ id: string; slug?: string; displayName: string; logo?: string; seasons?: string }>;
}

export interface EspnAthlete {
    jersey?: string;
    age?: number;
    position?: { abbreviation?: string };
}

type Split = NonNullable<NonNullable<EspnPlayerOverview['statistics']>['splits']>[number];

const STAT_NAMES: Record<keyof ClubPlayerNumbers, string> = {
    starts: 'starts',
    goals: 'totalGoals',
    assists: 'goalAssists',
    shots: 'totalShots',
    shotsOnTarget: 'shotsOnTarget',
    yellowCards: 'yellowCards',
    saves: 'saves',
    conceded: 'goalsConceded',
    cleanSheets: 'cleanSheet',
};

const LEAGUE_SLUG = /^[a-z]+\.\d+$/;
/** The cups between clubs; ESPN files national teams under "uefa." too. */
const EUROPE_SLUG = /^uefa\.(champions|europa|super_cup)/;
const YOUTH_OR_SECOND_TEAM = /^Jong |\bU-?\d\d\b| (II|B)$/;

export const parsePosition = (value: string | undefined): ClubPlayer['position'] => (
    value === 'G' || value === 'D' || value === 'M' || value === 'F' ? value : null
);

const listSeasonSplits = (overview: EspnPlayerOverview | null, seasonStartYear: number): Split[] => {
    const season = `${seasonStartYear}-${String(seasonStartYear + 1).slice(-2)} `;
    // Leagues that follow the calendar year have the year alone.
    return (overview?.statistics?.splits ?? []).filter(({ displayName }) => (
        displayName.startsWith(season) || displayName.startsWith(`${seasonStartYear} `)
    ));
};

const sumNumbers = (names: string[], splits: Split[]): ClubPlayerNumbers | null => {
    if (splits.length === 0) return null;
    const sum = (name: string) => splits.reduce((total, { stats }) => total + (Number(stats[names.indexOf(name)]) || 0), 0);
    return Object.fromEntries(Object.entries(STAT_NAMES).map(([key, name]) => [key, sum(name)])) as unknown as ClubPlayerNumbers;
};

const COMPETITIONS: Array<[RegExp, string]> = [
    [/LALIGA/i, 'La Liga'],
    [/^English Premier League$/i, 'Premier Lig'],
    [/Copa del Rey/i, 'Kral Kupası'],
    [/Nations League/i, 'Uluslar Ligi'],
    [/World Cup Qualifying/i, 'Dünya Kupası elemeleri'],
    [/^FIFA World Cup$/i, 'Dünya Kupası'],
    [/^UEFA European Championship Qualifying/i, 'Avrupa Şampiyonası elemeleri'],
    [/Under-21 Championship Qualifying/i, 'U21 Avrupa Şampiyonası elemeleri'],
    [/Under-21 Championship/i, 'U21 Avrupa Şampiyonası'],
    [/^(UEFA )?European Championship$/i, 'Avrupa Şampiyonası'],
    [/Africa Cup of Nations Qualifying/i, 'Afrika Uluslar Kupası elemeleri'],
    [/Africa Cup of Nations/i, 'Afrika Uluslar Kupası'],
    [/^International Friendly$/i, 'Hazırlık maçı']
];
/** ESPN puts the country before most leagues: "Italian Serie A". */
const COUNTRY_WORD = /^(English|Spanish|Italian|German|French|Dutch|Portuguese|Belgian|Scottish|Saudi|Greek|Austrian|Russian|Polish|Danish|Swiss|Brazilian|Argentine) /;

const nameCompetition = (name: string): string => (
    COMPETITIONS.find(([pattern]) => pattern.test(name))?.[1]
    ?? localizeCompetitionName(name).replace(/^UEFA /, '').replace(COUNTRY_WORD, '')
);

const toMatch = (event: EspnPlayerMatch, names: string[], stats: string[]): ClubPlayerMatch | null => {
    if (!event.homeTeamScore || !event.awayTeamScore) return null;
    const count = (name: string) => Number(stats[names.indexOf(name)]) || 0;
    const role = stats[names.indexOf('appearances')];
    const { gameResult } = event;
    return {
        id: event.id,
        date: event.gameDate,
        competition: nameCompetition(event.leagueName ?? ''),
        opponent: { id: String(event.opponent.id), name: toTurkishCountry(event.opponent.displayName) ?? event.opponent.displayName, logo: event.opponent.logo ?? '' },
        isHome: String(event.homeTeamId) !== String(event.opponent.id),
        score: `${event.homeTeamScore}-${event.awayTeamScore}`,
        result: gameResult === 'W' || gameResult === 'D' || gameResult === 'L' ? gameResult : null,
        started: role ? role === 'Started' : null,
        goals: count('totalGoals'),
        assists: count('goalAssists'),
        yellowCards: count('yellowCards'),
        redCards: count('redCards'),
    };
};

const newestFirst = (left: ClubPlayerMatch, right: ClubPlayerMatch) => Date.parse(right.date) - Date.parse(left.date);

/** The competitions of the season in which he can have met Fenerbahçe. */
export const listSharedCompetitions = (overview: EspnPlayerOverview | null, seasonStartYear: number): string[] => (
    [...new Set(listSeasonSplits(overview, seasonStartYear)
        .map(({ leagueSlug }) => leagueSlug)
        .filter((slug) => slug === 'tur.1' || EUROPE_SLUG.test(slug)))]
);

const listMeetings = (log: EspnPlayerLog | null): ClubPlayerMatch[] => {
    const stats = (log?.seasonTypes ?? []).flatMap(({ categories = [] }) => categories.flatMap(({ events = [] }) => events));
    return Object.values(log?.events ?? {})
        .filter(({ opponent }) => isFenerbahce(opponent.id))
        .flatMap((event) => toMatch(event, log?.names ?? [], stats.find(({ eventId }) => eventId === event.id)?.stats ?? []) ?? []);
};

export const buildClubPlayer = ({ id, seasonStartYear, overview, logs, bio, athlete }: {
    id: string;
    seasonStartYear: number;
    overview: EspnPlayerOverview | null;
    logs: Array<EspnPlayerLog | null>;
    bio: EspnPlayerBio | null;
    athlete: EspnAthlete | null;
}): ClubPlayer => {
    const names = overview?.statistics?.names ?? [];
    const splits = listSeasonSplits(overview, seasonStartYear);
    const lastLog = overview?.gameLog?.statistics?.[0];

    return {
        id,
        jersey: athlete?.jersey ?? null,
        position: parsePosition(athlete?.position?.abbreviation),
        age: athlete?.age ?? null,
        league: sumNumbers(names, splits.filter(({ leagueSlug }) => LEAGUE_SLUG.test(leagueSlug))),
        europe: sumNumbers(names, splits.filter(({ leagueSlug }) => EUROPE_SLUG.test(leagueSlug))),
        lastMatches: (lastLog?.events ?? []).flatMap(({ eventId, stats }) => {
            const event = overview?.gameLog?.events?.[eventId];
            return event ? toMatch(event, lastLog?.names ?? [], stats) ?? [] : [];
        }).sort(newestFirst),
        // For a competition without a log of its own ESPN sends the league's again.
        againstUs: [...new Map(logs.flatMap(listMeetings).map((match) => [match.id, match])).values()].sort(newestFirst),
        // National teams have a country code of at most three letters, a few of them a longer one.
        formerClubs: (bio?.teamHistory ?? [])
            .filter(({ slug = '', displayName, seasons = '' }) => (
                (slug.includes('.') || slug.length > 3) && !YOUTH_OR_SECOND_TEAM.test(displayName) && !toTurkishCountry(displayName) && !/CURRENT/i.test(seasons)
            ))
            .map((club) => ({ id: String(club.id), name: club.displayName, logo: club.logo ?? '', seasons: club.seasons ?? '' })),
    };
};
