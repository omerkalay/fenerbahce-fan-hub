import type { RankLeaderboardEntry, XiLeaderboardEntry } from '../types';
import type { RankedEntry } from './predictions';

export const XI_SIZE = 11;
export const XI_LOCK_BEFORE_KICKOFF_MS = 75 * 60 * 1000;
export const XI_NEAR_PERFECT_MIN = 9;
export const XI_NEAR_PERFECT_BONUS = 2;
export const XI_PERFECT_BONUS = 5;
/** İlk 11 points count half in the overall table, so score predictions keep their weight. */
export const XI_OVERALL_WEIGHT = 0.5;

export interface RankedXiEntry extends XiLeaderboardEntry {
    uid: string;
    rank: number;
}

/** Sorts by points, then perfect elevens, then correct players; equal records share a rank. */
export const rankXiLeaderboard = (value: Record<string, Partial<XiLeaderboardEntry>> | null): RankedXiEntry[] => {
    const entries = Object.entries(value || {})
        .map(([uid, entry]) => ({
            uid,
            name: String(entry?.name || 'Taraftar'),
            points: Number(entry?.points) || 0,
            correct: Number(entry?.correct) || 0,
            perfect: Number(entry?.perfect) || 0,
            best: Number(entry?.best) || 0,
            played: Number(entry?.played) || 0
        }))
        .filter((entry) => entry.played > 0)
        .sort((left, right) => right.points - left.points
            || right.perfect - left.perfect
            || right.correct - left.correct
            || left.played - right.played
            || left.name.localeCompare(right.name, 'tr'));

    let previous: RankedXiEntry | null = null;
    return entries.reduce<RankedXiEntry[]>((ranked, entry, index) => {
        const tied = previous
            && previous.points === entry.points
            && previous.perfect === entry.perfect
            && previous.correct === entry.correct
            && previous.played === entry.played;
        const next = { ...entry, rank: tied && previous ? previous.rank : index + 1 };
        previous = next;
        ranked.push(next);
        return ranked;
    }, []);
};

export interface OverallEntry {
    uid: string;
    name: string;
    points: number;
    scorePoints: number;
    xiPoints: number;
    rankPoints: number;
    exact: number;
    rank: number;
}

/** Score points, half of the İlk 11 points and the season-end place points, per fan. */
export const buildOverallTable = (
    score: RankedEntry[],
    xi: RankedXiEntry[],
    finalRank: Record<string, Partial<RankLeaderboardEntry>> = {}
): OverallEntry[] => {
    const byUid = new Map<string, Omit<OverallEntry, 'rank'>>();
    for (const entry of score) {
        byUid.set(entry.uid, { uid: entry.uid, name: entry.name, points: entry.points, scorePoints: entry.points, xiPoints: 0, rankPoints: 0, exact: entry.exact });
    }
    for (const entry of xi) {
        const current = byUid.get(entry.uid) ?? { uid: entry.uid, name: entry.name, points: 0, scorePoints: 0, xiPoints: 0, rankPoints: 0, exact: 0 };
        byUid.set(entry.uid, {
            ...current,
            xiPoints: entry.points,
            points: current.scorePoints + entry.points * XI_OVERALL_WEIGHT
        });
    }
    for (const [uid, entry] of Object.entries(finalRank)) {
        const rankPoints = Number(entry?.points) || 0;
        if (rankPoints <= 0) continue;
        const current = byUid.get(uid) ?? { uid, name: String(entry.name || 'Taraftar'), points: 0, scorePoints: 0, xiPoints: 0, rankPoints: 0, exact: 0 };
        byUid.set(uid, { ...current, rankPoints, points: current.points + rankPoints });
    }
    const sorted = Array.from(byUid.values()).sort((left, right) => right.points - left.points
        || right.exact - left.exact
        || left.name.localeCompare(right.name, 'tr'));
    let previous: OverallEntry | null = null;
    return sorted.map((entry, index) => {
        const tied = previous && previous.points === entry.points && previous.exact === entry.exact;
        const next = { ...entry, rank: tied && previous ? previous.rank : index + 1 };
        previous = next;
        return next;
    });
};

export const xiPointsFor = (correct: number): number => correct
    + (correct === XI_SIZE ? XI_PERFECT_BONUS : correct >= XI_NEAR_PERFECT_MIN ? XI_NEAR_PERFECT_BONUS : 0);

/** Shows half points with a Turkish decimal comma. */
export const formatPoints = (points: number): string => (
    Number.isInteger(points) ? String(points) : points.toFixed(1).replace('.', ',')
);
