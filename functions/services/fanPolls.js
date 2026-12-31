const crypto = require('node:crypto');
const { admin, db } = require('../config');
const { addFeedItem, buildFeedRemoval } = require('./notificationFeed');
const { listFansOff, findRecipients, sendToRecipients } = require('./pushDelivery');
const { APP_URL } = require('../constants/site');

const FAN_POLLS_ROOT = 'fanPolls';
const DAY_MS = 24 * 60 * 60 * 1000;
const POLL_DURATIONS_MS = { day: DAY_MS, week: 7 * DAY_MS, month: 30 * DAY_MS };
/** A closed poll keeps showing its result for this long, then it is deleted. */
const RESULT_TTL_MS = 3 * DAY_MS;
const MAX_OPEN_POLLS = 3;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
const QUESTION_MAX_LENGTH = 100;
const OPTION_MAX_LENGTH = 40;
const POLL_ID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const REQUEST_KEYS = new Set(['question', 'options', 'duration', 'notify']);

const isPollOpen = (poll, now = Date.now()) => Boolean(poll) && Number(poll.closesAt) > now;

const cleanText = (value) => value.trim().replace(/\s+/g, ' ');

const normalizeFanPollRequest = (body) => {
    if (!body || typeof body !== 'object' || Object.keys(body).some((key) => !REQUEST_KEYS.has(key))) return null;
    if (typeof body.question !== 'string' || typeof body.notify !== 'boolean') return null;
    if (typeof body.duration !== 'string' || !Object.hasOwn(POLL_DURATIONS_MS, body.duration)) return null;
    if (!Array.isArray(body.options) || body.options.some((option) => typeof option !== 'string')) return null;

    const question = cleanText(body.question);
    const options = body.options.map(cleanText);
    if (!question || question.length > QUESTION_MAX_LENGTH) return null;
    if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) return null;
    if (options.some((option) => !option || option.length > OPTION_MAX_LENGTH)) return null;
    if (new Set(options.map((option) => option.toLocaleLowerCase('tr-TR'))).size !== options.length) return null;
    return { question, options, duration: body.duration, notify: body.notify };
};

const sendFanPollNotification = async ({ poll, database, messaging, now }) => {
    try {
        const records = (await database.ref('notifications').once('value')).val() || {};
        const recipients = findRecipients(records, 'shares');
        const off = listFansOff(records, 'shares');
        if (recipients.length === 0) return { sent: 0, failed: 0, reached: [], missed: [], off };
        const data = {
            title: 'Yeni anket 📊',
            body: poll.question,
            url: `${APP_URL}?anket=${poll.id}`,
            type: 'fanPoll',
            feedId: `poll-${poll.id}`
        };
        return { ...await sendToRecipients({ recipients, data, database, messaging, now }), off };
    } catch (error) {
        console.error('Fan poll push failed:', error?.code || error?.message || 'unknown');
        return { sent: 0, failed: 1 };
    }
};

/** Starts a poll that closes by itself. Returns an error status or the poll. */
const createFanPoll = async ({ body, database = db, messaging = admin.messaging(), now = Date.now() }) => {
    const request = normalizeFanPollRequest(body);
    if (!request) return { status: 400, error: 'Invalid poll' };

    const items = (await database.ref(`${FAN_POLLS_ROOT}/items`).once('value')).val() || {};
    if (Object.values(items).filter((poll) => isPollOpen(poll, now)).length >= MAX_OPEN_POLLS) {
        return {
            status: 409,
            error: 'Too many open polls',
            message: `Aynı anda en fazla ${MAX_OPEN_POLLS} anket açık olabilir. Önce birini kaldır.`
        };
    }

    const poll = {
        id: crypto.randomUUID(),
        question: request.question,
        options: request.options.map((label, index) => ({ key: `o${index + 1}`, label })),
        createdAt: now,
        closesAt: now + POLL_DURATIONS_MS[request.duration]
    };
    await database.ref(`${FAN_POLLS_ROOT}/items`).update({ [poll.id]: poll });

    // Without the box ticked the poll only appears on the home screen, not in "Bildirimler".
    if (!request.notify) return { poll, notification: null };

    await addFeedItem({
        id: `poll-${poll.id}`,
        kind: 'poll',
        title: 'Yeni anket',
        body: poll.question,
        url: `${APP_URL}?anket=${poll.id}`,
        expiresAt: poll.closesAt
    }, { database, now });
    return { poll, notification: await sendFanPollNotification({ poll, database, messaging, now }) };
};

const buildFanPollRemoval = (pollId) => ({
    [`${FAN_POLLS_ROOT}/items/${pollId}`]: null,
    [`${FAN_POLLS_ROOT}/ballots/${pollId}`]: null,
    ...buildFeedRemoval(`poll-${pollId}`)
});

const removeFanPoll = async (pollId, database = db) => {
    if (!POLL_ID_PATTERN.test(String(pollId || ''))) return false;
    await database.ref().update(buildFanPollRemoval(pollId));
    return true;
};

/** Deletes polls whose result time is over, and votes left behind by a removed poll. */
const cleanupFanPolls = async ({ database = db, now = Date.now() } = {}) => {
    const items = (await database.ref(`${FAN_POLLS_ROOT}/items`).once('value')).val() || {};
    const ballots = (await database.ref(`${FAN_POLLS_ROOT}/ballots`).once('value')).val() || {};
    const stale = new Set([
        ...Object.keys(items).filter((pollId) => !(Number(items[pollId]?.closesAt) + RESULT_TTL_MS > now)),
        ...Object.keys(ballots).filter((pollId) => !items[pollId])
    ]);
    if (stale.size > 0) {
        await database.ref().update(Object.assign({}, ...[...stale].map(buildFanPollRemoval)));
    }
    return stale.size;
};

module.exports = {
    FAN_POLLS_ROOT,
    POLL_ID_PATTERN,
    cleanupFanPolls,
    createFanPoll,
    isPollOpen,
    normalizeFanPollRequest,
    removeFanPoll
};
