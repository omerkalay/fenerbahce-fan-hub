import type { PredictionLeaderboardEntry, RankLeaderboardEntry, XiLeaderboardEntry } from '../types';
import { earnedBadges, getMonthKey, rankLeaderboard, type PredictionBadge } from './predictions';
import { XI_OVERALL_WEIGHT, XI_SIZE, buildOverallTable, rankXiLeaderboard } from './xiPredictions';

type ScoreTable = Record<string, Partial<PredictionLeaderboardEntry>> | null;
type XiTable = Record<string, Partial<XiLeaderboardEntry>> | null;
type RankTable = Record<string, Partial<RankLeaderboardEntry>> | null;

/** Below this many matches a percentage or a best month says little, so the profile stays short. */
export const FULL_PROFILE_MATCHES = 5;

export interface FanProfile {
    /** Place in the overall season table; null without any points table entry. */
    rank: number | null;
    points: number;
    /** What each game adds to the total; the three always sum up to `points`. */
    parts: { score: number; xi: number; finalRank: number };
    played: number;
    /** Matches with the right result, exact scores included. */
    known: number;
    exact: number;
    streak: number;
    bestStreak: number;
    /** Average correct players per lineup prediction, out of 11. */
    xiAverage: number | null;
    badges: PredictionBadge[];
    /** Enough matches in either game for the detailed rows. */
    full: boolean;
}

/** Sums up one fan's season from the public tables; single predictions are never read. */
export const buildFanProfile = (uid: string, score: ScoreTable, xi: XiTable, finalRank: RankTable): FanProfile => {
    const scoreEntries = rankLeaderboard(score);
    const xiEntries = rankXiLeaderboard(xi);
    const overall = buildOverallTable(scoreEntries, xiEntries, finalRank ?? {}).find((entry) => entry.uid === uid);
    const scoreEntry = scoreEntries.find((entry) => entry.uid === uid);
    const xiEntry = xiEntries.find((entry) => entry.uid === uid);
    return {
        rank: overall?.rank ?? null,
        points: overall?.points ?? 0,
        parts: {
            score: overall?.scorePoints ?? 0,
            xi: (overall?.xiPoints ?? 0) * XI_OVERALL_WEIGHT,
            finalRank: overall?.rankPoints ?? 0
        },
        played: scoreEntry?.played ?? 0,
        known: (scoreEntry?.exact ?? 0) + (scoreEntry?.outcome ?? 0),
        exact: scoreEntry?.exact ?? 0,
        streak: scoreEntry?.streak ?? 0,
        bestStreak: scoreEntry?.bestStreak ?? 0,
        xiAverage: xiEntry ? Math.min(XI_SIZE, xiEntry.correct / xiEntry.played) : null,
        badges: scoreEntry ? earnedBadges(scoreEntry) : [],
        full: Math.max(scoreEntry?.played ?? 0, xiEntry?.played ?? 0) >= FULL_PROFILE_MATCHES
    };
};

export const formatHitRate = ({ known, played }: Pick<FanProfile, 'known' | 'played'>): string => {
    if (played === 0) return '-';
    return played < FULL_PROFILE_MATCHES ? `${known}/${played}` : `%${Math.round((known / played) * 100)}`;
};

/** Month keys of a season, July to June, up to the current month. */
export const getSeasonMonthKeys = (seasonStartYear: number, now: number = Date.now()): string[] => {
    const current = getMonthKey(now);
    return Array.from({ length: 12 }, (_, index) => {
        const month = ((index + 6) % 12) + 1;
        return `${seasonStartYear + (index < 6 ? 0 : 1)}-${String(month).padStart(2, '0')}`;
    }).filter((key) => key <= current);
};

export interface FanMonth {
    key: string;
    score: Partial<PredictionLeaderboardEntry> | null;
    xi: Partial<XiLeaderboardEntry> | null;
}

/** The month with the most points, counted like the overall table; the later one wins a tie. */
export const findBestMonth = (months: FanMonth[]): { key: string; points: number } | null => (
    months.reduce<{ key: string; points: number } | null>((best, { key, score, xi }) => {
        const [entry] = buildOverallTable(rankLeaderboard(score && { fan: score }), rankXiLeaderboard(xi && { fan: xi }));
        const points = entry?.points ?? 0;
        return points > 0 && points >= (best?.points ?? 0) ? { key, points } : best;
    }, null)
);
