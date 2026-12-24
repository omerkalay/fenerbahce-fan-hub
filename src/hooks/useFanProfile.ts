import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import { buildFanProfile, findBestMonth, getSeasonMonthKeys, type FanProfile } from '../utils/fanProfile';
import { CAREER_BADGES, type PredictionBadge } from '../utils/predictions';
import { useCareerStats } from './useCareerStats';

const FAILED = Symbol('failed');

/** Follows several public paths; a path is missing until its first answer. */
const useValues = (paths: string[]): Map<string, unknown> => {
    const [values, setValues] = useState<Map<string, unknown>>(() => new Map());
    const key = paths.join('|');
    useEffect(() => {
        const store = (path: string, value: unknown) => setValues((current) => new Map(current).set(path, value));
        const unsubscribes = key.split('|').map((path) => onValue(
            ref(database, path),
            (snapshot) => store(path, snapshot.val()),
            () => store(path, FAILED)
        ));
        return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
    }, [key]);
    return values;
};

export interface FanProfileState {
    state: 'loading' | 'error' | 'ready';
    profile: FanProfile | null;
    bestMonth: { key: string; points: number } | null;
    careerBadges: PredictionBadge[];
    titles: number;
}

/** One fan's season summary, built only from tables everyone can already see. */
export const useFanProfile = (uid: string, seasonStartYear: number): FanProfileState => {
    const tablePaths = useMemo(
        () => ['leaderboard', 'xiLeaderboard', 'rankLeaderboard'].map((table) => `predictions/${table}/${seasonStartYear}`),
        [seasonStartYear]
    );
    const monthKeys = useMemo(() => getSeasonMonthKeys(seasonStartYear), [seasonStartYear]);
    const monthPaths = useMemo(
        () => monthKeys.flatMap((key) => [`predictions/monthly/${key}/${uid}`, `predictions/xiMonthly/${key}/${uid}`]),
        [monthKeys, uid]
    );
    const tables = useValues(tablePaths);
    const months = useValues(monthPaths);
    const career = useCareerStats(uid);

    return useMemo(() => {
        const [score, xi, finalRank] = tablePaths.map((path) => tables.get(path));
        const failed = [score, xi, finalRank].includes(FAILED);
        const ready = !failed && tablePaths.every((path) => tables.has(path));
        // With a month missing, another one could wrongly be called the best.
        const monthsReady = monthPaths.every((path) => months.has(path) && months.get(path) !== FAILED);
        return {
            state: failed ? 'error' : ready ? 'ready' : 'loading',
            profile: ready ? buildFanProfile(uid, score as never, xi as never, finalRank as never) : null,
            bestMonth: monthsReady
                ? findBestMonth(monthKeys.map((key, index) => ({
                    key,
                    score: months.get(monthPaths[index * 2]) as never,
                    xi: months.get(monthPaths[index * 2 + 1]) as never
                })))
                : null,
            careerBadges: career ? CAREER_BADGES.filter((badge) => badge.earned(career)) : [],
            titles: career?.titles ?? 0
        };
    }, [career, monthKeys, monthPaths, months, tablePaths, tables, uid]);
};
