const { db, FENERBAHCE_ID } = require('../config');
const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const { isDomesticCupMatch, isMatchCompleted } = require('../utils/cupFixtures');
const { getCupRegulationScore, readCupDetail } = require('../utils/cupLive');
const {
    PREDICTIONS_ROOT,
    addMatchScore,
    applyScoreToStanding,
    buildPredictionDistribution,
    getMonthKeyForMs,
    getSeasonStartYearForMs,
    scorePrediction,
    toGoals
} = require('../utils/scorePredictions');
const { toScoredName } = require('../utils/fanName');
const { fetchMatchDetail, fetchMatchIncidents } = require('./sofascore');

const DAY_MS = 24 * 60 * 60 * 1000;
/** A match without a result is asked for this long and kept a while longer. */
const RESULT_SEARCH_MS = 7 * DAY_MS;
const UNSCORED_KEEP_MS = 30 * DAY_MS;
const SCORING_LOCK_TTL_MS = 5 * 60 * 1000;

const isPredictableMatch = (match) => getEspnLeaguesForMatch(match).length > 0 || isDomesticCupMatch(match);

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
 * lock at kickoff.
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
 * the season leaderboard. Points follow the score after 90 minutes plus
 * stoppage time; `extraTimeScore` is only kept to show how the match ended.
 */
const scoreMatchPredictions = async ({ matchId, regulationScore, extraTimeScore = null, database = db, now = Date.now() }) => {
    // A missing score must stop here, because toGoals reads an empty value as 0.
    if (matchId == null || !regulationScore || toGoals(regulationScore.fenerbahce) == null || toGoals(regulationScore.opponent) == null) {
        return null;
    }
    const matchRef = database.ref(`${PREDICTIONS_ROOT}/matches/${String(matchId)}`);
    const snapshot = (await matchRef.once('value')).val();
    if (!snapshot?.meta || snapshot.result) return null;

    const lockRef = matchRef.child('scoring');
    if (!(await acquireScoringLock(lockRef, now))) return null;

    try {
        const actual = { fenerbahce: toGoals(regulationScore.fenerbahce), opponent: toGoals(regulationScore.opponent) };
        const extraTime = extraTimeScore
            ? { extraTimeScore: { fenerbahce: toGoals(extraTimeScore.fenerbahce), opponent: toGoals(extraTimeScore.opponent) } }
            : {};
        const meta = snapshot.meta;
        const seasonStartYear = meta.seasonStartYear ?? getSeasonStartYearForMs(meta.kickoffAt);
        const monthKey = getMonthKeyForMs(meta.kickoffAt);
        const entries = snapshot.entries && typeof snapshot.entries === 'object' ? snapshot.entries : {};
        const updates = {};
        let exact = 0;
        let outcome = 0;

        for (const [uid, entry] of Object.entries(entries)) {
            const scored = scorePrediction(entry, actual);
            if (scored.exact) exact += 1;
            if (scored.outcome) outcome += 1;
            const name = toScoredName(entry?.name, uid);
            updates[`${PREDICTIONS_ROOT}/matches/${matchId}/entries/${uid}/points`] = scored.points;
            updates[`${PREDICTIONS_ROOT}/history/${uid}/${matchId}`] = {
                fenerbahce: toGoals(entry?.fenerbahce),
                opponent: toGoals(entry?.opponent),
                actualFenerbahce: actual.fenerbahce,
                actualOpponent: actual.opponent,
                ...extraTime,
                points: scored.points,
                exact: scored.exact,
                opponentName: String(meta.opponentName || 'Rakip'),
                fenerbahceIsHome: meta.fenerbahceIsHome !== false,
                kickoffAt: Number(meta.kickoffAt) || null,
                seasonStartYear: seasonStartYear ?? null
            };
            if (seasonStartYear != null) {
                await database.ref(`${PREDICTIONS_ROOT}/leaderboard/${seasonStartYear}/${uid}`)
                    .transaction((current) => addMatchScore(current, matchId, applyScoreToStanding, { name, scored, now }));
            }
            if (monthKey) {
                await database.ref(`${PREDICTIONS_ROOT}/monthly/${monthKey}/${uid}`)
                    .transaction((current) => addMatchScore(current, matchId, applyScoreToStanding, { name, scored, now }));
            }
        }

        if (!snapshot.distribution) {
            updates[`${PREDICTIONS_ROOT}/matches/${matchId}/distribution`] = {
                ...buildPredictionDistribution(entries),
                createdAt: now
            };
        }

        const result = {
            fenerbahce: actual.fenerbahce,
            opponent: actual.opponent,
            ...extraTime,
            predictions: Object.keys(entries).length,
            exact,
            outcome,
            seasonStartYear,
            scoredAt: now
        };
        updates[`${PREDICTIONS_ROOT}/matches/${matchId}/result`] = result;
        // A match scored late must not push a newer one off the screen.
        const latest = (await database.ref(`${PREDICTIONS_ROOT}/latest`).once('value')).val();
        const latestKickoff = latest && (await database.ref(`${PREDICTIONS_ROOT}/matches/${latest}/meta/kickoffAt`).once('value')).val();
        if (!(Number(latestKickoff) > Number(meta.kickoffAt))) updates[`${PREDICTIONS_ROOT}/latest`] = String(matchId);
        await database.ref().update(updates);
        await lockRef.set({ status: 'done', startedAt: now, finishedAt: Date.now() });
        return result;
    } catch (error) {
        await lockRef.set({ status: 'failed', startedAt: now, errorCode: error?.code || 'unknown' });
        throw error;
    }
};

