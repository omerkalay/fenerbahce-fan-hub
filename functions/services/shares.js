const crypto = require('node:crypto');
const { admin, db } = require('../config');
const { parseImageDataUrl, toImageDataUrl } = require('../utils/shareImage');
const { buildLinkPreview } = require('./linkPreview');
const { addFeedItem, buildFeedRemoval } = require('./notificationFeed');
const { listFansOff, findRecipients, sendToRecipients } = require('./pushDelivery');
const { getFanNames } = require('./fanNumbers');
const { APP_URL } = require('../constants/site');

const SHARES_ROOT = 'shares';
const SHARE_TTL_MS = 24 * 60 * 60 * 1000;
/** Automatic card for a match's best predictor; see matchPredictor.js. */
const PREDICTOR_SHARE_KIND = 'predictor';
const MAX_ACTIVE_SHARES = 10;
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_THUMB_BYTES = 30 * 1024;
const CAPTION_MAX_LENGTH = 140;
/** The most accounts Firebase Auth looks up in one call. */
const AUTH_LOOKUP_SIZE = 100;
const SHARE_ID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Ids the ready-made emojis are stored under; any other emoji is its own id. */
const DEFAULT_REACTIONS = { '😂': 'laugh', '🔥': 'fire', '💛': 'heart' };
const SINGLE_EMOJI = new RegExp('^\\p{RGI_Emoji}$', 'v');
const ALLOWED_KEYS = {
    image: new Set(['kind', 'caption', 'notify', 'image', 'thumb']),
    link: new Set(['kind', 'caption', 'notify', 'url'])
};

const isShareActive = (item, now = Date.now()) => Boolean(item) && Number(item.expiresAt) > now;

/** Rude ones, which the keyboard could still send. */
const BLOCKED_EMOJIS = new Set(['🖕', '🍆', '🍑', '💦', '👅', '🫦', '🔞', '💩']);

/** The stored id of a fan's reaction, or null for anything but one decent emoji. */
const normalizeShareReaction = (value) => {
    if (typeof value !== 'string' || value.length > 40) return null;
    if (Object.values(DEFAULT_REACTIONS).includes(value)) return value;
    // Some keyboards leave out the mark that turns a sign such as a heart into an emoji.
    const emoji = [value, `${value}\uFE0F`].find((entry) => SINGLE_EMOJI.test(entry));
    // The # key is the one emoji the database cannot use as a name.
    if (!emoji || emoji.includes('#')) return null;
    if (BLOCKED_EMOJIS.has(emoji.replace(/\p{Emoji_Modifier}/gu, ''))) return null;
    return DEFAULT_REACTIONS[emoji] || emoji;
};

const normalizeShareRequest = (body) => {
    const allowed = body && Object.hasOwn(ALLOWED_KEYS, body.kind) ? ALLOWED_KEYS[body.kind] : null;
    if (!allowed || Object.keys(body).some((key) => !allowed.has(key))) return null;
    if (typeof body.caption !== 'string' || typeof body.notify !== 'boolean') return null;
    const caption = body.caption.trim().replace(/\s+/g, ' ');
    if (caption.length > CAPTION_MAX_LENGTH) return null;
    const base = { kind: body.kind, caption, notify: body.notify };
    if (body.kind === 'link') return typeof body.url === 'string' ? { ...base, url: body.url } : null;

    const image = parseImageDataUrl(body.image, MAX_IMAGE_BYTES);
    const thumb = parseImageDataUrl(body.thumb, MAX_THUMB_BYTES);
    return image && thumb ? { ...base, image, thumb } : null;
};

const buildShareNotification = (share) => ({
    title: 'Yeni paylaşım 📸',
    body: share.caption || 'Görmek için dokun',
    url: `${APP_URL}?paylasim=${share.id}`,
    type: 'share',
    feedId: `share-${share.id}`
});

/** Pushes a new share to fans who left share notifications on. */
const sendShareNotification = async ({ share, database, messaging, now }) => {
    try {
        const records = (await database.ref('notifications').once('value')).val() || {};
        const recipients = findRecipients(records, 'shares');
        const off = listFansOff(records, 'shares');
        if (recipients.length === 0) return { sent: 0, failed: 0, reached: [], missed: [], off };
        return { ...await sendToRecipients({ recipients, data: buildShareNotification(share), database, messaging, now }), off };
    } catch (error) {
        console.error('Share push failed:', error?.code || error?.message || 'unknown');
        return { sent: 0, failed: 1 };
    }
};

