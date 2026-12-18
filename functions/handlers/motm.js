const { db } = require('../config');
const { requireAuthenticatedUid } = require('./middleware');
const { MOTM_ROOT, isMotmOpen } = require('../utils/manOfTheMatch');

const MATCH_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

async function handleMotmVote(req, res) {
    const authenticatedUid = await requireAuthenticatedUid(req, res);
    if (!authenticatedUid) {
        return;
    }

    const { matchId, playerKey } = req.body || {};
    const normalizedMatchId = String(matchId || '').trim();
    const normalizedKey = String(playerKey || '').trim();

    if (!MATCH_ID_PATTERN.test(normalizedMatchId)) {
        return res.status(400).json({ error: 'Invalid match ID' });
    }

    try {
        const matchRef = db.ref(`${MOTM_ROOT}/matches/${normalizedMatchId}`);
        const ballotSnapshot = await matchRef.child('ballot').once('value');
        const ballot = ballotSnapshot.val();

        if (!ballot) {
            return res.status(404).json({ error: 'Bu maç için oylama yok.' });
        }
        if (!isMotmOpen(ballot)) {
            return res.status(409).json({ error: 'Oylama kapandı.' });
        }
        const candidates = Array.isArray(ballot.candidates) ? ballot.candidates : [];
        if (!candidates.some((candidate) => candidate?.key === normalizedKey)) {
            return res.status(400).json({ error: 'Bu oyuncu maçta oynamadı.' });
        }

        let existingVote = null;
        const result = await matchRef.child('ballotState').transaction((currentData) => {
            const current = currentData && typeof currentData === 'object' ? currentData : {};
            const users = current.users && typeof current.users === 'object' ? current.users : {};
            if (typeof users[authenticatedUid] === 'string') {
                existingVote = users[authenticatedUid];
                return current;
            }

            const votes = current.votes && typeof current.votes === 'object' ? current.votes : {};
            return {
                votes: { ...votes, [normalizedKey]: (Number(votes[normalizedKey]) || 0) + 1 },
                users: { ...users, [authenticatedUid]: normalizedKey },
                updatedAt: Date.now()
            };
        });

        const state = result.snapshot.val() || {};
        const votes = Object.fromEntries(
            Object.entries(state.votes || {}).map(([key, count]) => [key, Number(count) || 0])
        );

        return res.json({
            success: true,
            alreadyVoted: Boolean(existingVote),
            userVote: existingVote || normalizedKey,
            votes,
            totalVotes: Object.values(votes).reduce((sum, count) => sum + count, 0)
        });
    } catch (error) {
        console.error('Man of the match vote error:', error);
        return res.status(500).json({ error: 'Oy kaydedilemedi.' });
    }
}

module.exports = { handleMotmVote };
