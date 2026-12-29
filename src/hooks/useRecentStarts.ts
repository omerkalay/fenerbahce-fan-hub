import { useEffect, useState } from 'react';
import { fetchSeasonPlayerData } from '../services/api/player-profile';
import { buildSeasonAppearances, countRecentStarts, type RecentStarts } from '../utils/appearances';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** Starts in the latest matches, loaded once the player list opens; null until then or early in a season. */
export default function useRecentStarts(enabled: boolean): RecentStarts[] | null {
    const [starts, setStarts] = useState<RecentStarts[] | null>(null);
    useEffect(() => {
        if (!enabled) return;
        let active = true;
        fetchSeasonPlayerData(getCurrentSeasonStartYear()).then(
            ({ matches }) => active && setStarts(countRecentStarts(buildSeasonAppearances(matches))),
            (error) => console.error('Recent starts could not be loaded:', error)
        );
        return () => { active = false; };
    }, [enabled]);
    return starts;
}
