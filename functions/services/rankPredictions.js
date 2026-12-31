const { db } = require('../config');
const { ESPN_TEAM_ID, fetchStandingsData } = require('./dataSnapshots');
const { nameEntries } = require('./fanNumbers');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const {
    DEFAULT_TEAM_COUNT,
    RANK_HISTORY_ROOT,
    RANK_ROOT,
    RANK_ROUNDS,
    RANK_TABLE_ROOT,
    getOpenRankRound,
    getRankRoundWindow,
    isLeagueComplete,
    scoreRankPrediction
} = require('../utils/rankPredictions');

const toRows = (value) => Object.values(value && typeof value === 'object' ? value : {}).filter(Boolean);

/** Saves or replaces a fan's guess of Fenerbahçe's final league place. */
const saveRankPrediction = async ({ uid, name, rank, database = db, now = Date.now() }) => {
    const round = getOpenRankRound(now);
    if (!round) {
        return { status: 409, error: 'Sezon sonu tahmini şu an kapalı.' };
    }
    const rows = toRows((await database.ref(`cache/dataSnapshots/${round.seasonStartYear}/standings/data/rows`).once('value')).val());
    const teamCount = rows.length || DEFAULT_TEAM_COUNT;
    if (!Number.isInteger(rank) || rank < 1 || rank > teamCount) {
        return { status: 400, error: `Sıra 1 ile ${teamCount} arasında olmalı.` };
    }

    const roundRef = database.ref(`${RANK_ROOT}/${round.seasonStartYear}/rounds/${round.id}`);
    const entryRef = roundRef.child(`entries/${uid}`);
    const existing = (await entryRef.once('value')).val();
    await entryRef.set({ rank, name, updatedAt: now });
    if (!existing) {
        await roundRef.child('count').transaction((current) => (Number(current) || 0) + 1);
    }
    return { status: 200, prediction: { rank, updatedAt: now } };
};

const buildRankDistribution = (entries) => {
    const picks = {};
    for (const entry of Object.values(entries || {})) {
        const rank = Number(entry?.rank);
        if (Number.isInteger(rank)) picks[rank] = (picks[rank] || 0) + 1;
    }
    return { total: Object.values(picks).reduce((sum, count) => sum + count, 0), picks };
};

/** Points of both rounds in one atomic write, so a repeated run cannot count twice. */
const buildSeasonScoreUpdates = ({ seasonStartYear, rounds, rank, teamCount, now }) => {
    const updates = {};
    const standings = {};
    let predictions = 0;
    let exact = 0;
    for (const round of RANK_ROUNDS) {
        for (const [uid, entry] of Object.entries(rounds?.[round.id]?.entries || {})) {
            const points = scoreRankPrediction(round, entry?.rank, rank);
            predictions += 1;
            if (Number(entry?.rank) === rank) exact += 1;
            const current = standings[uid] || { points: 0 };
            standings[uid] = { name: entry?.name || current.name, points: current.points + points, updatedAt: now };
            updates[`${RANK_ROOT}/${seasonStartYear}/rounds/${round.id}/entries/${uid}/points`] = points;
            updates[`${RANK_HISTORY_ROOT}/${uid}/${seasonStartYear}-${round.id}`] = {
                seasonStartYear, round: round.id, rank: Number(entry?.rank), actualRank: rank, points, scoredAt: now
            };
        }
    }
    updates[`${RANK_TABLE_ROOT}/${seasonStartYear}`] = standings;
    updates[`${RANK_ROOT}/${seasonStartYear}/result`] = { rank, teamCount, predictions, exact, scoredAt: now };
    return updates;
};

/**
 * Scores a season as soon as its table is final. A season that never
 * completes, for example after a withdrawal, uses its last table in August.
 */
const scoreFinishedSeason = async ({ seasonStartYear, rounds, database, fetchImpl, now }) => {
    if (now < Date.UTC(seasonStartYear + 1, 3, 1)) return false;
    const { rows } = await fetchStandingsData({ seasonStartYear, fetchImpl });
    if (!isLeagueComplete(rows) && now < Date.UTC(seasonStartYear + 1, 7, 1)) return false;
    const rank = Number(rows.find((row) => row.team.id === ESPN_TEAM_ID)?.rank);
    if (!Number.isInteger(rank) || rank < 1) return false;
    const namedRounds = {};
    for (const { id } of RANK_ROUNDS) namedRounds[id] = { entries: await nameEntries(rounds?.[id]?.entries, { database }) };
    await database.ref().update(buildSeasonScoreUpdates({ seasonStartYear, rounds: namedRounds, rank, teamCount: rows.length, now }));
    return true;
};

/** Daily step: publishes how fans answered once a round closes, then scores finished seasons. */
const refreshRankPredictions = async ({ database = db, fetchImpl = fetchWithTimeout, now = Date.now() } = {}) => {
    const seasons = (await database.ref(RANK_ROOT).once('value')).val() || {};
    const summary = { published: 0, scored: 0 };
    for (const [key, season] of Object.entries(seasons)) {
        const seasonStartYear = Number(key);
        if (!Number.isInteger(seasonStartYear) || !season || season.result) continue;

        for (const round of RANK_ROUNDS) {
            const saved = season.rounds?.[round.id];
            if (!saved?.entries || saved.distribution || now < getRankRoundWindow(seasonStartYear, round).closesAt) continue;
            await database.ref(`${RANK_ROOT}/${key}/rounds/${round.id}/distribution`).set(buildRankDistribution(saved.entries));
            summary.published += 1;
        }

        try {
            if (await scoreFinishedSeason({ seasonStartYear, rounds: season.rounds, database, fetchImpl, now })) summary.scored += 1;
        } catch (error) {
            // One unreachable table must not hold back the other seasons; the next daily run tries again.
            console.error(`Final place scoring failed for ${key}:`, error?.message || error);
        }
    }
    return summary;
};

module.exports = { refreshRankPredictions, saveRankPrediction };
