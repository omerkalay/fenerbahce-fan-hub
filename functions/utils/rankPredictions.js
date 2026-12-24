const { getSeasonStartYearForMs } = require('./manOfTheMatch');

const RANK_ROOT = 'predictions/rank';
const RANK_TABLE_ROOT = 'predictions/rankLeaderboard';
const RANK_HISTORY_ROOT = 'predictions/rankHistory';
const DEFAULT_TEAM_COUNT = 18;
const RANK_ROUND_LENGTH_MS = 14 * 24 * 60 * 60 * 1000;
const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * Rounds open on fixed days, so nobody has to enter transfer dates. Süper Lig
 * windows closed on 4-15 September and 5-11 February in normal seasons.
 * Mirrored in src/utils/rankPredictions.ts.
 */
const RANK_ROUNDS = Object.freeze([
    { id: 'summer', yearOffset: 0, month: 8, day: 20, exact: 20, near: 8 },
    { id: 'winter', yearOffset: 1, month: 1, day: 15, exact: 10, near: 4 }
]);

const getRankRoundWindow = (seasonStartYear, round) => {
    const opensAt = Date.UTC(seasonStartYear + round.yearOffset, round.month, round.day) - ISTANBUL_OFFSET_MS;
    return { opensAt, closesAt: opensAt + RANK_ROUND_LENGTH_MS };
};

/** The round fans can answer right now, if any. */
const getOpenRankRound = (now) => {
    const seasonStartYear = getSeasonStartYearForMs(now);
    if (seasonStartYear == null) return null;
    for (const round of RANK_ROUNDS) {
        const window = getRankRoundWindow(seasonStartYear, round);
        if (now >= window.opensAt && now < window.closesAt) return { ...round, ...window, seasonStartYear };
    }
    return null;
};

/** The exact place earns full points, one place off earns the smaller share. */
const scoreRankPrediction = (round, predicted, actual) => {
    const distance = Math.abs(Number(predicted) - Number(actual));
    if (distance === 0) return round.exact;
    return distance === 1 ? round.near : 0;
};

/** Every team has met every other team twice, so the places are final. */
const isLeagueComplete = (rows) => {
    if (!Array.isArray(rows) || rows.length < 2) return false;
    const expected = 2 * (rows.length - 1);
    return rows.every((row) => Number(row?.matches) === expected);
};

module.exports = {
    DEFAULT_TEAM_COUNT,
    RANK_HISTORY_ROOT,
    RANK_ROOT,
    RANK_ROUNDS,
    RANK_TABLE_ROOT,
    getOpenRankRound,
    getRankRoundWindow,
    isLeagueComplete,
    scoreRankPrediction
};
