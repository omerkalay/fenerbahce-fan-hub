import { useEffect, useMemo, useState } from 'react';
import { useDataSource } from '../contexts/dataSourceContextDef';
import type { PlayerSheetTarget } from '../contexts/playerSheetContextDef';
import { fetchPlayerDirectory, fetchPlayerStatus, fetchSeasonPlayerData, fetchSeasonStats, type SeasonPlayerData } from '../services/api';
import { findByPlayerName } from '../utils/playerIdentity';
import { averageRating, findPlayerStat, findPlayerStatus, listPlayerMatches, summarizeXiPicks } from '../utils/playerProfile';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import type { Player, PlayerStat, PlayerStatusEntry } from '../types';

type Loaded<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; value: T };

const useLoaded = <T,>(load: () => Promise<T>, key: string): Loaded<T> => {
    const [result, setResult] = useState<Loaded<T>>({ state: 'loading' });
    useEffect(() => {
        let active = true;
        setResult({ state: 'loading' });
        load().then(
            (value) => active && setResult({ state: 'ready', value }),
            (error) => {
                console.error('Player page data could not be loaded:', error);
                if (active) setResult({ state: 'error' });
            }
        );
        return () => {
            active = false;
        };
        // The key names everything the loader depends on.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return result;
};

const valueOf = <T,>(result: Loaded<T>): T | null => (result.state === 'ready' ? result.value : null);

export const usePlayerProfile = ({ name, playerId, seasonStartYear }: PlayerSheetTarget) => {
    const { modes } = useDataSource();
    const currentSeason = getCurrentSeasonStartYear();
    const season = seasonStartYear ?? currentSeason;
    const isCurrentSeason = season === currentSeason;

    const directory = useLoaded<Player[]>(fetchPlayerDirectory, 'directory');
    const stats = useLoaded<PlayerStat[]>(() => fetchSeasonStats(season, modes.statistics), `${season}:${modes.statistics}`);
    const seasonData = useLoaded<SeasonPlayerData>(() => fetchSeasonPlayerData(season), String(season));
    const statuses = useLoaded<PlayerStatusEntry[]>(fetchPlayerStatus, 'status');

    return useMemo(() => {
        const squad = valueOf(directory) ?? [];
        const player = (playerId != null && squad.find((entry) => entry.id === playerId))
            || findByPlayerName(squad, name);
        const data = valueOf(seasonData);
        const matches = data ? listPlayerMatches(data.matches, name) : [];
        const statRows = valueOf(stats);
        return {
            season,
            player,
            squad,
            // Only today's value is known, so past seasons go without one.
            marketValue: isCurrentSeason && !player?.former ? player?.marketValue ?? null : null,
            statsState: stats.state,
            seasonStats: statRows ?? [],
            stat: statRows ? findPlayerStat(statRows, name) : null,
            seasonState: seasonData.state,
            matches,
            rating: averageRating(matches),
            awards: data ? findByPlayerName(data.awards, name)?.count ?? 0 : 0,
            cards: data && player ? data.cards[player.id] ?? null : null,
            xiPicks: data ? summarizeXiPicks(data.xiPicks, player?.id) : null,
            status: isCurrentSeason && !player?.former ? findPlayerStatus(valueOf(statuses) ?? [], player, name) : null
        };
    }, [directory, isCurrentSeason, name, playerId, season, seasonData, stats, statuses]);
};

export type PlayerProfile = ReturnType<typeof usePlayerProfile>;
