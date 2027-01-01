const { admin, db } = require('../config');
const { getDeviceKey, listAccountRecipients } = require('../utils/deviceTokens');
const { isNotificationOptionOn } = require('../utils/notificationDefaults');
const { buildResultPush, rankOverallTable } = require('../utils/predictionResults');
const { PREDICTIONS_ROOT } = require('../utils/scorePredictions');
const { sendToRecipients } = require('./pushDelivery');
const { APP_URL } = require('../constants/site');

const PREDICTIONS_URL = `${APP_URL}?sayfa=tahmin`;
const SEND_CONCURRENCY = 20;
/** The match is looked at every minute for five minutes after full time; cup matches once more. */
const MAX_RETRIES = 3;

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

/** Takes the devices still waiting, so that no other run sends to them too. */
const takeWaiting = async (waitingRef) => {
    let taken = null;
    await waitingRef.transaction((current) => {
        taken = current;
        return null;
    });
    return taken;
};

/**
 * Tells every fan who predicted a scored match how it went: the final score,
 * their points and their place. Goes out once per match and stays out of the
 * shared "Bildirimler" list, because it is personal. Devices whose push was
 * refused get it in one of the next runs; an unclear failure is never repeated,
 * because that push may have arrived.
 */
const publishPredictionResults = async ({
    matchId,
    database = db,
    messaging = admin.messaging(),
    now = Date.now()
}) => {
    const matchPath = `${PREDICTIONS_ROOT}/matches/${matchId}`;
    const match = await readValue(database, matchPath);
    if (!match?.result || (match.resultPushedAt && !match.resultPushWaiting)) return 0;

    const season = match.result.seasonStartYear;
    const [allNotifications, score, xi, rank] = await Promise.all([
        readValue(database, 'notifications'),
        readValue(database, `${PREDICTIONS_ROOT}/leaderboard/${season}`),
        readValue(database, `${PREDICTIONS_ROOT}/xiLeaderboard/${season}`),
        readValue(database, `${PREDICTIONS_ROOT}/rankLeaderboard/${season}`)
    ]);

    // Claimed after reading and before sending: a run cut short can lose a push but never doubles one.
    const waitingRef = database.ref(`${matchPath}/resultPushWaiting`);
    let waiting = null;
    if (match.resultPushedAt) {
        waiting = await takeWaiting(waitingRef);
        if (!waiting) return 0;
    } else {
        const claim = await database.ref(`${matchPath}/resultPushedAt`)
            .transaction((current) => (current ? undefined : now));
        if (!claim?.committed) return 0;
    }

    const places = rankOverallTable({ score, xi, rank });
    const fans = pickResultFans(match, allNotifications);
    const refused = {};

    let sent = 0;
    for (let start = 0; start < fans.length; start += SEND_CONCURRENCY) {
        await Promise.all(fans.slice(start, start + SEND_CONCURRENCY).map(async (uid) => {
            const recipients = listAccountRecipients(uid, allNotifications[uid])
                .filter(({ token }) => !waiting || waiting.fans?.[uid]?.[getDeviceKey(token)]);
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
                    now,
                    onRefused: (devices) => {
                        refused[uid] ??= {};
                        for (const { token } of devices) refused[uid][getDeviceKey(token)] = true;
                    }
                });
                sent += delivery.sent;
            } catch (error) {
                console.error('Prediction result push failed for one fan:', error?.code || error?.message || error);
            }
        }));
    }
    const retries = (Number(waiting?.retries) || 0) + 1;
    const refusedCount = Object.keys(refused).length;
    if (refusedCount > 0 && retries <= MAX_RETRIES) await waitingRef.set({ retries, fans: refused });
    console.log(`🎯 Prediction results: fans=${fans.length} sent=${sent} refused=${refusedCount}`);
    return sent;
};

module.exports = { getFullTimeFeedId, listResultFans, publishPredictionResults };
