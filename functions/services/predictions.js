const { db, FENERBAHCE_ID } = require('../config');
const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const { isDomesticCupMatch, isMatchCompleted, isSuperCupMatch } = require('../utils/cupFixtures');
const { getCupRegulationScore, readCupDetail } = require('../utils/cupLive');
const {
    PREDICTIONS_ROOT,
    applyScoreToStanding,
    buildPredictionDistribution,
    getMonthKeyForMs,
    getSeasonStartYearForMs,
    replaceMatchScore,
    scorePrediction,
    toGoals,
    withPlayedStreaks
} = require('../utils/scorePredictions');
const { nameEntries } = require('./fanNumbers');
const { buildStandingUpdates, countMatch, readStanding } = require('./standings');
const { fetchMatchDetail, fetchMatchIncidents } = require('./sofascore');

/** SofaScore's status of a match that a shootout ended. */
const AFTER_SHOOTOUT = 120;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A match without a result is asked for this long and kept a while longer. */
const RESULT_SEARCH_MS = 7 * DAY_MS;
const UNSCORED_KEEP_MS = 30 * DAY_MS;
const SCORING_LOCK_TTL_MS = 5 * 60 * 1000;

const toExtraTime = (score) => (score
    ? { extraTimeScore: { fenerbahce: toGoals(score.fenerbahce), opponent: toGoals(score.opponent) } }
    : {});

/** How a shootout ended; the kicks can be unknown while the winner is not. Null without a shootout. */
const describePenalties = ({ shootout = null, winner = null }) => {
    if (shootout) return { fenerbahce: shootout.fenerbahce, opponent: shootout.opponent, won: shootout.fenerbahce > shootout.opponent };
    return winner ? { won: winner.fenerbahce } : null;
};

/** The tables a match counts in, and which of a fan's matches belong to each. */
const listPeriods = ({ seasonStartYear, monthKey }) => [
    ...(seasonStartYear != null ? [{
        table: `leaderboard/${seasonStartYear}`,
        isSamePeriod: (row) => row.seasonStartYear === seasonStartYear
    }] : []),
    ...(monthKey ? [{
        table: `monthly/${monthKey}`,
        isSamePeriod: (row) => getMonthKeyForMs(row.kickoffAt) === monthKey
    }] : [])
];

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
    const entry = { fenerbahce: fbGoals, opponent: oppGoals, name, updatedAt: now };
    // Two devices of one fan can save at the same moment; only the first one counts.
    let existing = null;
    await entryRef.transaction((current) => {
        existing = current;
        return entry;
    });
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

/** A fan's scored matches of one season or month, with one of them as it is now. */
const listPlayed = (history, matchId, row, isSamePeriod) => Object.values({ ...history, [matchId]: row })
    .filter((entry) => Number.isInteger(entry?.fenerbahce) && isSamePeriod(entry));

/**
 * Scores every prediction of a finished match once and adds the points to
 * the season leaderboard. Points follow the score after 90 minutes plus
 * stoppage time; `extraTimeScore` and `penalties` only tell how the match ended.
 */
