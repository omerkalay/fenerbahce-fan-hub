import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import { PREDICTION_LEAGUE_FIRST_SEASON, buildCareerStats, rankLeaderboard, type CareerStats, type RankedEntry } from '../utils/predictions';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import type { PredictionLeaderboardEntry } from '../types';

/** Follows every season table since the league started, for career badges. */
export const useCareerStats = (uid: string | undefined): CareerStats | null => {
    const [tables, setTables] = useState<Record<number, RankedEntry[]>>({});
    const currentSeason = getCurrentSeasonStartYear();

    useEffect(() => {
        if (!uid) return;
        const unsubscribes: Array<() => void> = [];
        for (let year = PREDICTION_LEAGUE_FIRST_SEASON; year <= currentSeason; year += 1) {
            unsubscribes.push(onValue(
                ref(database, `predictions/leaderboard/${year}`),
                (snapshot) => setTables((current) => ({
                    ...current,
                    [year]: rankLeaderboard(snapshot.val() as Record<string, Partial<PredictionLeaderboardEntry>> | null)
                })),
                () => undefined
            ));
        }
        return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
    }, [uid, currentSeason]);

    return useMemo(() => {
        if (!uid) return null;
        const seasons = Object.entries(tables).map(([year, entries]) => ({ startYear: Number(year), entries }));
        const career = buildCareerStats(seasons, uid, currentSeason);
        return career.played > 0 ? career : null;
    }, [tables, uid, currentSeason]);
};
