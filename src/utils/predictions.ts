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
            played: Number(entry?.played) || 0,
            streak: Number(entry?.streak) || 0,
            bestStreak: Number(entry?.bestStreak) || 0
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


/** The prediction league started in the 2026/27 season; older seasons have no table. */
export const PREDICTION_LEAGUE_FIRST_SEASON = 2026;

export interface PredictionBadge {
    id: string;
    label: string;
    description: string;
}

export const PREDICTION_BADGES: Array<PredictionBadge & { earned: (entry: RankedEntry) => boolean }> = [
    { id: 'first-exact', label: 'Nokta Atışı', description: 'İlk tam skorunu bil', earned: (entry) => entry.exact >= 1 },
    { id: 'oracle', label: 'Kahin', description: '5 tam skor bil', earned: (entry) => entry.exact >= 5 },
    { id: 'streak-3', label: 'Seri', description: 'Üst üste 3 maçın sonucunu bil', earned: (entry) => entry.bestStreak >= 3 },
    { id: 'streak-5', label: 'Durdurulamaz', description: 'Üst üste 5 maçın sonucunu bil', earned: (entry) => entry.bestStreak >= 5 },
    { id: 'loyal', label: 'Sadık Taraftar', description: '10 maç tahmin et', earned: (entry) => entry.played >= 10 },
    { id: 'leader', label: 'Lider', description: 'Tablonun zirvesine çık', earned: (entry) => entry.rank === 1 && entry.points > 0 }
];

/** Badges a ranked fan has earned in the selected table, in display order. */
export const earnedBadges = (entry: RankedEntry): PredictionBadge[] => PREDICTION_BADGES
    .filter((badge) => badge.earned(entry))
    .map(({ id, label, description }) => ({ id, label, description }));

const ISTANBUL_TIME_ZONE = 'Europe/Istanbul';

/** Month key ("2026-12") in Istanbul time, matching the backend's monthly table. */
export const getMonthKey = (timestamp: number): string => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: ISTANBUL_TIME_ZONE, year: 'numeric', month: '2-digit' })
        .formatToParts(new Date(timestamp));
    const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
    const month = parts.find((part) => part.type === 'month')?.value ?? '01';
    return `${year}-${month}`;
};

/** The current and previous month keys, newest first. */
export const getRecentMonthKeys = (now: number = Date.now()): string[] => {
    const current = getMonthKey(now);
    const [year, month] = current.split('-').map(Number);
    const previousYear = month === 1 ? year - 1 : year;
    const previousMonth = month === 1 ? 12 : month - 1;
    return [current, `${previousYear}-${String(previousMonth).padStart(2, '0')}`];
};

const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export const formatMonthKey = (key: string): string => {
    const month = Number(key.split('-')[1]);
    return MONTH_NAMES[month - 1] ?? key;
};
