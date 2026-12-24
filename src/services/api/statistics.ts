import { database } from '../../firebase';
import { ref, get, onValue } from 'firebase/database';
import { localizePlayerName } from '../../utils/playerDisplay';
import type { PlayerStat, FormResult, PlayerStatusEntry } from '../../types';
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

type RosterStatsMap = Map<string, { name: string; goals: number; assists: number; appearances: number }>;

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
    const map: RosterStatsMap = new Map<string, { name: string; goals: number; assists: number; appearances: number }>();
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
                appearances: getAthleteStat(a, 'appearances'),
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

        const europeanPlayers = new Map<string, { name: string; goals: number; assists: number; appearances: number }>();
        european.forEach((result) => {
            result.players.forEach((player, id) => {
                const current = europeanPlayers.get(id) || { name: player.name, goals: 0, assists: 0, appearances: 0 };
                current.goals += player.goals;
                current.assists += player.assists;
                current.appearances += player.appearances;
                europeanPlayers.set(id, current);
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
                appearances: (lg?.appearances ?? 0) + (eu?.appearances ?? 0),
                leagueGoals,
                leagueAssists,
                europaGoals,
                europaAssists,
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

const RESULT_CODE_MAP: Record<string, FormResult['result']> = { G: 'W', M: 'L', B: 'D' };

const POSSESSION_KEYS = ['possessionPct', 'possession'];

export const fetchFormResults = async (): Promise<FormResult[]> => {
    try {
        const fixtureData = await fetchEspnFenerbahceFixtures();
        if (fixtureData.error) {
            throw new Error('ESPN fixture data unavailable.');
        }
        if (!fixtureData.matches || fixtureData.matches.length === 0) return [];

        const completed = fixtureData.matches.filter(m => m.status.completed && m.resultCode && m.competitionGroup !== 'friendly');

        const results: FormResult[] = completed.map(m => ({
            matchId: m.id,
            date: m.date,
            opponent: m.opponentTeam.shortName || m.opponentTeam.name,
            result: RESULT_CODE_MAP[m.resultCode!] || 'D',
            score: `${m.homeTeam.score ?? '0'}-${m.awayTeam.score ?? '0'}`,
            isHome: m.isFbHome,
        }));

        results.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const recent = results.slice(0, 6);

        // Enrich with possession data from match summaries
        try {
            const summaryPromises = recent.map(r =>
                get(ref(database, `cache/matchSummaries/${r.matchId}`))
            );
            const snapshots = await Promise.all(summaryPromises);
            snapshots.forEach((snap, i) => {
                const summary = snap.val();
                if (!summary?.stats) return;
                const stats: Array<{ key?: string; label?: string; homeValue?: string; awayValue?: string }> = summary.stats;
                const possessionStat = stats.find(s => s.key && POSSESSION_KEYS.includes(s.key));
                if (!possessionStat) return;
                const fbValue = recent[i].isHome ? possessionStat.homeValue : possessionStat.awayValue;
                const parsed = parseFloat(String(fbValue).replace('%', ''));
                if (!isNaN(parsed)) recent[i].possession = parsed;
            });
        } catch (e) {
            console.warn('Could not enrich form results with possession data:', e);
        }

        return recent;
    } catch (error) {
        console.error('Error fetching form results:', error);
        if (error instanceof Error) throw error;
        throw new Error('Form results fetch failed.');
    }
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
