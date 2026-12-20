const { db } = require('../config');
const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const {
    PREDICTIONS_ROOT,
    getSeasonStartYearForMs,
    scorePrediction,
    toGoals
} = require('../utils/scorePredictions');

const SCORING_LOCK_TTL_MS = 5 * 60 * 1000;

const isPredictableMatch = (match) => getEspnLeaguesForMatch(match).length > 0;

const buildPredictionMeta = (match) => {
    const fenerbahceIsHome = Number(match?.homeTeam?.id) === 3052;
    const opponent = fenerbahceIsHome ? match?.awayTeam : match?.homeTeam;
    const kickoffAt = Number(match?.startTimestamp) * 1000;
    return {
        matchId: String(match.id),
        kickoffAt,
        opponentName: String(opponent?.name || 'Rakip'),
        fenerbahceIsHome,
        seasonStartYear: getSeasonStartYearForMs(kickoffAt)
    };
};

/**
 * Saves or replaces a fan's score prediction for the next match. Predictions
 * lock at kickoff; cups without ESPN results are not offered.
 */
const savePrediction = async ({ uid, name, matchId, fenerbahce, opponent, database = db, now = Date.now() }) => {
    const fbGoals = toGoals(fenerbahce);
    const oppGoals = toGoals(opponent);
    if (fbGoals == null || oppGoals == null) {
        return { status: 400, error: 'Skor 0 ile 20 arasında olmalı.' };
    }

    const nextMatch = (await database.ref('cache/nextMatch').once('value')).val();
    if (!nextMatch || String(nextMatch.id) !== String(matchId)) {
        return { status: 404, error: 'Bu maç için tahmin açık değil.' };
    }
    if (!isPredictableMatch(nextMatch)) {
        return { status: 409, error: 'Bu maç için skor tahmini yok.' };
    }
    const meta = buildPredictionMeta(nextMatch);
    if (!Number.isFinite(meta.kickoffAt) || now >= meta.kickoffAt) {
        return { status: 409, error: 'Tahminler maç başlayınca kilitlendi.' };
    }

    const matchRef = database.ref(`${PREDICTIONS_ROOT}/matches/${meta.matchId}`);
    const entryRef = matchRef.child(`entries/${uid}`);
    const existing = (await entryRef.once('value')).val();
    const entry = { fenerbahce: fbGoals, opponent: oppGoals, name, updatedAt: now };

    await entryRef.set(entry);
    await matchRef.child('meta').set(meta);
    if (!existing) {
        await matchRef.child('count').transaction((current) => (Number(current) || 0) + 1);
    }

    return { status: 200, prediction: { fenerbahce: fbGoals, opponent: oppGoals, updatedAt: now } };
};

const acquireScoringLock = async (lockRef, now) => {
    const outcome = await lockRef.transaction((current) => {
        if (current?.status === 'done') return undefined;
        if (current?.status === 'running' && now - Number(current.startedAt || 0) < SCORING_LOCK_TTL_MS) return undefined;
        return { status: 'running', startedAt: now };
    });
    return Boolean(outcome?.committed);
};

/**
 * Scores every prediction of a finished match once and adds the points to
 * the season leaderboard.
 */
const scoreMatchPredictions = async ({ matchId, finalScore, database = db, now = Date.now() }) => {
    if (matchId == null || toGoals(finalScore?.fenerbahce) == null || toGoals(finalScore?.opponent) == null) {
        return null;
    }
    const matchRef = database.ref(`${PREDICTIONS_ROOT}/matches/${String(matchId)}`);
    const snapshot = (await matchRef.once('value')).val();
    if (!snapshot?.meta || snapshot.result) return null;

    const lockRef = matchRef.child('scoring');
    if (!(await acquireScoringLock(lockRef, now))) return null;

    try {
        const actual = { fenerbahce: toGoals(finalScore.fenerbahce), opponent: toGoals(finalScore.opponent) };
        const seasonStartYear = snapshot.meta.seasonStartYear ?? getSeasonStartYearForMs(snapshot.meta.kickoffAt);
        const entries = snapshot.entries && typeof snapshot.entries === 'object' ? snapshot.entries : {};
        const updates = {};
        let exact = 0;
        let outcome = 0;

        for (const [uid, entry] of Object.entries(entries)) {
            const scored = scorePrediction(entry, actual);
            if (scored.exact) exact += 1;
            if (scored.outcome) outcome += 1;
            updates[`${PREDICTIONS_ROOT}/matches/${matchId}/entries/${uid}/points`] = scored.points;
            if (seasonStartYear != null) {
                await database.ref(`${PREDICTIONS_ROOT}/leaderboard/${seasonStartYear}/${uid}`).transaction((current) => ({
                    name: entry?.name || current?.name || 'Taraftar',
                    points: (Number(current?.points) || 0) + scored.points,
                    exact: (Number(current?.exact) || 0) + (scored.exact ? 1 : 0),
                    outcome: (Number(current?.outcome) || 0) + (scored.outcome && !scored.exact ? 1 : 0),
                    played: (Number(current?.played) || 0) + 1,
                    updatedAt: now
                }));
            }
        }

        const result = {
            fenerbahce: actual.fenerbahce,
            opponent: actual.opponent,
            predictions: Object.keys(entries).length,
            exact,
            outcome,
            seasonStartYear,
            scoredAt: now
        };
        updates[`${PREDICTIONS_ROOT}/matches/${matchId}/result`] = result;
        updates[`${PREDICTIONS_ROOT}/latest`] = String(matchId);
        await database.ref().update(updates);
        await lockRef.set({ status: 'done', startedAt: now, finishedAt: Date.now() });
        return result;
    } catch (error) {
        await lockRef.set({ status: 'failed', startedAt: now, errorCode: error?.code || 'unknown' });
        throw error;
    }
};

/** Drops per-match prediction records other than the latest scored and upcoming ones. */
const cleanupPredictions = async ({ keepMatchIds = [], database = db } = {}) => {
    const root = (await database.ref(PREDICTIONS_ROOT).once('value')).val() || {};
    const keep = new Set([...keepMatchIds, root.latest].filter((id) => id != null).map(String));
    const deletes = {};
    for (const [matchId, entry] of Object.entries(root.matches || {})) {
        if (keep.has(matchId)) continue;
        if (entry?.result || Number(entry?.meta?.kickoffAt) < Date.now() - 3 * 24 * 60 * 60 * 1000) {
            deletes[`${PREDICTIONS_ROOT}/matches/${matchId}`] = null;
        }
    }
    if (Object.keys(deletes).length > 0) {
        await database.ref().update(deletes);
    }
    return Object.keys(deletes).length;
};

module.exports = {
    buildPredictionMeta,
    cleanupPredictions,
    isPredictableMatch,
    savePrediction,
    scoreMatchPredictions
};