/** Publishes a photo or link for 24 hours. Returns an error status or the share. */
const createShare = async ({
    body,
    database = db,
    messaging = admin.messaging(),
    previewLink = buildLinkPreview,
    now = Date.now()
}) => {
    const request = normalizeShareRequest(body);
    if (!request) return { status: 400, error: 'Invalid share' };

    const items = (await database.ref(`${SHARES_ROOT}/items`).once('value')).val() || {};
    const active = Object.values(items)
        .filter((item) => isShareActive(item, now) && item.kind !== PREDICTOR_SHARE_KIND);
    if (active.length >= MAX_ACTIVE_SHARES) {
        return {
            status: 409,
            error: 'Too many active shares',
            message: `Aynı anda en fazla ${MAX_ACTIVE_SHARES} paylaşım olabilir. Önce birini kaldır.`
        };
    }

    const preview = request.kind === 'link' ? await previewLink(request.url) : null;
    if (request.kind === 'link' && !preview) return { status: 400, error: 'Invalid link' };
    const image = request.image || preview?.image || null;

    const id = crypto.randomUUID();
    const share = {
        id,
        kind: request.kind,
        caption: request.caption,
        createdAt: now,
        expiresAt: now + SHARE_TTL_MS,
        hasImage: Boolean(image),
        ...(request.thumb ? { thumb: toImageDataUrl(request.thumb) } : {}),
        ...(preview ? { link: preview.link } : {})
    };
    await database.ref().update({
        [`${SHARES_ROOT}/items/${id}`]: share,
        ...(image ? {
            [`${SHARES_ROOT}/images/${id}`]: { contentType: image.contentType, body: image.buffer.toString('base64') }
        } : {})
    });

    // Without the box ticked the share only appears on the home screen, not in "Bildirimler".
    if (!request.notify) return { share, notification: null };

    await addFeedItem({
        id: `share-${id}`,
        kind: 'share',
        title: 'Yeni paylaşım',
        body: share.caption || 'Görmek için dokun',
        url: `${APP_URL}?paylasim=${id}`,
        expiresAt: share.expiresAt
    }, { database, now });
    return { share, notification: await sendShareNotification({ share, database, messaging, now }) };
};

/** Who gave which reaction, for the admin: the most used reaction first, then by name. */
const listShareReactions = async (shareId, { database = db, authService = admin.auth() } = {}) => {
    if (!SHARE_ID_PATTERN.test(String(shareId || ''))) return null;
    const users = (await database.ref(`${SHARES_ROOT}/reactions/${shareId}/users`).once('value')).val() || {};
    const uids = Object.keys(users);
    const accounts = new Map();
    for (let start = 0; start < uids.length; start += AUTH_LOOKUP_SIZE) {
        const identifiers = uids.slice(start, start + AUTH_LOOKUP_SIZE).map((uid) => ({ uid }));
        (await authService.getUsers(identifiers)).users.forEach((user) => accounts.set(user.uid, user));
    }
    const names = await getFanNames([...accounts.values()], { database });
    const totals = {};
    Object.values(users).forEach((reaction) => { totals[reaction] = (totals[reaction] || 0) + 1; });
    return uids
        .map((uid) => ({
            id: uid,
            displayName: names[uid] || 'Silinmiş hesap',
            photoURL: accounts.get(uid)?.photoURL || null,
            reaction: users[uid]
        }))
        .sort((left, right) => totals[right.reaction] - totals[left.reaction]
            || left.reaction.localeCompare(right.reaction)
            || left.displayName.localeCompare(right.displayName, 'tr'));
};

const buildShareRemoval = (shareId) => ({
    [`${SHARES_ROOT}/items/${shareId}`]: null,
    [`${SHARES_ROOT}/images/${shareId}`]: null,
    [`${SHARES_ROOT}/reactions/${shareId}`]: null,
    ...buildFeedRemoval(`share-${shareId}`)
});

const removeShare = async (shareId, database = db) => {
    if (!SHARE_ID_PATTERN.test(String(shareId || ''))) return false;
    await database.ref().update(buildShareRemoval(shareId));
    return true;
};

/** Deletes shares whose 24 hours are over, and reactions left behind by a removed share. */
const cleanupExpiredShares = async ({ database = db, now = Date.now() } = {}) => {
    const items = (await database.ref(`${SHARES_ROOT}/items`).once('value')).val() || {};
    const reactions = (await database.ref(`${SHARES_ROOT}/reactions`).once('value')).val() || {};
    const expired = new Set([
        ...Object.keys(items).filter((shareId) => !isShareActive(items[shareId], now)),
        ...Object.keys(reactions).filter((shareId) => !items[shareId])
    ]);
    if (expired.size > 0) {
        await database.ref().update(Object.assign({}, ...[...expired].map(buildShareRemoval)));
    }
    return expired.size;
};

module.exports = {
    PREDICTOR_SHARE_KIND,
    SHARES_ROOT,
    SHARE_ID_PATTERN,
    SHARE_TTL_MS,
    buildShareNotification,
    cleanupExpiredShares,
    createShare,
    isShareActive,
    listShareReactions,
    normalizeShareReaction,
    normalizeShareRequest,
    removeShare
};
