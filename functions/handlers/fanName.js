const { requireAuthenticatedUser } = require('./middleware');
const { getPublicName } = require('../services/fanNumbers');

/** Tells a signed-in fan the name the tables show for them. */
async function handleFanName(req, res) {
    const user = await requireAuthenticatedUser(req, res);
    if (!user) return;
    try {
        const name = await getPublicName(user);
        res.set('Cache-Control', 'private, no-store');
        return res.json({ success: true, name });
    } catch (error) {
        console.error('Fan name error:', error);
        return res.status(500).json({ error: 'İsim alınamadı.' });
    }
}

module.exports = { handleFanName };
