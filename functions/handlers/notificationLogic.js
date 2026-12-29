/**
 * Pure notification decision helpers — no side effects, no Firebase.
 * Extracted from api.js for testability.
 */

const { isNotificationOptionOn } = require('../utils/notificationDefaults');

const buildNotificationOptions = (data = {}) => ({
    generalNotifications: data.generalNotifications !== false,
    threeHours: !!data.defaultOptions?.threeHours,
    oneHour: !!data.defaultOptions?.oneHour,
    thirtyMinutes: !!data.defaultOptions?.thirtyMinutes,
    fifteenMinutes: !!data.defaultOptions?.fifteenMinutes,
    predictionReminder: isNotificationOptionOn(data, 'predictionReminder'),
    liveGoals: isNotificationOptionOn(data, 'liveGoals'),
    liveMatchEvents: !!data.defaultOptions?.liveMatchEvents,
    redCards: isNotificationOptionOn(data, 'redCards'),
    predictionResult: isNotificationOptionOn(data, 'predictionResult'),
    squadNews: isNotificationOptionOn(data, 'squadNews'),
    transfers: isNotificationOptionOn(data, 'transfers'),
    rivalDrops: isNotificationOptionOn(data, 'rivalDrops'),
    shares: isNotificationOptionOn(data, 'shares'),
    nationalGoals: isNotificationOptionOn(data, 'nationalGoals'),
    dailyCheck: !!data.dailyCheck,
    updatedAt: data.defaultOptions?.updatedAt || null
});

const countActiveOptions = (options = {}) => (
    Object.entries(options).filter(([key, value]) => key !== 'updatedAt' && value === true).length
);

const isDisablingAll = (options) => (
    !options.generalNotifications && !options.dailyCheck &&
    !options.threeHours && !options.oneHour && !options.thirtyMinutes && !options.fifteenMinutes &&
    !options.predictionReminder && !options.liveGoals && !options.liveMatchEvents &&
    !options.redCards && !options.predictionResult && !options.squadNews && !options.transfers && !options.rivalDrops &&
    !options.shares && !options.nationalGoals
);

const TOKEN_MAX_LENGTH = 4096;

/** A missing token is fine; anything else must be a plain FCM registration token. */
const isValidTokenFormat = (value) => (
    value === undefined || value === null || value === ''
    || (typeof value === 'string' && value.length <= TOKEN_MAX_LENGTH && /^[^\s/]+$/.test(value))
);

/**
 * Trust an old token only when it already belongs to the authenticated user and
 * the request is rotating to a different new token. Client-provided token
 * values must never identify another RTDB record. Older site versions may send
 * the token of the fan's other device here, so only `multiDevice` clients count.
 */
const resolveTrustedOldToken = ({ oldFcmToken, fcmToken, storedTokens, multiDevice }) => {
    if (multiDevice !== true || !oldFcmToken || !fcmToken) return null;
    if (oldFcmToken === fcmToken) return null;
    return storedTokens.includes(oldFcmToken) ? oldFcmToken : null;
};

/**
 * Determines whether it is safe to immediately unsubscribe the old token
 * from topics (vs deferring to a reconciler).
 *
 * Safe when: new token sync is confirmed (!topicSyncPending)
 *         OR the user is unsubscribing anyway (!desiredTopicState).
 */
const canCleanupOldTokenNow = ({ topicSyncPending, desiredTopicState }) => (
    !topicSyncPending || !desiredTopicState
);

/**
 * Builds the savedOptions object for the reminder response.
 */
const buildSavedOptions = (options, updatedAt) => ({
    generalNotifications: !!options.generalNotifications,
    threeHours: !!options.threeHours,
    oneHour: !!options.oneHour,
    thirtyMinutes: !!options.thirtyMinutes,
    fifteenMinutes: !!options.fifteenMinutes,
    predictionReminder: !!options.predictionReminder,
    liveGoals: !!options.liveGoals,
    liveMatchEvents: !!options.liveMatchEvents,
    redCards: !!options.redCards,
    predictionResult: !!options.predictionResult,
    squadNews: !!options.squadNews,
    transfers: !!options.transfers,
    rivalDrops: !!options.rivalDrops,
    shares: !!options.shares,
    nationalGoals: !!options.nationalGoals,
    dailyCheck: !!options.dailyCheck,
    updatedAt
});

module.exports = {
    buildNotificationOptions,
    countActiveOptions,
    isDisablingAll,
    isValidTokenFormat,
    resolveTrustedOldToken,
    canCleanupOldTokenNow,
    buildSavedOptions
};