/**
 * Publishes how fans predicted a match once predictions lock at kickoff.
 * Entries stay private; only the totals and the most picked scores are public.
 */
const publishPredictionDistribution = async ({ matchId, database = db, now = Date.now() }) => {
    if (matchId == null) return null;
    const matchRef = database.ref(`${PREDICTIONS_ROOT}/matches/${String(matchId)}`);
    if ((await matchRef.child('distribution').once('value')).val()) return null;
    const meta = (await matchRef.child('meta').once('value')).val();
    if (!meta || !(now >= Number(meta.kickoffAt))) return null;
    const entries = (await matchRef.child('entries').once('value')).val();
    const distribution = { ...buildPredictionDistribution(entries), createdAt: now };
    await matchRef.child('distribution').set(distribution);
    return distribution;
};

/** Scores a finished Türkiye Kupası or Süper Kupa match from SofaScore's answers. */
const scoreCupPredictions = async ({ match, event = null, incidents = null, score, database = db, now = Date.now() }) => {
    const regulation = score && getCupRegulationScore({ event, incidents, score });
    if (!regulation) return null;
    const fromOurSide = ({ home, away }) => (Number(match.homeTeam?.id) === FENERBAHCE_ID
        ? { fenerbahce: home, opponent: away }
        : { fenerbahce: away, opponent: home });
    return scoreMatchPredictions({
        matchId: match.id,
        regulationScore: fromOurSide(regulation),
        extraTimeScore: regulation === score ? null : fromOurSide(score),
        database,
        now
    });
};

/**
 * Scores cup matches whose end was missed live, for instance when the monthly
 * quota ran out, from the fixture list of the morning refresh. The list may
 * not tell how a match with extra time stood after 90 minutes; then the
 * match itself is asked for.
 */
const scoreMissedCupPredictions = async ({
    matches, database = db, fetchDetail = fetchMatchDetail, fetchIncidents = fetchMatchIncidents, now = Date.now()
}) => {
    let scored = 0;
    for (const match of (Array.isArray(matches) ? matches : Object.values(matches || {}))) {
        if (!isDomesticCupMatch(match) || !isMatchCompleted(match)) continue;
        const matchPath = `${PREDICTIONS_ROOT}/matches/${match.id}`;
        const [meta, known] = await Promise.all(['meta', 'result'].map(async (key) => (
            (await database.ref(`${matchPath}/${key}`).once('value')).val()
        )));
        if (!meta || known) continue;
        const score = readCupDetail(match)?.score;
        let result = await scoreCupPredictions({ match, event: match, score, database, now });
        if (!result && now - Number(meta.kickoffAt) < RESULT_SEARCH_MS) {
            const ask = (request) => request(match.id).catch((error) => {
                console.error(`Result of cup match ${match.id} could not be read:`, error?.message || error);
                return null;
            });
            const event = await ask(fetchDetail);
            const detail = readCupDetail(event);
            if (detail?.matchState === 'post') {
                result = await scoreCupPredictions({ match, event, incidents: await ask(fetchIncidents), score: detail.score, database, now });
            }
        }
        if (result) scored += 1;
    }
    return scored;
};

/** Drops per-match prediction records other than the latest scored and upcoming ones. */
const cleanupPredictions = async ({ keepMatchIds = [], database = db, now = Date.now() } = {}) => {
    // Not the whole root: every fan's history grows beside the matches.
    const [latest, matches] = await Promise.all(['latest', 'matches'].map(async (key) => (
        (await database.ref(`${PREDICTIONS_ROOT}/${key}`).once('value')).val()
    )));
    const keep = new Set([...keepMatchIds, latest].filter((id) => id != null).map(String));
    const deletes = {};
    for (const [matchId, entry] of Object.entries(matches || {})) {
        if (keep.has(matchId)) continue;
        if (entry?.result || Number(entry?.meta?.kickoffAt) < now - UNSCORED_KEEP_MS) {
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
    publishPredictionDistribution,
    savePrediction,
    scoreCupPredictions,
    scoreMatchPredictions,
    scoreMissedCupPredictions
};
