const { buildGoneTokenUpdates, isGoneTokenCode, listAccountRecipients } = require('../utils/deviceTokens');

const ALL_FANS_TOPIC = 'all_fans';

const getErrorCode = (error) => error?.code || error?.errorInfo?.code;

/**
 * Subscribes (or unsubscribes) every device of an account. Devices FCM reports
 * as gone are returned in `gone` and don't count as a failure.
 */
const syncAccountTopic = async ({ messaging, tokens, desired }) => {
    if (tokens.length === 0) return { error: null, gone: [] };
    try {
        const result = desired
            ? await messaging.subscribeToTopic(tokens, ALL_FANS_TOPIC)
            : await messaging.unsubscribeFromTopic(tokens, ALL_FANS_TOPIC);
        if (!result.failureCount) return { error: null, gone: [] };

        const errors = result.errors || [];
        const gone = errors
            .filter((entry) => isGoneTokenCode(getErrorCode(entry.error)) && tokens[entry.index])
            .map((entry) => ({ token: tokens[entry.index], code: getErrorCode(entry.error) }));
        if (errors.length > 0 && gone.length === errors.length) return { error: null, gone };
        return {
            error: errors.map((entry) => entry.error?.message || entry.error?.code).join(', ') || 'unknown',
            gone
        };
    } catch (error) {
        const code = getErrorCode(error);
        if (tokens.length === 1 && isGoneTokenCode(code)) return { error: null, gone: [{ token: tokens[0], code }] };
        return { error: error?.message || 'unknown error', gone: [] };
    }
};

/** Takes a device that left the account off the topic; false means it should be tried again. */
const unsubscribeLeftDevice = async ({ messaging, token, userId }) => {
    const { error } = await syncAccountTopic({ messaging, tokens: [token], desired: false });
    if (error) console.warn(`Topic unsubscribe failed for ${userId.slice(0, 8)}...`, error);
    return !error;
};

const buildGoneDeviceUpdates = ({ userId, record, gone, now }) => {
    const recipients = new Map(listAccountRecipients(userId, record).map((entry) => [entry.token, entry]));
    return Object.assign({}, ...gone
        .filter(({ token }) => recipients.has(token))
        .map(({ token, code }) => buildGoneTokenUpdates({ ...recipients.get(token), code, now })));
};

module.exports = { ALL_FANS_TOPIC, buildGoneDeviceUpdates, syncAccountTopic, unsubscribeLeftDevice };
