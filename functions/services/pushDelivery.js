const { admin, db } = require('../config');
const { isNotificationOptionOn } = require('../utils/notificationDefaults');

const INVALID_TOKEN_CODES = new Set([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token'
]);
const BATCH_SIZE = 500;

/** Lists signed-in fans with a device token whose notification option is on. */
const findRecipients = (allNotifications, optionKey) => Object.entries(allNotifications || {})
    .filter(([, data]) => data?.fcmToken && isNotificationOptionOn(data, optionKey))
    .map(([userId, data]) => ({ userId, token: data.fcmToken }));

/**
 * Sends one data payload to each recipient's device and clears tokens that
 * FCM reports as gone, the same way the reminder scheduler does.
 */
const sendToRecipients = async ({ recipients, data, database = db, messaging = admin.messaging(), now = Date.now() }) => {
    const unique = new Map();
    for (const recipient of recipients) {
        if (!unique.has(recipient.token)) unique.set(recipient.token, []);
        unique.get(recipient.token).push(recipient.userId);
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
            if (INVALID_TOKEN_CODES.has(code)) {
                for (const userId of unique.get(batch[index])) {
                    invalid[`notifications/${userId}/fcmToken`] = null;
                    invalid[`notifications/${userId}/tokenInvalidAt`] = now;
                    invalid[`notifications/${userId}/tokenInvalidCode`] = code;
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
