const { requireAuthenticatedUser } = require('./middleware');
const { savePrediction } = require('../services/predictions');
const { toPublicName } = require('../utils/scorePredictions');

const MATCH_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

async function handleScorePrediction(req, res) {
    const user = await requireAuthenticatedUser(req, res);
    if (!user) {
        return;
    }

    const { matchId, fenerbahce, opponent } = req.body || {};
    const normalizedMatchId = String(matchId || '').trim();
    if (!MATCH_ID_PATTERN.test(normalizedMatchId)) {
        return res.status(400).json({ error: 'Invalid match ID' });
    }

    try {
        const outcome = await savePrediction({
            uid: user.uid,
            name: toPublicName(user.name),
            matchId: normalizedMatchId,
            fenerbahce,
            opponent
        });
        if (outcome.status !== 200) {
            return res.status(outcome.status).json({ error: outcome.error });
        }
        return res.json({ success: true, prediction: outcome.prediction });
    } catch (error) {
        console.error('Score prediction error:', error);
        return res.status(500).json({ error: 'Tahmin kaydedilemedi.' });
    }
}

module.exports = { handleScorePrediction };
