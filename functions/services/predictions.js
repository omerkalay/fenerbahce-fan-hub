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
    scorePrediction,
    toGoals,
    withPlayedStreaks
} = require('../utils/scorePredictions');
const { nameEntries } = require('./fanNumbers');
const { countMatch, showLatestMatch, syncPublicStandings } = require('./standings');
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

/** One run at a time; a match that is done is only opened again to correct its result. */
const acquireScoringLock = async (lockRef, now, isCorrection) => {
    const outcome = await lockRef.transaction((current) => {
        if (current?.status === 'done' && !isCorrection) return undefined;
        if (current?.status === 'running' && now - Number(current.startedAt || 0) < SCORING_LOCK_TTL_MS) return undefined;
        return { status: 'running', startedAt: now };
    });
    return Boolean(outcome?.committed);
};

/** A fan's scored matches of one season or month, with one of them as it is now. */
const listPlayed = (history, matchId, row, isSamePeriod) => Object.values({ ...history, [matchId]: row })
    .filter((entry) => Number.isInteger(entry?.fenerbahce) && isSamePeriod(entry));

/** What the fans were told about a match; the kicks can become known later without changing who won. */
const describeScore = (result) => JSON.stringify([
    result.fenerbahce, result.opponent, result.extraTimeScore?.fenerbahce, result.extraTimeScore?.opponent
]);
const describeKicks = ({ penalties }) => JSON.stringify([penalties?.won, penalties?.fenerbahce, penalties?.opponent]);

/** An answer that lost the shootout, or only its kicks, does not take them back. */
const keepKnownPenalties = (penalties, known, isSameScore) => {
    if (!known || !isSameScore) return penalties;
    if (!penalties) return known;
    return Number.isInteger(penalties.fenerbahce) || penalties.won !== known.won ? penalties : known;
};

/**
 * Scores every prediction of a finished match once and adds the points to
 * the season leaderboard. Points follow the score after 90 minutes plus
 * stoppage time; `extraTimeScore` and `penalties` only tell how the match ended.
 * With `canCorrect` a result scored minutes ago is put right when the answers
 * have changed since. Every step can run twice without moving a point twice.
 */
