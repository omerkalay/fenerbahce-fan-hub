import { database } from '../../firebase';
import { ref, get, onValue } from 'firebase/database';
import { localizePlayerName } from '../../utils/playerDisplay';
import type { FixtureMatch, FormMatch, PlayerStat, PlayerStatDetail, PlayerStatusEntry } from '../../types';
import { readCachedFixtures } from './data-source';
import { ESPN_OFFICIAL_COMPETITIONS, fetchEspnFenerbahceFixtures } from './espn-fixtures';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import { fetchWithSingleRetry, runSessionRequest, settleWithConcurrency } from './request-policy';

const ESPN_FENERBAHCE_TEAM_ID = '436';
const ESPN_SITE_API_ROOT = 'https://site.api.espn.com/apis/site/v2/sports/soccer';

interface EspnRosterStat {
    name?: string;
    value?: number;
}

interface EspnRosterAthlete {
    id?: string;
    displayName?: string;
    statistics?: {
        splits?: {
            categories?: Array<{
                stats?: EspnRosterStat[];
            }>;
        };
    };
}

interface RosterPlayer {
    name: string;
    goals: number;
    assists: number;
    detail: PlayerStatDetail;
}

const DETAIL_STATS: Record<keyof PlayerStatDetail, string> = {
    matches: 'appearances',
    shots: 'totalShots',
    shotsOnTarget: 'shotsOnTarget',
    foulsCommitted: 'foulsCommitted',
    foulsSuffered: 'foulsSuffered',
    offsides: 'offsides',
    saves: 'saves',
    conceded: 'goalsConceded'
};
const DETAIL_KEYS = Object.keys(DETAIL_STATS) as Array<keyof PlayerStatDetail>;

const buildDetail = (valueOf: (key: keyof PlayerStatDetail) => number) => (
    Object.fromEntries(DETAIL_KEYS.map((key) => [key, valueOf(key)])) as unknown as PlayerStatDetail
);

type RosterStatsMap = Map<string, RosterPlayer>;

interface RosterFetchResult {
    players: RosterStatsMap;
    ok: boolean;
}

const getAthleteStat = (athlete: EspnRosterAthlete, statName: string): number => {
    const categories = athlete.statistics?.splits?.categories ?? [];
    for (const cat of categories) {
        const found = cat.stats?.find(s => s.name === statName);
        if (found?.value != null) return found.value;
    }
    return 0;
};

const fetchRosterFromLeague = async (leagueSlug: string, seasonStartYear: number): Promise<RosterFetchResult> => {
    const map: RosterStatsMap = new Map<string, RosterPlayer>();
    try {
        const url = `${ESPN_SITE_API_ROOT}/${leagueSlug}/teams/${ESPN_FENERBAHCE_TEAM_ID}/roster?season=${seasonStartYear}`;
        const response = await fetchWithSingleRetry(url);
        if (!response.ok) {
            return { players: map, ok: false };
        }
        const data = await response.json();
        const athletes: EspnRosterAthlete[] = data?.athletes ?? [];
        for (const a of athletes) {
            const id = String(a.id ?? '');
            if (!id) continue;
            map.set(id, {
                name: localizePlayerName(String(a.displayName ?? '')),
                goals: getAthleteStat(a, 'totalGoals'),
                assists: getAthleteStat(a, 'goalAssists'),
                detail: buildDetail((key) => getAthleteStat(a, DETAIL_STATS[key])),
            });
        }
        return { players: map, ok: true };
    } catch {
        return { players: map, ok: false };
    }
};

const loadPlayerStats = async (
    seasonStartYear = getCurrentSeasonStartYear()
): Promise<PlayerStat[]> => {
    try {
        const competitionSlugs = ESPN_OFFICIAL_COMPETITIONS.map((competition) => competition.slug);
        const settled = await settleWithConcurrency(
            competitionSlugs,
            3,
            (slug) => fetchRosterFromLeague(slug, seasonStartYear)
        );
        const results = settled.map((result) => result.status === 'fulfilled'
            ? result.value
            : { players: new Map(), ok: false });
        const league = results[competitionSlugs.indexOf('tur.1')];
        const european = results.filter((_, index) => competitionSlugs[index] !== 'tur.1');

        if (!league.ok && european.every((result) => !result.ok)) {
            throw new Error('All ESPN player stats sources failed.');
        }

        const europeanPlayers = new Map<string, RosterPlayer>();
        european.forEach((result) => {
            result.players.forEach((player, id) => {
                const current = europeanPlayers.get(id) || { name: player.name, goals: 0, assists: 0, detail: buildDetail(() => 0) };
                europeanPlayers.set(id, {
                    name: current.name,
                    goals: current.goals + player.goals,
                    assists: current.assists + player.assists,
                    detail: buildDetail((key) => current.detail[key] + player.detail[key])
                });
            });
        });

        const allIds = new Set([...league.players.keys(), ...europeanPlayers.keys()]);
        const players: PlayerStat[] = [];

        for (const id of allIds) {
            const lg = league.players.get(id);
            const eu = europeanPlayers.get(id);
            const name = lg?.name || eu?.name || '';
            const leagueGoals = lg?.goals ?? 0;
            const leagueAssists = lg?.assists ?? 0;
            const europaGoals = eu?.goals ?? 0;
            const europaAssists = eu?.assists ?? 0;

            players.push({
                playerId: id,
                name,
                goals: leagueGoals + europaGoals,
                assists: leagueAssists + europaAssists,
                appearances: (lg?.detail.matches ?? 0) + (eu?.detail.matches ?? 0),
                leagueGoals,
                leagueAssists,
                europaGoals,
                europaAssists,
                ...(lg?.detail.matches ? { leagueDetail: lg.detail } : {}),
                ...(eu?.detail.matches ? { europaDetail: eu.detail } : {}),
            });
        }

        return players;
    } catch (error) {
        console.error('Error fetching player stats:', error);
        if (error instanceof Error) throw error;
        throw new Error('Player stats fetch failed.');
    }
};