const scoreMatchPredictions = async ({
    matchId, regulationScore, extraTimeScore = null, penalties = null, database = db, now = Date.now()
}) => {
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
        const extraTime = toExtraTime(extraTimeScore);
        const meta = snapshot.meta;
        const seasonStartYear = meta.seasonStartYear ?? getSeasonStartYearForMs(meta.kickoffAt);
        const monthKey = getMonthKeyForMs(meta.kickoffAt);
        const entries = await nameEntries(snapshot.entries, { database });
        const updates = {};
        let exact = 0;
        let outcome = 0;

        for (const [uid, entry] of Object.entries(entries)) {
            const scored = scorePrediction(entry, actual);
            if (scored.exact) exact += 1;
            if (scored.outcome) outcome += 1;
            const name = entry?.name;
            updates[`${PREDICTIONS_ROOT}/matches/${matchId}/entries/${uid}/points`] = scored.points;
            const row = {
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
            updates[`${PREDICTIONS_ROOT}/history/${uid}/${matchId}`] = row;
            const history = (await database.ref(`${PREDICTIONS_ROOT}/history/${uid}`).once('value')).val() || {};
            const isLate = Object.values(history).some((played) => Number(played?.kickoffAt) > Number(meta.kickoffAt));
            for (const { table, isSamePeriod } of listPeriods({ seasonStartYear, monthKey })) {
                Object.assign(updates, await countMatch({
                    table, uid, matchId, applyScore: applyScoreToStanding, details: { name, scored, now }, database,
                    adjust: (added) => (isLate ? withPlayedStreaks(added, listPlayed(history, matchId, row, isSamePeriod)) : added)
                }));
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
            ...(penalties ? { penalties } : {}),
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
 * Puts a result right that was scored minutes ago and that SofaScore has
 * corrected since. Everything is written in one update, so a run cut short
 * changes nothing and a repeated one cannot move the points twice.
 */
const correctMatchPredictions = async ({
    matchId, regulationScore, extraTimeScore = null, penalties = null, database = db, now = Date.now()
}) => {
    const matchPath = `${PREDICTIONS_ROOT}/matches/${matchId}`;
    const read = async (path) => (await database.ref(path).once('value')).val();
    const snapshot = await read(matchPath);
    const known = snapshot?.result;
    const actual = { fenerbahce: toGoals(regulationScore?.fenerbahce), opponent: toGoals(regulationScore?.opponent) };
    if (!known || actual.fenerbahce == null || actual.opponent == null) return null;
    const ending = { ...toExtraTime(extraTimeScore), ...(penalties ? { penalties } : {}) };
    const describe = (result) => JSON.stringify([
        result.fenerbahce, result.opponent, result.extraTimeScore?.fenerbahce, result.extraTimeScore?.opponent
    ]);
    if (describe(known) === describe({ ...actual, ...ending })) return null;

    const { meta } = snapshot;
    const periods = { seasonStartYear: known.seasonStartYear, monthKey: getMonthKeyForMs(meta.kickoffAt) };
    const updates = {};
    let exact = 0;
    let outcome = 0;
    for (const [uid, entry] of Object.entries(snapshot.entries || {})) {
        const before = scorePrediction(entry, known);
        const after = scorePrediction(entry, actual);
        if (after.exact) exact += 1;
        if (after.outcome) outcome += 1;
        updates[`${matchPath}/entries/${uid}/points`] = after.points;
        const history = await read(`${PREDICTIONS_ROOT}/history/${uid}`) || {};
        const { extraTimeScore: _old, ...played } = history[matchId] || {};
        const row = {
            ...played,
            actualFenerbahce: actual.fenerbahce,
            actualOpponent: actual.opponent,
            ...toExtraTime(extraTimeScore),
            points: after.points,
            exact: after.exact
        };
        updates[`${PREDICTIONS_ROOT}/history/${uid}/${matchId}`] = row;
        for (const { table, isSamePeriod } of listPeriods(periods)) {
            const standing = await readStanding({ table, uid, database });
            if (!standing) continue;
            Object.assign(updates, buildStandingUpdates(table, uid, withPlayedStreaks(
                replaceMatchScore(standing, { before, after, now }), listPlayed(history, matchId, row, isSamePeriod)
            )));
        }
    }
    const { extraTimeScore: _extraTime, penalties: _penalties, ...rest } = known;
    const result = { ...rest, ...actual, ...ending, exact, outcome, correctedAt: now };
    updates[`${matchPath}/result`] = result;
    // The fans were told the wrong score, so they hear the right one.
    updates[`${matchPath}/resultPushedAt`] = null;
    updates[`${matchPath}/resultPushWaiting`] = null;
    await database.ref().update(updates);
    return result;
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

/** Scores a finished Türkiye Kupası or Süper Kupa match from SofaScore's answers, or corrects what it scored before. */
const scoreCupPredictions = async ({
    match, event = null, incidents = null, score, shootout = null, winner = null, database = db, now = Date.now()
}) => {
    const regulation = score && getCupRegulationScore({ event, incidents, score, needsWinner: isSuperCupMatch(match) });
    if (!regulation) return null;
    const fromOurSide = ({ home, away }) => (Number(match.homeTeam?.id) === FENERBAHCE_ID
        ? { fenerbahce: home, opponent: away }
        : { fenerbahce: away, opponent: home });
    const ending = {
        matchId: match.id,
        regulationScore: fromOurSide(regulation),
        extraTimeScore: regulation === score ? null : fromOurSide(score),
        penalties: describePenalties({
            shootout: shootout && fromOurSide(shootout),
            winner: Number(event?.status?.code) === AFTER_SHOOTOUT && winner
                ? fromOurSide({ home: winner === 'home', away: winner === 'away' }) : null
        }),
        database,
        now
    };
    return await scoreMatchPredictions(ending) || await correctMatchPredictions(ending);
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
    describePenalties,
    cleanupPredictions,
    isPredictableMatch,
    publishPredictionDistribution,
    savePrediction,
    scoreCupPredictions,
    scoreMatchPredictions,
    scoreMissedCupPredictions
};
