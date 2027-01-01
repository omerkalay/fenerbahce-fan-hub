const { admin, db } = require('../config');
const { countFailedParts, evaluateHealth, planHealthAlerts } = require('../utils/healthChecks');
const { listAccountRecipients } = require('../utils/deviceTokens');
const { sendToRecipients } = require('./pushDelivery');
const { APP_URL } = require('../constants/site');

const ALERTS_ROOT = 'ops/healthAlerts';
// The 5-minute scheduler only runs a full check this often.
const SCHEDULED_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const RECIPIENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

/** Keeps what the daily refresh could not update, so a part that stays broken is noticed. */
const saveRefreshParts = async ({ failedParts, isComplete, database = db, now = Date.now() }) => {
    const ref = database.ref('ops/health/refreshParts');
    const stored = (await ref.once('value')).val() || {};
    await ref.set(countFailedParts({ stored, failedParts, isComplete, now }));
};

/** Remembers an admin who opened the panel, so health alerts reach their device. */
const registerHealthAlertRecipient = async (uid, database = db, now = Date.now()) => {
    if (!RECIPIENT_ID_PATTERN.test(String(uid || ''))) return false;
    await database.ref(`${ALERTS_ROOT}/recipients/${uid}`).set({ registeredAt: now });
    return true;
};

/**
 * Lists the device tokens of registered admins. The admin claim is checked
 * again here, so someone who lost admin rights stops getting alerts.
 */
const loadAdminRecipients = async (database, authService) => {
    const snapshot = await database.ref(`${ALERTS_ROOT}/recipients`).once('value');
    const uids = Object.keys(snapshot.val() || {}).filter((uid) => RECIPIENT_ID_PATTERN.test(uid));
    const recipients = [];
    for (const uid of uids) {
        let user = null;
        try {
            user = await authService.getUser(uid);
        } catch (error) {
            // Only a deleted account leaves the list; the sign-in service can be down for a moment,
            // and then the alert still goes to the admin on record.
            if (error?.code !== 'auth/user-not-found') {
                console.error('Admin account check failed:', error?.code || 'unknown');
                recipients.push(...listAccountRecipients(uid, (await database.ref(`notifications/${uid}`).once('value')).val()));
                continue;
            }
        }
        if (!user || user.disabled || user.customClaims?.admin !== true) {
            await database.ref(`${ALERTS_ROOT}/recipients/${uid}`).remove();
            continue;
        }
        const recordSnapshot = await database.ref(`notifications/${uid}`).once('value');
        recipients.push(...listAccountRecipients(uid, recordSnapshot.val()));
    }
    return recipients;
};

/**
 * Runs the health checks and pushes new problems (and recoveries) to the
 * admins' devices. Only admins receive these pushes.
 */
const runHealthCheck = async ({
    database = db,
    messaging = admin.messaging(),
    authService = admin.auth(),
    now = Date.now()
} = {}) => {
    const [healthSnapshot, stateSnapshot] = await Promise.all([
        database.ref('ops/health').once('value'),
        database.ref(`${ALERTS_ROOT}/state`).once('value')
    ]);
    const results = evaluateHealth(healthSnapshot.val() || {}, now);
    const { messages, updates } = planHealthAlerts(results, stateSnapshot.val() || {}, now);

    let delivery = { sent: 0, failed: 0 };
    if (messages.length > 0) {
        const recipients = await loadAdminRecipients(database, authService);
        if (recipients.length > 0) {
            for (const message of messages) {
                const result = await sendToRecipients({
                    recipients,
                    data: {
                        title: message.title,
                        body: message.body,
                        url: APP_URL,
                        type: 'healthAlert'
                    },
                    database,
                    messaging,
                    now
                });
                delivery = { sent: delivery.sent + result.sent, failed: delivery.failed + result.failed };
            }
        } else {
            console.warn('Health alert raised but no admin device is registered');
        }
    }

    const writes = { lastCheckAt: now };
    for (const [key, value] of Object.entries(updates)) writes[`state/${key}`] = value;
    await database.ref(ALERTS_ROOT).update(writes);
    return { results, messages, delivery };
};

/** Hourly check driven by an existing 5-minute scheduler. */
const runScheduledHealthCheck = async (options = {}) => {
    const database = options.database || db;
    const now = options.now || Date.now();
    const lastCheck = await database.ref(`${ALERTS_ROOT}/lastCheckAt`).once('value');
    if (now - (Number(lastCheck.val()) || 0) < SCHEDULED_CHECK_INTERVAL_MS) return null;
    return runHealthCheck({ ...options, database, now });
};

module.exports = {
    registerHealthAlertRecipient,
    runHealthCheck,
    runScheduledHealthCheck,
    saveRefreshParts
};
