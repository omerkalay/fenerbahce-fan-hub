import { isDomesticCup } from './liveTeam';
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

/** Mirrors the backend: league and UEFA matches, whose lineups come from ESPN. */
export const isXiPredictableMatch = (match: MatchData | null | undefined): boolean => {
    if (!match) return false;
    if (Number(match.tournament?.uniqueTournament?.id) === 96) return false;
    const name = normalize(String(match.tournament?.uniqueTournament?.name ?? match.tournament?.name ?? ''));
    if (/turkiye kupasi|turkish cup|turkey cup/.test(name)) return false;
    return /champions|sampiyonlar|conference|konferans|europa|avrupa|super lig/.test(name);
};

/** The score can also be predicted for Türkiye Kupası and Süper Kupa matches. */
export const isPredictableMatch = (match: MatchData | null | undefined): boolean => isDomesticCup(match) || isXiPredictableMatch(match);

export const clampGoals = (value: number): number => Math.max(0, Math.min(MAX_PREDICTED_GOALS, Math.round(value)));

export const predictionPoints = (prediction: ScorePredictionValue, result: ScorePredictionValue): number => {
    if (prediction.fenerbahce === result.fenerbahce && prediction.opponent === result.opponent) return EXACT_SCORE_POINTS;
    return Math.sign(prediction.fenerbahce - prediction.opponent) === Math.sign(result.fenerbahce - result.opponent)
        ? CORRECT_OUTCOME_POINTS
        : 0;
};

/** How a scored prediction went, told to the fan who made it. */
export const predictionVerdict = (points: number): string => {
    if (points === EXACT_SCORE_POINTS) return 'Tam bildin';
    return points === CORRECT_OUTCOME_POINTS ? 'Sonucu bildin' : 'Tutmadı';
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

export interface CareerStats {
    points: number;
    exact: number;
    played: number;
    bestStreak: number;
    seasons: number;
    titles: number;
}

/**
 * Adds a fan's records across every season table. A season title counts
 * only once that season is over and the fan finished first.
 */
export const buildCareerStats = (
    seasons: Array<{ startYear: number; entries: RankedEntry[] }>,
    uid: string,
    currentSeasonStartYear: number
): CareerStats => seasons.reduce<CareerStats>((career, season) => {
    const entry = season.entries.find((candidate) => candidate.uid === uid);
    if (!entry) return career;
    const champion = season.startYear < currentSeasonStartYear && entry.rank === 1 && entry.points > 0;
    return {
        points: career.points + entry.points,
        exact: career.exact + entry.exact,
        played: career.played + entry.played,
        bestStreak: Math.max(career.bestStreak, entry.bestStreak),
        seasons: career.seasons + 1,
        titles: career.titles + (champion ? 1 : 0)
    };
}, { points: 0, exact: 0, played: 0, bestStreak: 0, seasons: 0, titles: 0 });

export const CAREER_BADGES: Array<PredictionBadge & { earned: (career: CareerStats) => boolean }> = [
    { id: 'career-veteran', label: 'Emektar', description: 'Toplam 50 maç tahmin et', earned: (career) => career.played >= 50 },
    { id: 'career-legend', label: 'Efsane', description: 'Toplam 100 maç tahmin et', earned: (career) => career.played >= 100 },
    { id: 'career-sniper', label: 'Keskin Nişancı', description: 'Toplam 15 tam skor bil', earned: (career) => career.exact >= 15 },
    { id: 'career-record', label: 'Rekor Seri', description: 'Üst üste 10 maçın sonucunu bil', earned: (career) => career.bestStreak >= 10 },
    { id: 'career-hunter', label: 'Puan Avcısı', description: 'Toplam 250 puana ulaş', earned: (career) => career.points >= 250 },
    { id: 'career-champion', label: 'Şampiyon', description: 'Bir sezonu zirvede bitir', earned: (career) => career.titles >= 1 }
];
