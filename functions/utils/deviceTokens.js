const crypto = require('crypto');

/** An account keeps this many devices; registering another drops the one used longest ago. */
const MAX_DEVICES = 10;

const GONE_TOKEN_CODES = new Set([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token'
]);

const isGoneTokenCode = (code) => GONE_TOKEN_CODES.has(code);

const isUsableToken = (token) => typeof token === 'string' && token !== '' && token === token.trim();

const getDeviceKey = (token) => crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);

/**
 * Lists an account's devices, most recently registered first. `fcmToken` is the
 * latest device; records saved before `devices` existed only have that field.
 */
const listDevices = (record) => {
    const byToken = new Map();
    for (const device of Object.values(record?.devices || {})) {
        if (isUsableToken(device?.token)) {
            byToken.set(device.token, { token: device.token, updatedAt: Number(device.updatedAt) || 0 });
        }
    }
    if (isUsableToken(record?.fcmToken) && !byToken.has(record.fcmToken)) {
        byToken.set(record.fcmToken, {
            token: record.fcmToken,
            updatedAt: Number(record.defaultOptions?.updatedAt) || 0
        });
    }
    return Array.from(byToken.values()).sort((left, right) => (
        Number(right.token === record.fcmToken) - Number(left.token === record.fcmToken)
        || right.updatedAt - left.updatedAt
    ));
};

const listDeviceTokens = (record) => listDevices(record).map((device) => device.token);

/** One entry per device: `primary` marks the token that is also stored as `fcmToken`. */
const listAccountRecipients = (userId, record) => listDeviceTokens(record)
    .map((token) => ({ userId, token, primary: token === record.fcmToken }));

/**
 * Plans the device list after `token` registers. `replacedToken` is the previous
 * token of that same device. `dropped` devices no longer belong to the account.
 */
const planDeviceRegistration = ({ record, token, replacedToken = null, now }) => {
    const others = listDevices(record).filter((device) => device.token !== token && device.token !== replacedToken);
    const kept = [{ token, updatedAt: now }, ...others.slice(0, MAX_DEVICES - 1)];
    return {
        devices: Object.fromEntries(kept.map((device) => [getDeviceKey(device.token), device])),
        tokens: kept.map((device) => device.token),
        dropped: others.slice(MAX_DEVICES - 1).map((device) => device.token)
    };
};

/** Database updates that forget a device FCM reports as gone. */
const buildGoneTokenUpdates = ({ userId, token, primary, code, now }) => ({
    [`notifications/${userId}/devices/${getDeviceKey(token)}`]: null,
    ...(primary ? {
        [`notifications/${userId}/fcmToken`]: null,
        [`notifications/${userId}/tokenInvalidAt`]: now,
        [`notifications/${userId}/tokenInvalidCode`]: code
    } : {})
});

module.exports = {
    MAX_DEVICES,
    isGoneTokenCode,
    getDeviceKey,
    listDeviceTokens,
    listAccountRecipients,
    planDeviceRegistration,
    buildGoneTokenUpdates
};
