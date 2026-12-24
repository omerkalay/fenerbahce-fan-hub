import { getCurrentSeasonStartYear } from './seasons';

export type RankRoundId = 'summer' | 'winter';

export interface RankRound {
    id: RankRoundId;
    yearOffset: number;
    month: number;
    day: number;
    exact: number;
    near: number;
}

export const DEFAULT_TEAM_COUNT = 18;
const RANK_ROUND_LENGTH_MS = 14 * 24 * 60 * 60 * 1000;
const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Mirrors functions/utils/rankPredictions.js: fixed days, safely after the transfer windows. */
export const RANK_ROUNDS: RankRound[] = [
    { id: 'summer', yearOffset: 0, month: 8, day: 20, exact: 20, near: 8 },
    { id: 'winter', yearOffset: 1, month: 1, day: 15, exact: 10, near: 4 }
];

export const getRankRoundWindow = (seasonStartYear: number, round: RankRound) => {
    const opensAt = Date.UTC(seasonStartYear + round.yearOffset, round.month, round.day) - ISTANBUL_OFFSET_MS;
    return { opensAt, closesAt: opensAt + RANK_ROUND_LENGTH_MS };
};

/** The season's open round, and the latest one that has already closed. */
export const getRankRoundState = (now: number) => {
    const seasonStartYear = getCurrentSeasonStartYear(new Date(now));
    let open: (RankRound & { closesAt: number }) | null = null;
    let closed: RankRound | null = null;
    for (const round of RANK_ROUNDS) {
        const { opensAt, closesAt } = getRankRoundWindow(seasonStartYear, round);
        if (now >= closesAt) closed = round;
        else if (now >= opensAt) open = { ...round, closesAt };
    }
    return { seasonStartYear, open, closed };
};

/** The last full day of a round, such as "28 Şubat". */
export const formatRankDeadline = (closesAt: number): string => new Date(closesAt - 1)
    .toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' });