const scoreMatchPredictions = async ({
    matchId, regulationScore, extraTimeScore = null, penalties = null, canCorrect = false, database = db, now = Date.now()
}) => {
    const actual = { fenerbahce: toGoals(regulationScore?.fenerbahce), opponent: toGoals(regulationScore?.opponent) };
    if (matchId == null || actual.fenerbahce == null || actual.opponent == null) return null;
    const matchPath = `${PREDICTIONS_ROOT}/matches/${String(matchId)}`;
    const matchRef = database.ref(matchPath);
    const before = (await matchRef.once('value')).val();
    if (!before?.meta || (before.result && !canCorrect)) return null;

    const extraTime = toExtraTime(extraTimeScore);
    /** The stored match next to the new answer: whether it says something new, and something else. */
    const compare = (match) => {
        const known = match.result || null;
        const isSameScore = Boolean(known) && describeScore(known) === describeScore({ ...actual, ...extraTime });
        const ending = { ...extraTime };
        const shownPenalties = keepKnownPenalties(penalties, known?.penalties, isSameScore);
        if (shownPenalties) ending.penalties = shownPenalties;
        const isOtherWinner = Boolean(known?.penalties && shownPenalties) && known.penalties.won !== shownPenalties.won;
        return {
            known,
            ending,
            // A correction that was cut short has to end, also when the old result is back.
            isNew: !isSameScore || describeKicks(known) !== describeKicks(ending) || match.scoring?.status !== 'done',
            isCorrection: Boolean(known) && (!isSameScore || isOtherWinner)
        };
    };
    if (!compare(before).isNew) return null;

    const lockRef = matchRef.child('scoring');
    if (!(await acquireScoringLock(lockRef, now, Boolean(before.result)))) return null;

    try {
        // Read again, because another run can have ended while this one waited for its turn.
        const snapshot = (await matchRef.once('value')).val();
        const { known, ending, isCorrection } = compare(snapshot);
        const meta = snapshot.meta;
        const seasonStartYear = known?.seasonStartYear ?? meta.seasonStartYear ?? getSeasonStartYearForMs(meta.kickoffAt);
        const periods = listPeriods({ seasonStartYear, monthKey: getMonthKeyForMs(meta.kickoffAt) });
        const entries = await nameEntries(snapshot.entries, { database });
        const updates = {};
        let exact = 0;
        let outcome = 0;

        for (const [uid, entry] of Object.entries(entries)) {
            const scored = scorePrediction(entry, actual);
            if (scored.exact) exact += 1;
            if (scored.outcome) outcome += 1;
            const name = entry?.name;
            updates[`${matchPath}/entries/${uid}/points`] = scored.points;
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
            for (const { table, isSamePeriod } of periods) {
                Object.assign(updates, await countMatch({
                    table, uid, matchId, applyScore: applyScoreToStanding, details: { name, scored, now }, database,
                    adjust: (added) => withPlayedStreaks(added, listPlayed(history, matchId, row, isSamePeriod))
                }));
            }
        }

        if (!snapshot.distribution) {
            updates[`${matchPath}/distribution`] = { ...buildPredictionDistribution(entries), createdAt: now };
        }
        const result = {
            fenerbahce: actual.fenerbahce,
            opponent: actual.opponent,
            ...ending,
            predictions: Object.keys(entries).length,
            exact,
            outcome,
            seasonStartYear,
            scoredAt: known?.scoredAt ?? now,
            ...(isCorrection ? { correctedAt: now } : known?.correctedAt ? { correctedAt: known.correctedAt } : {})
        };
        updates[`${matchPath}/result`] = result;
        if (isCorrection) {
            // The fans were told the wrong score, so they hear the right one.
            updates[`${matchPath}/resultPushedAt`] = null;
            updates[`${matchPath}/resultPushWaiting`] = null;
        }
        await database.ref().update(updates);
        await syncPublicStandings({ tables: periods.map(({ table }) => table), uids: Object.keys(entries), database });
        await showLatestMatch({ root: PREDICTIONS_ROOT, database });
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

/** Scores a finished Türkiye Kupası or Süper Kupa match from SofaScore's answers, or corrects what it scored before. */
const scoreCupPredictions = async ({
    match, event = null, incidents = null, score, shootout = null, winner = null, database = db, now = Date.now()
}) => {
    const regulation = score && getCupRegulationScore({ event, incidents, score, needsWinner: isSuperCupMatch(match) });
    if (!regulation) return null;
    const fromOurSide = ({ home, away }) => (Number(match.homeTeam?.id) === FENERBAHCE_ID
        ? { fenerbahce: home, opponent: away }
        : { fenerbahce: away, opponent: home });
    return scoreMatchPredictions({
        matchId: match.id,
        regulationScore: fromOurSide(regulation),
        extraTimeScore: regulation === score ? null : fromOurSide(score),
        penalties: describePenalties({
            shootout: shootout && fromOurSide(shootout),
            winner: Number(event?.status?.code) === AFTER_SHOOTOUT && winner
                ? fromOurSide({ home: winner === 'home', away: winner === 'away' }) : null
        }),
        canCorrect: true,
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
        const readEnd = ({ score, shootout, winner }) => ({ score, shootout, winner });
        const listed = readCupDetail(match);
        let result = listed && await scoreCupPredictions({ match, event: match, ...readEnd(listed), database, now });
        if (!result && now - Number(meta.kickoffAt) < RESULT_SEARCH_MS) {
            const ask = (request) => request(match.id).catch((error) => {
                console.error(`Result of cup match ${match.id} could not be read:`, error?.message || error);
                return null;
            });
            const event = await ask(fetchDetail);
            const detail = readCupDetail(event);
            if (detail?.matchState === 'post') {
                result = await scoreCupPredictions({ match, event, incidents: await ask(fetchIncidents), ...readEnd(detail), database, now });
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
