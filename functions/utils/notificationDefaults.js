/**
 * Notification options that are on until the fan turns them off.
 *
 * A missing field means the fan never made a choice about that option, so it
 * falls back to the default, but only for a fan who still has some
 * notification switched on. An explicit `false` is the fan's own choice and is
 * never switched back on, and a fan who turned every notification off stays
 * silent.
 */
const DEFAULT_ON_OPTIONS = new Set([
    'liveGoals',
    'redCards',
    'predictionReminder',
    'predictionResult',
    'squadNews',
    'transfers',
    'rivalDrops',
    'nationalGoals'
]);

/** Newer options that go with an older one until the fan makes a choice of their own. */
const FOLLOWED_OPTIONS = { redCards: 'liveGoals', predictionResult: 'predictionReminder' };

const hasActiveNotification = (record) => {
    if (!record) return false;
    if (record.generalNotifications === true || record.dailyCheck === true) return true;
    return Object.entries(record.defaultOptions || {})
        .some(([key, value]) => key !== 'updatedAt' && value === true);
};

/** Whether a fan's stored record (`notifications/{uid}`) has an option on. */
const isNotificationOptionOn = (record, optionKey) => {
    // These two are stored next to the other options, not inside them.
    if (optionKey === 'dailyCheck' || optionKey === 'generalNotifications') return record?.[optionKey] === true;
    const value = record?.defaultOptions?.[optionKey];
    if (typeof value === 'boolean') return value;
    // Shares follow "Önemli duyurular" until the fan makes a choice of their own.
    if (optionKey === 'shares') return record?.generalNotifications === true;
    if (FOLLOWED_OPTIONS[optionKey]) return isNotificationOptionOn(record, FOLLOWED_OPTIONS[optionKey]);
    return DEFAULT_ON_OPTIONS.has(optionKey) && hasActiveNotification(record);
};

module.exports = { DEFAULT_ON_OPTIONS, hasActiveNotification, isNotificationOptionOn };
