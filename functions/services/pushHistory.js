const { db } = require('../config');

/** The admin log also holds lineups and settings, so more rows are read than shown. */
const LOG_ROWS = 500;
const MAX_PUSHES = 50;

/** What the admin log keeps about a share's or poll's push: its text and who got it, by account id. */
const summarizePush = (notification, text) => {
    if (!notification) return null;
    const { reached, missed, off } = notification;
    // Without lists the send itself broke off.
    if (reached === undefined) return { text, failed: true };
    return { text, reached, missed, off };
};

/** The database drops empty lists. */
const readPeople = (stored) => ({ reached: stored.reached || [], missed: stored.missed || [], off: stored.off || [] });

const countPeople = ({ reached, missed, off }) => ({ reached: reached.length, missed: missed.length, off: off.length });

const fromPublished = (kind, { details }) => {
    // Published without the notification box.
    if (typeof details.notified !== 'number') return null;
    const push = details.push || null;
    const people = push && !push.failed ? readPeople(push) : null;
    return {
        kind,
        title: null,
        body: push?.text || null,
        failed: Boolean(push?.failed),
        delivery: people ? countPeople(people) : null,
        people,
        devices: push ? null : details.notified
    };
};

const fromComposer = async ({ action, details }, database) => {
    const send = (await database.ref(`ops/adminNotificationSends/${details.testId}`).once('value')).val();
    const delivery = send?.delivery;
    // Sends from before names were kept have the counts at most.
    const people = send?.people ? readPeople(send.people) : null;
    return {
        kind: details.audience?.type === 'topic' ? 'everyone' : 'chosen',
        title: send?.payload?.title || null,
        body: send?.payload?.body || null,
        failed: action === 'notification.send.failed',
        delivery: people ? countPeople(people)
            : delivery ? { reached: delivery.accepted, missed: delivery.failed, off: delivery.skipped } : null,
        people,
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
