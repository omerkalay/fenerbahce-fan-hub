const { db } = require('../config');
const { requireAuthenticatedUid } = require('./middleware');
const { SHARES_ROOT, SHARE_ID_PATTERN, isShareActive, normalizeShareReaction } = require('../services/shares');

const loadActiveShare = async (shareId) => {
    if (!SHARE_ID_PATTERN.test(shareId)) return null;
    const item = (await db.ref(`${SHARES_ROOT}/items/${shareId}`).once('value')).val();
    return isShareActive(item) ? item : null;
};

async function handleShareImage(req, res, rawShareId) {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;

    const shareId = String(rawShareId || '');
    const item = await loadActiveShare(shareId);
    const image = item?.hasImage
        ? (await db.ref(`${SHARES_ROOT}/images/${shareId}`).once('value')).val()
        : null;
    if (!image?.body) return res.status(404).json({ error: 'Share image not found' });

    const secondsLeft = Math.max(0, Math.floor((item.expiresAt - Date.now()) / 1000));
    res.set('Content-Type', image.contentType);
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', `private, max-age=${secondsLeft}`);
    return res.send(Buffer.from(image.body, 'base64'));
}

async function handleShareReaction(req, res) {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;

    const shareId = String(req.body?.shareId || '');
    const requested = req.body?.reaction ?? null;
    const reaction = requested === null ? null : normalizeShareReaction(requested);
    if (requested !== null && !reaction) {
        return res.status(400).json({ error: 'Bu emoji kullanılamıyor.' });
    }

    try {
        if (!await loadActiveShare(shareId)) {
            return res.status(404).json({ error: 'Bu paylaşım artık yok.' });
        }
        const result = await db.ref(`${SHARES_ROOT}/reactions/${shareId}`).transaction((current) => {
            const users = { ...(current?.users || {}) };
            const counts = { ...(current?.counts || {}) };
            const previous = users[uid];
            if (previous) {
                const left = (Number(counts[previous]) || 0) - 1;
                if (left > 0) counts[previous] = left;
                else delete counts[previous];
            }
            delete users[uid];
            if (reaction) {
                users[uid] = reaction;
                counts[reaction] = (Number(counts[reaction]) || 0) + 1;
            }
            return { users, counts };
        });
        return res.json({ success: true, reaction, counts: result.snapshot.val()?.counts || {} });
    } catch (error) {
        console.error('Share reaction error:', error);
        return res.status(500).json({ error: 'Tepki kaydedilemedi.' });
    }
}

module.exports = { handleShareImage, handleShareReaction };
