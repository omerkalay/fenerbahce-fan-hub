const { admin, db } = require('../config');
const { LIVE_ALERT_OPTIONS, buildLiveAlertData, planLiveAlerts } = require('../utils/liveAlerts');
const { addFeedItem } = require('./notificationFeed');
const { getFullTimeFeedId, listResultFans } = require('./predictionResults');
const { findRecipients, sendToRecipients } = require('./pushDelivery');

const LIVE_ALERTS_ROOT = 'liveAlerts';
/** Kick-off and half time are over in minutes, so the "Bildirimler" list leaves them out. */
const FEED_KINDS = new Set(['goal', 'disallowed', 'redcard', 'fulltime']);

/**
 * Records the latest live score of a match and pushes goal, disallowed goal, red card,
 * kickoff, half time and full time alerts to fans who asked for them. The
 * transaction makes sure only one scheduler run sends a given change.
 */
const publishLiveAlerts = async ({
    matchId,
    snapshot,
    database = db,
    messaging = admin.messaging(),
    now = Date.now(),
    logger = console
}) => {
    if (matchId == null || !snapshot) return [];
    const runId = `${now}-${Math.random().toString(36).slice(2, 10)}`;
    const stateRef = database.ref(`${LIVE_ALERTS_ROOT}/${String(matchId)}`);

    const outcome = await stateRef.transaction((current) => {
        const plan = planLiveAlerts({ previous: current, snapshot, now });
        if (!plan.changed) return undefined;
        return { ...plan.state, lastRunId: runId, lastAlerts: plan.alerts };
    });
    const committed = outcome?.committed ? outcome.snapshot?.val() : null;
    if (!committed || committed.lastRunId !== runId) return [];

    const alerts = Array.isArray(committed.lastAlerts)
        ? committed.lastAlerts
        : Object.values(committed.lastAlerts || {});
    if (alerts.length === 0) return [];

    const feedIds = alerts.map((alert, index) => (
        !FEED_KINDS.has(alert.kind) ? null
            : alert.kind === 'fulltime' ? getFullTimeFeedId(matchId) : `live-${matchId}-${now}-${index}`
    ));
    for (const [index, alert] of alerts.entries()) {
        if (!feedIds[index]) continue;
        const { url } = buildLiveAlertData(alert, matchId);
        // The list draws its own icons, so the emoji at the start of a push title goes.
        const title = alert.title.replace(/^[^\p{L}]+/u, '');
        const teamId = Number(alert.side === 'home' ? snapshot.homeCrestId : alert.side === 'away' ? snapshot.awayCrestId : 0);
        await addFeedItem({
            id: feedIds[index],
            kind: alert.kind,
            title,
            body: alert.body,
            url,
            ...(teamId > 0 && alert.kind !== 'redcard' ? { teamId } : {})
        }, { database, now });
    }

    const allNotifications = (await database.ref('notifications').once('value')).val() || {};
    for (const [index, alert] of alerts.entries()) {
        if (alert.isListOnly) continue;
        // Fans who predicted the match hear the final score together with their own result,
        // unless their points have to wait.
        const resultFans = alert.kind === 'fulltime' && !snapshot.isPredictionPending
            ? await listResultFans({ matchId, allNotifications, database })
            : new Set();
        const recipients = findRecipients(allNotifications, LIVE_ALERT_OPTIONS[alert.kind])
            .filter(({ userId }) => !resultFans.has(userId));
        if (recipients.length === 0) continue;
        try {
            const result = await sendToRecipients({
                recipients,
                data: { ...buildLiveAlertData(alert, matchId), ...(feedIds[index] ? { feedId: feedIds[index] } : {}) },
                database,
                messaging,
                now
            });
            logger.log(`🔔 Live ${alert.kind} alert: sent=${result.sent} failed=${result.failed}`);
        } catch (error) {
            logger.error(`Live ${alert.kind} alert failed:`, error?.code || error?.message || error);
        }
    }
    return alerts;
};

/** Drops live alert state of matches that kicked off long ago. */
const cleanupLiveAlerts = async ({ keepMatchIds = [], database = db, now = Date.now() } = {}) => {
    const root = (await database.ref(LIVE_ALERTS_ROOT).once('value')).val() || {};
    const keep = new Set(keepMatchIds.map(String));
    const deletes = {};
    for (const [matchId, state] of Object.entries(root)) {
        if (keep.has(matchId)) continue;
        if (Number(state?.updatedAt) < now - 24 * 60 * 60 * 1000) {
            deletes[`${LIVE_ALERTS_ROOT}/${matchId}`] = null;
        }
    }
    if (Object.keys(deletes).length > 0) await database.ref().update(deletes);
    return Object.keys(deletes).length;
};

module.exports = { LIVE_ALERTS_ROOT, cleanupLiveAlerts, publishLiveAlerts };
