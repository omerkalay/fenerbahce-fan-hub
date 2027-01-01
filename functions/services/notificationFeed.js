const { db } = require('../config');

const FEED_PATH = 'notificationFeed/items';
/** Rows about shares, which the database rules only show to signed-in fans. */
const MEMBER_FEED_PATH = 'notificationFeed/memberItems';
const MEMBER_KINDS = new Set(['share', 'predictor']);
/** The list trims itself on every write, so it needs no cleanup job. */
const MAX_FEED_ITEMS = 30;
const FEED_TTL_MS = 14 * 24 * 60 * 60 * 1000;

const isFeedItemCurrent = (item, now) => Boolean(item)
    && Number(item.at) > now - FEED_TTL_MS
    && !(Number(item.expiresAt) <= now);

/**
 * Adds one row to the "Bildirimler" list behind the bell. An id
 * is added once, so callers may repeat it; only a final score that was corrected
 * replaces its text. Never throws: the list must not
 * hold back the push or the publishing it belongs to.
 */
const addFeedItem = async (item, { database = db, now = Date.now() } = {}) => {
    const isMember = MEMBER_KINDS.has(item.kind);
    try {
        await database.ref(isMember ? MEMBER_FEED_PATH : FEED_PATH).transaction((current) => {
            const items = current || {};
            const known = items[item.id];
            if (known) {
                return item.kind === 'fulltime' && known.body !== item.body
                    ? { ...items, [item.id]: { ...known, body: item.body } } : undefined;
            }
            const kept = [...Object.values(items), { ...item, at: now }]
                .filter((entry) => isFeedItemCurrent(entry, now) && MEMBER_KINDS.has(entry.kind) === isMember)
                .sort((left, right) => right.at - left.at)
                .slice(0, MAX_FEED_ITEMS);
            return Object.fromEntries(kept.map((entry) => [entry.id, entry]));
        });
    } catch (error) {
        console.error(`Notification feed write failed (${item.kind}):`, error?.code || error?.message || 'unknown');
    }
};

/** Database update that takes a removed poll or share out of the list. */
const buildFeedRemoval = (id) => ({
    [`${FEED_PATH}/${id}`]: null,
    [`${MEMBER_FEED_PATH}/${id}`]: null
});

module.exports = { FEED_PATH, FEED_TTL_MS, MAX_FEED_ITEMS, MEMBER_FEED_PATH, addFeedItem, buildFeedRemoval };
