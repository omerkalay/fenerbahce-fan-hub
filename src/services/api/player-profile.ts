import { get, ref } from 'firebase/database';
import { database } from '../../firebase';
import { fetchPlayerStats } from './statistics';
import { fetchSquadWithFormer } from './fixtures';
import { readCachedStatistics } from './data-source';
import { runSessionRequest } from './request-policy';
import type { DataSourceMode, Player, PlayerMatchRecord, PlayerStat, SeasonCards, XiPicksRecord } from '../../types';

// Short enough that a match finished meanwhile shows up, long enough to browse several players.
const READ_WINDOW_MS = 5 * 60 * 1000;

const readValue = async <T>(path: string): Promise<T> => (
    ((await get(ref(database, path))).val() ?? {}) as T
);

export interface SeasonPlayerData {
    matches: Record<string, PlayerMatchRecord>;
    xiPicks: Record<string, XiPicksRecord>;
    cards: SeasonCards;
    awards: Array<{ name: string; count: number }>;
}

/** Everything the player page reads from the database for a season, shared by all players. */
export const fetchSeasonPlayerData = (seasonStartYear: number): Promise<SeasonPlayerData> => runSessionRequest(
    `player-season:${seasonStartYear}:${Math.floor(Date.now() / READ_WINDOW_MS)}`,
    async () => {
        const [matches, xiPicks, cards, awards] = await Promise.all([
            readValue<SeasonPlayerData['matches']>(`cache/playerMatches/${seasonStartYear}`),
            readValue<SeasonPlayerData['xiPicks']>(`cache/xiPicks/${seasonStartYear}`),
            readValue<SeasonCards>(`cache/playerCards/${seasonStartYear}`),
            readValue<Record<string, { name?: string; count?: number }>>(`motm/awards/${seasonStartYear}`)
        ]);
        return {
            matches,
            xiPicks,
            cards,
            awards: Object.values(awards).map((award) => ({ name: String(award.name || ''), count: Number(award.count) || 0 }))
        };
    }
);

export const fetchSeasonStats = async (seasonStartYear: number, mode: DataSourceMode): Promise<PlayerStat[]> => {
    if (mode !== 'cache') return fetchPlayerStats(seasonStartYear);
    const cached = await readCachedStatistics(seasonStartYear);
    if (!cached) throw new Error('Cached statistics are unavailable.');
    return cached.players ?? [];
};

/** Squad and former players, loaded once per visit. */
export const fetchPlayerDirectory = (): Promise<Player[]> => runSessionRequest(
    'player-directory',
    fetchSquadWithFormer,
    false,
    (squad) => squad.length > 0
);
