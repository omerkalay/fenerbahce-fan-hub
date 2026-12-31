const { admin, db } = require('../config');
const { MOTM_ROOT, buildMotmBallot, isMotmOpen } = require('../utils/manOfTheMatch');
const { acquireNotificationLock } = require('./lineupPublishing');
const { addFeedItem } = require('./notificationFeed');

const APP_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';

const buildMotmNotification = (ballot, opponentName = ballot.opponentName) => {
    const fenerbahce = `Fenerbahçe ${ballot.score?.fenerbahce ?? ''}`.trim();
    const opponent = `${ballot.score?.opponent ?? ''} ${opponentName}`.trim();
    const scoreLine = ballot.fenerbahceIsHome === false
        ? `${opponentName} ${ballot.score?.opponent ?? ''}-${ballot.score?.fenerbahce ?? ''} Fenerbahçe`
        : `${fenerbahce}-${opponent}`;
    return {
        title: '⭐ Maçın Oyuncusunu Seç',
        body: `${scoreLine} · Oylama 24 saat açık`,
        url: `${APP_URL}?mac-oyuncusu=${ballot.matchId}`,
        type: 'motm',
        matchId: String(ballot.matchId),
        feedId: `motm-${ballot.matchId}`
    };
};

/**
 * Publishes the man-of-the-match ballot for a finished match. SofaScore
 * ratings are requested only until a rated ballot exists, and fans who
 * receive general notifications get a single push when voting opens.
 */
const publishMotmBallot = async ({
    finalMatch,
    opponentName,
    fetchRatings,
    database = db,
    messaging = admin.messaging(),
    now = Date.now(),
    logger = console
}) => {
    const matchId = finalMatch?.matchId != null ? String(finalMatch.matchId) : null;
    if (!matchId) return null;

    const matchRef = database.ref(`${MOTM_ROOT}/matches/${matchId}`);
    const existing = (await matchRef.child('ballot').once('value')).val();

    let ratings = new Map();
    if (existing?.featuredBy !== 'rating') {
        try {
            ratings = await fetchRatings();
        } catch (error) {
            logger.warn('Man of the match ratings unavailable:', error?.message || error);
        }
    } else {
        ratings = new Map(existing.candidates
            .filter((candidate) => Number.isFinite(Number(candidate.rating)))
            .map((candidate) => [candidate.key, Number(candidate.rating)]));
    }

    const ballot = buildMotmBallot(finalMatch, { ratings });
    if (!ballot) return null;

    await database.ref().update({
        [`${MOTM_ROOT}/matches/${matchId}/ballot`]: ballot,
        [`${MOTM_ROOT}/current`]: matchId
    });

    if (isMotmOpen(ballot, now)) {
        const notificationRef = matchRef.child('notification');
        if (await acquireNotificationLock(notificationRef, now)) {
            const data = buildMotmNotification(ballot, opponentName);
            await addFeedItem({
                id: data.feedId,
                kind: 'motm',
                title: 'Maçın Oyuncusunu seç',
                body: data.body,
                url: data.url,
                expiresAt: ballot.closesAt
            }, { database, now });
            try {
                const messageId = await messaging.send({ topic: 'all_fans', data });
                await notificationRef.update({ status: 'sent', sentAt: Date.now(), messageId });
            } catch (error) {
                logger.error('Man of the match push failed:', error?.code || error?.message || error);
                await notificationRef.update({ status: 'failed', errorCode: error?.code || 'unknown' });
            }
        }
    }

    return ballot;
};

module.exports = { buildMotmNotification, publishMotmBallot };
