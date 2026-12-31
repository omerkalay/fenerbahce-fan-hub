const { requireAuthenticatedUser } = require('./middleware');
const { addMatchReaction } = require('../services/matchReactions');
const { toPublicName } = require('../utils/fanName');

const MATCH_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

async function handleMatchReaction(req, res) {
    const user = await requireAuthenticatedUser(req, res);
    if (!user) {
        return;
    }

    const matchId = String(req.body?.matchId || '').trim();
    if (!MATCH_ID_PATTERN.test(matchId)) {
        return res.status(400).json({ error: 'Invalid match ID' });
    }

    try {
        const outcome = await addMatchReaction({
            uid: user.uid,
            name: toPublicName(user.name, user.uid),
            matchId,
            reaction: req.body?.reaction
        });
        if (outcome.status !== 200) {
            return res.status(outcome.status).json({ error: outcome.error });
        }
        return res.json({ success: true, cooldownMs: outcome.cooldownMs });
    } catch (error) {
        console.error('Match reaction error:', error);
        return res.status(500).json({ error: 'Tepki gönderilemedi.' });
    }
}

module.exports = { handleMatchReaction };
