const { db } = require('../config');
const {
    MOTM_ROOT,
    getSeasonStartYearForMs,
    isMotmOpen,
    selectMotmWinner,
    toAwardKey
} = require('../utils/manOfTheMatch');

/**
 * Records the winner of every closed, unrecorded ballot, adds it to the
 * season's man-of-the-match tally and keeps a small per-match result for
 * the fixture list. Then removes ballots other than the current one once
 * they are recorded.
 */
const finalizeMotmBallots = async ({ database = db, now = Date.now() } = {}) => {
    const snapshot = await database.ref(MOTM_ROOT).once('value');
    const motm = snapshot.val() || {};
    const currentMatchId = motm.current != null ? String(motm.current) : null;
    const deletes = {};
    let recorded = 0;

    for (const [matchId, entry] of Object.entries(motm.matches || {})) {
        const ballot = entry?.ballot;
        if (ballot && !entry.result && !isMotmOpen(ballot, now) && Number(ballot.closesAt) <= now) {
            const winner = selectMotmWinner(ballot, entry.ballotState?.votes);
            const seasonStartYear = getSeasonStartYearForMs(ballot.kickoffAt ?? ballot.opensAt);
            let seasonCount = null;

            if (winner && seasonStartYear != null) {
                const awardKey = toAwardKey(winner.candidate.name);
                const awardResult = await database
                    .ref(`${MOTM_ROOT}/awards/${seasonStartYear}/${awardKey}`)
                    .transaction((current) => ({
                        name: winner.candidate.name,
                        count: (Number(current?.count) || 0) + 1,
                        lastMatchId: matchId,
                        lastAwardedAt: now
                    }));
                seasonCount = Number(awardResult.snapshot.val()?.count) || 1;
            }

            const result = winner
                ? {
                    winnerKey: winner.candidate.key,
                    winnerName: winner.candidate.name,
                    votes: winner.votes,
                    totalVotes: winner.totalVotes,
                    seasonStartYear,
                    seasonCount,
                    recordedAt: now
                }
                : { winnerKey: null, totalVotes: 0, seasonStartYear, recordedAt: now };
            await database.ref(`${MOTM_ROOT}/matches/${matchId}/result`).set(result);
            entry.result = result;
            recorded += 1;
        }

        if (entry?.result?.winnerName && !motm.results?.[matchId]) {
            await database.ref(`${MOTM_ROOT}/results/${matchId}`).set({
                winnerKey: entry.result.winnerKey,
                winnerName: entry.result.winnerName,
                votes: entry.result.votes ?? null,
                totalVotes: entry.result.totalVotes ?? 0,
                seasonStartYear: entry.result.seasonStartYear ?? null,
                seasonCount: entry.result.seasonCount ?? null,
                kickoffAt: ballot?.kickoffAt ?? null
            });
        }

        if (matchId !== currentMatchId && (entry?.result || !ballot)) {
            deletes[`${MOTM_ROOT}/matches/${matchId}`] = null;
        }
    }

    if (Object.keys(deletes).length > 0) {
        await database.ref().update(deletes);
    }
    return { recorded, removed: Object.keys(deletes).length };
};

module.exports = { finalizeMotmBallots };
