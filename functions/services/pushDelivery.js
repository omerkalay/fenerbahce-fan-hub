const { admin, db } = require('../config');
const { buildGoneTokenUpdates, isGoneTokenCode, listAccountRecipients } = require('../utils/deviceTokens');
const { isNotificationOptionOn } = require('../utils/notificationDefaults');

const BATCH_SIZE = 500;
/**
 * FCM turned the push down, or the server could not sign in to ask at all. After
 * any other error, such as a lost connection, the push may have arrived.
 */
const REFUSED_CODES = new Set([
    'messaging/server-unavailable',
    'messaging/message-rate-exceeded',
    'app/invalid-credential'
]);

/** Lists every device of the signed-in fans whose notification option is on. */
const findRecipients = (allNotifications, optionKey) => Object.entries(allNotifications || {})
    .filter(([, data]) => isNotificationOptionOn(data, optionKey))
    .flatMap(([userId, data]) => listAccountRecipients(userId, data));

/**
 * Sends one data payload to each recipient's device and clears tokens that
 * FCM reports as gone, the same way the reminder scheduler does. `onRefused`
 * gets the recipients whose push surely never left, so it can be sent again;
 * the returned counts go into HTTP answers and name nobody.
 */
const sendToRecipients = async ({
    recipients, data, database = db, messaging = admin.messaging(), now = Date.now(), onRefused = () => {}
}) => {
    const unique = new Map();
    for (const recipient of recipients) {
        if (!unique.has(recipient.token)) unique.set(recipient.token, []);
        unique.get(recipient.token).push(recipient);
    }
    const tokens = Array.from(unique.keys());
    let sent = 0;
    let failed = 0;
    const invalid = {};

    for (let start = 0; start < tokens.length; start += BATCH_SIZE) {
        const batch = tokens.slice(start, start + BATCH_SIZE);
        const response = await messaging.sendEach(batch.map((token) => ({ token, data })));
        response.responses.forEach((result, index) => {
            if (result.success) {
                sent += 1;
                return;
            }
            failed += 1;
            const code = result.error?.code || result.error?.errorInfo?.code;
            if (REFUSED_CODES.has(code)) onRefused(unique.get(batch[index]));
            if (isGoneTokenCode(code)) {
                for (const recipient of unique.get(batch[index])) {
                    Object.assign(invalid, buildGoneTokenUpdates({ ...recipient, code, now }));
                }
            }
        });
    }

    if (Object.keys(invalid).length > 0) {
        await database.ref().update(invalid);
    }
    return { sent, failed };
};

module.exports = { findRecipients, sendToRecipients };
