const { requireAuthenticatedUser } = require('./middleware');
const { savePrediction } = require('../services/predictions');
const { saveXiPrediction } = require('../services/xiPredictions');
const { saveRankPrediction } = require('../services/rankPredictions');
const { getPublicName } = require('../services/fanNumbers');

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
            name: await getPublicName(user),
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

async function handleXiPrediction(req, res) {
    const user = await requireAuthenticatedUser(req, res);
    if (!user) {
        return;
    }

    const { matchId, playerIds, formation, slots } = req.body || {};
    const normalizedMatchId = String(matchId || '').trim();
    if (!MATCH_ID_PATTERN.test(normalizedMatchId)) {
        return res.status(400).json({ error: 'Invalid match ID' });
    }
    if (!Array.isArray(playerIds) || playerIds.some((id) => !/^\d{1,12}$/.test(String(id)))) {
        return res.status(400).json({ error: '11 farklı oyuncu seçmelisin.' });
    }

    try {
        const outcome = await saveXiPrediction({
            uid: user.uid,
            name: await getPublicName(user),
            matchId: normalizedMatchId,
            playerIds,
            formation,
            slots
        });
        if (outcome.status !== 200) {
            return res.status(outcome.status).json({ error: outcome.error });
        }
        return res.json({ success: true, prediction: outcome.prediction });
    } catch (error) {
        console.error('XI prediction error:', error);
        return res.status(500).json({ error: 'İlk 11 tahmini kaydedilemedi.' });
    }
}

async function handleRankPrediction(req, res) {
    const user = await requireAuthenticatedUser(req, res);
    if (!user) {
        return;
    }

    try {
        const outcome = await saveRankPrediction({
            uid: user.uid,
            name: await getPublicName(user),
            rank: req.body?.rank
        });
        if (outcome.status !== 200) {
            return res.status(outcome.status).json({ error: outcome.error });
        }
        return res.json({ success: true, prediction: outcome.prediction });
    } catch (error) {
        console.error('Rank prediction error:', error);
        return res.status(500).json({ error: 'Tahmin kaydedilemedi.' });
    }
}

module.exports = { handleRankPrediction, handleScorePrediction, handleXiPrediction };
