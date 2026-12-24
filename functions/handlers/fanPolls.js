const { db } = require('../config');
const { requireAuthenticatedUid } = require('./middleware');
const { FAN_POLLS_ROOT, POLL_ID_PATTERN, isPollOpen } = require('../services/fanPolls');

/** Saves one vote per fan; a second vote answers with the first one. */
async function handleFanPollVote(req, res) {
    const uid = await requireAuthenticatedUid(req, res);
    if (!uid) return;

    const pollId = String(req.body?.pollId || '');
    const option = String(req.body?.option || '');
    if (!POLL_ID_PATTERN.test(pollId)) return res.status(400).json({ error: 'Geçersiz anket.' });

    try {
        const poll = (await db.ref(`${FAN_POLLS_ROOT}/items/${pollId}`).once('value')).val();
        if (!poll) return res.status(404).json({ error: 'Bu anket artık yok.' });
        if (!isPollOpen(poll)) return res.status(409).json({ error: 'Anketin süresi doldu.' });
        if (!poll.options.some(({ key }) => key === option)) return res.status(400).json({ error: 'Geçersiz seçenek.' });

        const result = await db.ref(`${FAN_POLLS_ROOT}/ballots/${pollId}`).transaction((current) => {
            const ballot = current || {};
            if (ballot.users?.[uid]) return ballot;
            return {
                votes: { ...ballot.votes, [option]: (Number(ballot.votes?.[option]) || 0) + 1 },
                users: { ...ballot.users, [uid]: option }
            };
        });
        const ballot = result.snapshot.val();
        return res.json({ success: true, userVote: ballot.users[uid], votes: ballot.votes });
    } catch (error) {
        console.error('Fan poll vote error:', error);
        return res.status(500).json({ error: 'Oy kaydedilemedi.' });
    }
}

module.exports = { handleFanPollVote };
