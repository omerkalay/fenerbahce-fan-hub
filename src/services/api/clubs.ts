import type { ClubPlayer, ClubSquadPlayer, ClubTable } from '../../types';
import {
    buildClubPlayer,
    listSharedCompetitions,
    parsePosition,
    type EspnAthlete,
    type EspnPlayerBio,
    type EspnPlayerLog,
    type EspnPlayerOverview,
} from '../../utils/clubPlayer';
import { countryOfLeague } from '../../utils/countryOfLeague';
import { findSamePlayer } from '../../utils/opponentPhotoLookup';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import { fetchWithSingleRetry, runSessionRequest } from './request-policy';
import { fetchEspnStandings, fetchTeamStandings } from './standings';
import { fetchUefaJourney } from './uefa-journey';

const SITE_API = 'https://site.web.api.espn.com/apis/site/v2/sports/soccer';
const PLAYER_API = 'https://site.web.api.espn.com/apis/common/v3/sports/soccer';
const SUPER_LIG = 'tur.1';

/** Numbers read during a match day go stale, and the app can stay open for days. */
const freshFor10Minutes = () => Math.floor(Date.now() / 600_000);

const readJson = async <T>(url: string): Promise<T> => {
    const response = await fetchWithSingleRetry(url);
    if (!response.ok) throw new Error(`ESPN club fetch failed: ${response.status}`);
    return await response.json() as T;
};

/** The table for a club's page: ours when it is in it, then our European one, then its own league. */
const loadClubTable = async (teamId: string): Promise<ClubTable | null> => {
    const seasonStartYear = getCurrentSeasonStartYear();
    const findRow = (rows: ClubTable['rows']) => rows.find(({ team }) => String(team.id) === teamId);

    const league = await fetchEspnStandings('super-lig', seasonStartYear);
    const leagueRow = findRow(league?.rows ?? []);
    if (league && leagueRow) return { row: leagueRow, rows: league.rows, leagueSlug: SUPER_LIG, leagueName: 'Süper Lig' };

    const journey = await runSessionRequest(
        `club-uefa-journey:${seasonStartYear}`, () => fetchUefaJourney(seasonStartYear), false, (data) => data !== null
    );
    const competition = journey?.participation.competition;
    const europeanRows = journey?.standings?.rows ?? [];
    const europeanRow = findRow(europeanRows);
    if (competition && europeanRow) {
        return { row: europeanRow, rows: europeanRows, leagueSlug: competition.mainSlug, leagueName: competition.shortName };
    }

    const { team } = await readJson<{ team?: { defaultLeague?: { slug?: string; name?: string } } }>(`${SITE_API}/all/teams/${teamId}`);
    const slug = team?.defaultLeague?.slug;
    if (!slug) return null;
    const rows = await fetchTeamStandings(slug, teamId);
    const row = findRow(rows);
    const country = slug.endsWith('.1') ? countryOfLeague(slug) : undefined;
    return row ? { row, rows, leagueSlug: slug, leagueName: country ? `${country} Ligi` : team.defaultLeague?.name ?? '' } : null;
};

/** Null for a club without a league table, such as one from an old European tie. */
export const fetchClubTable = (teamId: string): Promise<ClubTable | null> => runSessionRequest(
    `club-table:${teamId}:${freshFor10Minutes()}`, () => loadClubTable(teamId), false, (table) => table !== null
);

interface EspnRoster {
    athletes?: Array<{
        id: string;
        displayName: string;
        jersey?: string;
        position?: { abbreviation?: string };
        statistics?: { splits?: { categories?: Array<{ stats?: Array<{ name: string; value: number }> }> } };
    }>;
}

const loadClubSquad = async (teamId: string, leagueSlug: string): Promise<ClubSquadPlayer[]> => {
    const { athletes = [] } = await readJson<EspnRoster>(`${SITE_API}/${leagueSlug}/teams/${teamId}/roster`);
    return athletes.map(({ id, displayName, jersey, position, statistics }) => {
        const stats = (statistics?.splits?.categories ?? []).flatMap((category) => category.stats ?? []);
        const count = (name: string) => Number(stats.find((stat) => stat.name === name)?.value) || 0;
        return {
            id: String(id),
            name: displayName,
            jersey: jersey ?? null,
            position: parsePosition(position?.abbreviation),
            matches: count('appearances'),
            goals: count('totalGoals'),
            assists: count('goalAssists'),
        };
    });
};

/** A club's players with their numbers in that competition. */
export const fetchClubSquad = (teamId: string, leagueSlug: string): Promise<ClubSquadPlayer[]> => runSessionRequest(
    `club-squad:${leagueSlug}:${teamId}:${freshFor10Minutes()}`, () => loadClubSquad(teamId, leagueSlug), false, (squad) => squad.length > 0
);

/** Lineups and match events only name a player; ESPN's id is in the club's squad. */
export const findClubPlayerId = async (teamId: string, name: string): Promise<string | null> => {
    const table = await fetchClubTable(teamId);
    if (!table) return null;
    return findSamePlayer(name, await fetchClubSquad(teamId, table.leagueSlug))?.id ?? null;
};

const loadClubPlayer = async (id: string): Promise<ClubPlayer> => {
    const seasonStartYear = getCurrentSeasonStartYear();
    // The card is still worth opening without one of these.
    const optional = <T>(path: string) => readJson<T>(`${PLAYER_API}/${path}`).catch(() => null);
    const [overview, bio, details] = await Promise.all([
        readJson<EspnPlayerOverview>(`${PLAYER_API}/${SUPER_LIG}/athletes/${id}/overview`),
        optional<EspnPlayerBio>(`athletes/${id}/bio`),
        optional<{ athlete?: EspnAthlete }>(`${SUPER_LIG}/athletes/${id}`),
    ]);
    const logs = await Promise.all(listSharedCompetitions(overview, seasonStartYear).map((slug) => (
        optional<EspnPlayerLog>(`${slug}/athletes/${id}/gamelog?season=${seasonStartYear}&league=${slug}`)
    )));
    return buildClubPlayer({ id, seasonStartYear, overview, logs, bio, athlete: details?.athlete ?? null });
};

export const fetchClubPlayer = (id: string): Promise<ClubPlayer> => runSessionRequest(
    `club-player:${id}:${freshFor10Minutes()}`, () => loadClubPlayer(id)
);