export const fetchPlayerStats = (
    seasonStartYear = getCurrentSeasonStartYear(),
    options: { force?: boolean } = {}
): Promise<PlayerStat[]> => runSessionRequest(
    `espn-player-stats:${seasonStartYear}`,
    () => loadPlayerStats(seasonStartYear),
    options.force === true
);

const FORM_MATCH_COUNT = 6;
const POSSESSION_KEYS = ['possessionPct', 'possession'];

const readPossession = async (match: FixtureMatch): Promise<number | null> => {
    try {
        const stats = (await get(ref(database, `cache/matchSummaries/${match.id}/stats`))).val() as Array<{ key?: string; homeValue?: string; awayValue?: string }> | null;
        const entry = Array.isArray(stats) ? stats.find(({ key }) => key && POSSESSION_KEYS.includes(key)) : null;
        const value = parseFloat(String(match.isFbHome ? entry?.homeValue : entry?.awayValue).replace('%', ''));
        return value > 0 ? value : null;
    } catch (error) {
        console.warn('Possession of a recent match could not be loaded:', error);
        return null;
    }
};

/** The last six official matches, oldest first. */
export const fetchRecentForm = async (useSnapshot: boolean): Promise<FormMatch[]> => {
    const fixtures = useSnapshot ? await readCachedFixtures(getCurrentSeasonStartYear()) : await fetchEspnFenerbahceFixtures();
    if (!fixtures || fixtures.error) throw new Error('Fixtures for the recent form are unavailable.');

    const recent = (fixtures.matches ?? [])
        .filter((match) => match.status.completed && match.resultCode && match.competitionGroup !== 'friendly')
        .sort((left, right) => new Date(left.date).getTime() - new Date(right.date).getTime())
        .slice(-FORM_MATCH_COUNT);

    return Promise.all(recent.map(async (match) => ({
        match,
        scored: Number(match.fbTeam.score) || 0,
        conceded: Number(match.opponentTeam.score) || 0,
        possession: await readPossession(match)
    })));
};

export const parsePlayerStatus = (raw: unknown): PlayerStatusEntry[] => {
    if (!raw) return [];
    const entries: unknown[] = Array.isArray(raw) ? raw : Object.values(raw as Record<string, unknown>);

    return entries
        .filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry === 'object')
        .map(entry => {
            const statusValue = String(entry.status ?? 'fit');
            const validStatuses: PlayerStatusEntry['status'][] = ['injured', 'suspended', 'card-risk', 'doubtful', 'fit'];
            const status: PlayerStatusEntry['status'] = validStatuses.includes(statusValue as PlayerStatusEntry['status'])
                ? (statusValue as PlayerStatusEntry['status'])
                : 'fit';
            const sourceValue: PlayerStatusEntry['source'] = entry.source === 'squad' || entry.source === 'manual'
                ? entry.source
                : undefined;

            return {
                ...(entry.playerId ? { playerId: String(entry.playerId) } : {}),
                ...(sourceValue ? { source: sourceValue } : {}),
                name: String(entry.name ?? ''),
                status,
                detail: String(entry.detail ?? ''),
                returnDate: String(entry.returnDate ?? ''),
                updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
            };
        })
        .filter(entry => entry.name.trim().length > 0);
};

export const fetchPlayerStatus = async (): Promise<PlayerStatusEntry[]> => {
    try {
        const snapshot = await get(ref(database, 'admin/playerStatus'));
        return parsePlayerStatus(snapshot.val());
    } catch (error) {
        console.error('Error fetching player status:', error);
        if (error instanceof Error) throw error;
        throw new Error('Player status fetch failed.');
    }
};

export const subscribePlayerStatus = (
    onData: (entries: PlayerStatusEntry[]) => void,
    onError: (error: Error) => void
): (() => void) => onValue(
    ref(database, 'admin/playerStatus'),
    (snapshot) => onData(parsePlayerStatus(snapshot.val())),
    (error) => onError(error)
);
