const crypto = require('node:crypto');
const { db } = require('../config');
const { APP_URL } = require('../constants/site');
const { nameEntries } = require('./fanNumbers');
const { addFeedItem, buildFeedRemoval } = require('./notificationFeed');
const { SHARES_ROOT, SHARE_TTL_MS, PREDICTOR_SHARE_KIND } = require('./shares');
const { EXACT_SCORE_POINTS, PREDICTIONS_ROOT, toGoals } = require('../utils/scorePredictions');
const { XI_ROOT } = require('../utils/xiPredictions');

/** Lineup points count half, as in the Genel table of the prediction league. */
const XI_OVERALL_WEIGHT = 0.5;
const MAX_LISTED_WINNERS = 3;

const entriesOf = (match) => (match?.entries && typeof match.entries === 'object' ? match.entries : {});

/** One share id per match, so a repeated run can never add a second card. */
const buildPredictorShareId = (matchId) => {
    const hash = crypto.createHash('sha256').update(`predictor:${matchId}`).digest('hex');
    return [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16), hash.slice(16, 20), hash.slice(20, 32)].join('-');
};

/**
 * The fans with the most points in one match. Ties are settled by the exact
 * score, as in the league table; fans still level share the card.
 */
const pickMatchPredictors = (scoreEntries, xiEntries) => {
    const uids = new Set([...Object.keys(scoreEntries), ...Object.keys(xiEntries)]);
    const fans = [...uids].map((uid) => {
        const score = scoreEntries[uid];
        const xi = xiEntries[uid];
        const scorePoints = Number(score?.points) || 0;
        const xiPoints = (Number(xi?.points) || 0) * XI_OVERALL_WEIGHT;
        return {
            name: score?.name || xi?.name,
            points: scorePoints + xiPoints,
            scorePoints: score ? scorePoints : null,
            xiPoints: xi ? xiPoints : null,
            xiCorrect: xi ? Number(xi.correct) || 0 : null
        };
    });
    const isExact = (fan) => fan.scorePoints === EXACT_SCORE_POINTS;
    const best = Math.max(0, ...fans.map((fan) => fan.points));
    if (best === 0) return { winners: [], participants: fans.length };
    const leaders = fans.filter((fan) => fan.points === best);
    const winners = leaders.some(isExact) ? leaders.filter(isExact) : leaders;
    return {
        winners: winners.sort((left, right) => left.name.localeCompare(right.name, 'tr')),
        participants: fans.length
    };
};

/**
 * Puts the best predictor of a finished match on the home screen for 24
 * hours, once per match. Waits for both games to be scored; `force` settles
 * for what is scored when polling ends. No push is sent.
 */
const publishMatchPredictor = async ({ matchId, finalScore, force = false, database = db, now = Date.now() }) => {
    if (matchId == null) return null;
    const markerPath = `${PREDICTIONS_ROOT}/predictorCards/${matchId}`;
    // The marker outlives the card, so one an admin removed does not come back.
    if ((await database.ref(markerPath).once('value')).val()) return null;

    const [score, xi] = await Promise.all([PREDICTIONS_ROOT, XI_ROOT].map(async (root) => (
        (await database.ref(`${root}/matches/${matchId}`).once('value')).val()
    )));
    const meta = score?.meta || xi?.meta;
    if (!meta) return null;
    const isPending = (match) => Object.keys(entriesOf(match)).length > 0 && !match.result;
    if (!force && (isPending(score) || isPending(xi))) return null;

    const { winners, participants } = pickMatchPredictors(
        await nameEntries(entriesOf(score), { database }),
        await nameEntries(entriesOf(xi), { database })
    );
    if (winners.length === 0) return null;

    const id = buildPredictorShareId(matchId);
    const share = {
        id,
        kind: PREDICTOR_SHARE_KIND,
        caption: '',
        createdAt: now,
        expiresAt: now + SHARE_TTL_MS,
        hasImage: false,
        predictor: {
            winners: winners.slice(0, MAX_LISTED_WINNERS),
            others: Math.max(0, winners.length - MAX_LISTED_WINNERS),
            points: winners[0].points,
            participants,
            opponentName: String(meta.opponentName || 'Rakip'),
            fenerbahceIsHome: meta.fenerbahceIsHome !== false,
            fenerbahce: toGoals(score?.result?.fenerbahce ?? finalScore?.fenerbahce),
            opponent: toGoals(score?.result?.opponent ?? finalScore?.opponent),
            ...(score?.result?.extraTimeScore ? { regulationOnly: true } : {})
        }
    };
    await database.ref().update({
        [`${SHARES_ROOT}/items/${id}`]: share,
        [markerPath]: now
    });
    await addFeedItem({
        id: `share-${id}`,
        kind: 'predictor',
        title: 'Haftanın tahmincisi belli oldu',
        body: winners.slice(0, MAX_LISTED_WINNERS).map((fan) => fan.name).join(', '),
        url: `${APP_URL}?paylasim=${id}`,
        expiresAt: share.expiresAt
    }, { database, now });
    return share;
};

/** Takes back the card of a match whose score was corrected, so it can be made anew. */
const withdrawMatchPredictor = async ({ matchId, database = db }) => {
    const id = buildPredictorShareId(matchId);
    await database.ref().update({
        [`${SHARES_ROOT}/items/${id}`]: null,
        [`${PREDICTIONS_ROOT}/predictorCards/${matchId}`]: null,
        ...buildFeedRemoval(`share-${id}`)
    });
};

module.exports = { buildPredictorShareId, pickMatchPredictors, publishMatchPredictor, withdrawMatchPredictor };
