import type { MatchData, PredictionLeaderboardEntry, ScorePredictionValue } from '../types';

export const EXACT_SCORE_POINTS = 3;
export const CORRECT_OUTCOME_POINTS = 1;
export const PREDICTION_RESULT_VISIBLE_MS = 24 * 60 * 60 * 1000;
export const MAX_PREDICTED_GOALS = 20;

const normalize = (value: string) => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .toLowerCase();

/** Mirrors the backend: only league and UEFA matches with ESPN results can be predicted. */
export const isPredictableMatch = (match: MatchData | null | undefined): boolean => {
    if (!match) return false;
    if (Number(match.tournament?.uniqueTournament?.id) === 96) return false;
    const name = normalize(String(match.tournament?.uniqueTournament?.name ?? match.tournament?.name ?? ''));
    if (/turkiye kupasi|turkish cup|turkey cup/.test(name)) return false;
    return /champions|sampiyonlar|conference|konferans|europa|avrupa|super lig/.test(name);
};

export const clampGoals = (value: number): number => Math.max(0, Math.min(MAX_PREDICTED_GOALS, Math.round(value)));

export const predictionPoints = (prediction: ScorePredictionValue, result: ScorePredictionValue): number => {
    if (prediction.fenerbahce === result.fenerbahce && prediction.opponent === result.opponent) return EXACT_SCORE_POINTS;
    return Math.sign(prediction.fenerbahce - prediction.opponent) === Math.sign(result.fenerbahce - result.opponent)
        ? CORRECT_OUTCOME_POINTS
        : 0;
};

export interface RankedEntry extends PredictionLeaderboardEntry {
    uid: string;
    rank: number;
}

/** Sorts by points, then exact scores, then fewer games; equal records share a rank. */
export const rankLeaderboard = (value: Record<string, Partial<PredictionLeaderboardEntry>> | null): RankedEntry[] => {
    const entries = Object.entries(value || {})
        .map(([uid, entry]) => ({
            uid,
            name: String(entry?.name || 'Taraftar'),
            points: Number(entry?.points) || 0,
            exact: Number(entry?.exact) || 0,
            outcome: Number(entry?.outcome) || 0,
            played: Number(entry?.played) || 0
        }))
        .filter((entry) => entry.played > 0)
        .sort((left, right) => right.points - left.points
            || right.exact - left.exact
            || left.played - right.played
            || left.name.localeCompare(right.name, 'tr'));

    let previous: { points: number; exact: number; played: number } | null = null;
    let rank = 0;
    return entries.map((entry, index) => {
        if (!previous || previous.points !== entry.points || previous.exact !== entry.exact || previous.played !== entry.played) {
            rank = index + 1;
        }
        previous = entry;
        return { ...entry, rank };
    });
};

