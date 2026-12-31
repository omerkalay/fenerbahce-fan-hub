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

/** Fans who have a device but turned the option off, so nothing was sent to them. */
const listFansOff = (allNotifications, optionKey) => Object.entries(allNotifications || {})
    .filter(([userId, data]) => !isNotificationOptionOn(data, optionKey) && listAccountRecipients(userId, data).length > 0)
    .map(([userId]) => userId);

/**
 * Sends one data payload to each recipient's device and clears tokens that
 * FCM reports as gone, the same way the reminder scheduler does. `sent` and
 * `failed` count devices; `reached` and `missed` list people by account id,
 * reached when any of their devices accepted. `onRefused` gets the recipients
 * whose push surely never left, so it can be sent again. A dry run asks FCM the
 * same about every device without showing anything on it.
 */
const sendToRecipients = async ({
    recipients, data, database = db, messaging = admin.messaging(), now = Date.now(), dryRun = false, onRefused = () => {}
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
    const reached = new Set();

    for (let start = 0; start < tokens.length; start += BATCH_SIZE) {
        const batch = tokens.slice(start, start + BATCH_SIZE);
        const response = await messaging.sendEach(batch.map((token) => ({ token, data })), dryRun);
        response.responses.forEach((result, index) => {
            if (result.success) {
                sent += 1;
                unique.get(batch[index]).forEach(({ userId }) => reached.add(userId));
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
    const people = [...new Set(recipients.map(({ userId }) => userId))];
    return { sent, failed, reached: [...reached], missed: people.filter((userId) => !reached.has(userId)) };
};

/**
 * Who a message to the "all fans" topic goes to. FCM names nobody for a topic, so
 * every subscribed device is asked with a dry run; the topic does the sending,
 * because it also holds old devices that never signed in.
 */
const checkTopicPeople = async ({ data, database = db, messaging = admin.messaging(), now }) => {
    const records = (await database.ref('notifications').once('value')).val() || {};
    const off = listFansOff(records, 'generalNotifications');
    const recipients = findRecipients(records, 'generalNotifications');
    // A device still waiting to be put on the topic does not get this message.
    const waiting = new Set(recipients.map(({ userId }) => userId)
        .filter((userId) => records[userId].topicSync?.allFans?.pending === true));
    const { reached, missed } = await sendToRecipients({
        recipients: recipients.filter(({ userId }) => !waiting.has(userId)), data, database, messaging, now, dryRun: true
    });
    return { reached, missed: [...missed, ...waiting], off };
};

module.exports = { checkTopicPeople, listFansOff, findRecipients, sendToRecipients };
