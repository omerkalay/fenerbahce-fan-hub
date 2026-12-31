const { admin, db } = require('../config');
const { listAccountRecipients } = require('../utils/deviceTokens');
const { isNotificationOptionOn } = require('../utils/notificationDefaults');
const { buildResultPush, rankOverallTable } = require('../utils/predictionResults');
const { PREDICTIONS_ROOT } = require('../utils/scorePredictions');
const { sendToRecipients } = require('./pushDelivery');
const { APP_URL } = require('../constants/site');

const PREDICTIONS_URL = `${APP_URL}?sayfa=tahmin`;
const SEND_CONCURRENCY = 20;

const readValue = async (database, path) => (await database.ref(path).once('value')).val();

/** The shared "Maç sonu" row; the personal push counts as that one on the app icon. */
const getFullTimeFeedId = (matchId) => `live-${matchId}-fulltime`;

const pickResultFans = (match, allNotifications) => (match?.meta ? Object.keys(match.entries || {}) : [])
    .filter((uid) => isNotificationOptionOn(allNotifications?.[uid], 'predictionResult'));

/** Fans who get their own result after this match, so the general full-time push can leave them out. */
const listResultFans = async ({ matchId, allNotifications, database = db }) => {
    const match = await readValue(database, `${PREDICTIONS_ROOT}/matches/${matchId}`);
    return new Set(pickResultFans(match, allNotifications));
};

/**
 * Tells every fan who predicted a scored match how it went: the final score,
 * their points and their place. Goes out once per match and stays out of the
 * shared "Bildirimler" list, because it is personal.
 */
const publishPredictionResults = async ({
    matchId,
    database = db,
    messaging = admin.messaging(),
    now = Date.now()
}) => {
    const matchPath = `${PREDICTIONS_ROOT}/matches/${matchId}`;
    const match = await readValue(database, matchPath);
    if (!match?.result || match.resultPushedAt) return 0;
    const claim = await database.ref(`${matchPath}/resultPushedAt`)
        .transaction((current) => (current ? undefined : now));
    if (!claim?.committed) return 0;

    const season = match.result.seasonStartYear;
    const [allNotifications, score, xi, rank] = await Promise.all([
        readValue(database, 'notifications'),
        readValue(database, `${PREDICTIONS_ROOT}/leaderboard/${season}`),
        readValue(database, `${PREDICTIONS_ROOT}/xiLeaderboard/${season}`),
        readValue(database, `${PREDICTIONS_ROOT}/rankLeaderboard/${season}`)
    ]);
    const places = rankOverallTable({ score, xi, rank });
    const fans = pickResultFans(match, allNotifications);

    let sent = 0;
    for (let start = 0; start < fans.length; start += SEND_CONCURRENCY) {
        await Promise.all(fans.slice(start, start + SEND_CONCURRENCY).map(async (uid) => {
            const recipients = listAccountRecipients(uid, allNotifications[uid]);
            if (recipients.length === 0) return;
            try {
                const delivery = await sendToRecipients({
                    recipients,
                    data: {
                        ...buildResultPush({
                            prediction: match.entries[uid],
                            result: match.result,
                            meta: match.meta,
                            place: places.size > 1 ? places.get(uid) : null
                        }),
                        url: PREDICTIONS_URL,
                        type: 'prediction-result',
                        matchId: String(matchId),
                        feedId: getFullTimeFeedId(matchId)
                    },
                    database,
                    messaging,
                    now
                });
                sent += delivery.sent;
            } catch (error) {
                console.error('Prediction result push failed for one fan:', error?.code || error?.message || error);
            }
        }));
    }
    console.log(`🎯 Prediction results: fans=${fans.length} sent=${sent}`);
    return sent;
};

module.exports = { getFullTimeFeedId, listResultFans, publishPredictionResults };
