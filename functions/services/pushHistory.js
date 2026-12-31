const { db } = require('../config');

/** The admin log also holds lineups and settings, so more rows are read than shown. */
const LOG_ROWS = 500;
const MAX_PUSHES = 50;

/** What the admin log keeps about a share's or poll's push: its text and how many people, never who. */
const summarizePush = (notification, text) => {
    if (!notification) return null;
    const { reached, missed, off } = notification;
    // Without counts the send itself broke off.
    if (reached === undefined) return { text, failed: true };
    return { text, reached, missed, off };
};

const fromPublished = (kind, { details }) => {
    // Published without the notification box.
    if (typeof details.notified !== 'number') return null;
    const push = details.push || null;
    const counted = push && !push.failed;
    return {
        kind,
        title: null,
        body: push?.text || null,
        failed: Boolean(push?.failed),
        delivery: counted ? { reached: push.reached, missed: push.missed, off: push.off } : null,
        devices: push ? null : details.notified
    };
};

const fromComposer = async ({ action, details }, database) => {
    const send = (await database.ref(`ops/adminNotificationSends/${details.testId}`).once('value')).val();
    const delivery = send?.delivery;
    return {
        kind: details.audience?.type === 'topic' ? 'everyone' : 'chosen',
        title: send?.payload?.title || null,
        body: send?.payload?.body || null,
        failed: action === 'notification.send.failed',
        delivery: delivery ? { reached: delivery.accepted, missed: delivery.failed, off: delivery.skipped } : null,
        devices: null
    };
};

const READERS = {
    'share.published': (entry) => fromPublished('share', entry),
    'fanPoll.started': (entry) => fromPublished('poll', entry),
    'notification.broadcast.accepted': fromComposer,
    'notification.targeted.accepted': fromComposer,
    'notification.send.failed': fromComposer
};

/** The pushes the admin sent by hand, newest first, from the admin log. */
const loadPushHistory = async ({ database = db } = {}) => {
    const log = (await database.ref('ops/adminAudit').orderByKey().limitToLast(LOG_ROWS).once('value')).val() || {};
    const entries = Object.entries(log)
        .filter(([, entry]) => Object.hasOwn(READERS, entry?.action) && entry.details)
        .sort(([, left], [, right]) => right.createdAt - left.createdAt);
    const pushes = [];
    for (const [id, entry] of entries) {
        if (pushes.length === MAX_PUSHES) break;
        const push = await READERS[entry.action](entry, database);
        if (push) pushes.push({ id, at: entry.createdAt, ...push });
    }
    return pushes;
};

module.exports = { loadPushHistory, summarizePush };
