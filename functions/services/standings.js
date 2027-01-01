const { PREDICTIONS_ROOT, addMatchScore } = require('../utils/scorePredictions');

/** Server-only rows behind the public tables; the database rules let nobody read this path. */
const PRIVATE_ROOT = `${PREDICTIONS_ROOT}/standings`;

/**
 * Which matches a fan took part in stays private: next to the published score
 * picks of a match with few predictions it would tell what the fan predicted.
 */
const toPublicStanding = ({ countedMatchIds: _ids, lastMatchId: _last, updatedAt: _at, ...row }) => row;

/** Both copies of one fan's row, for an update that is written at once. */
const buildStandingUpdates = (table, uid, row) => ({
    [`${PRIVATE_ROOT}/${table}/${uid}`]: row,
    [`${PREDICTIONS_ROOT}/${table}/${uid}`]: toPublicStanding(row)
});

/** A fan's full row; until the first match is counted here the public one is all there is. */
const readStanding = async ({ table, uid, database }) => {
    const read = async (root) => (await database.ref(`${root}/${table}/${uid}`).once('value')).val();
    return await read(PRIVATE_ROOT) || read(PREDICTIONS_ROOT);
};

/**
 * Counts a match once in a fan's private row and returns the public row to
 * write with the rest of the results. A run that starts over gets the same row.
 */
const countMatch = async ({ table, uid, matchId, applyScore, details, adjust = (row) => row, database }) => {
    const known = await readStanding({ table, uid, database });
    await database.ref(`${PRIVATE_ROOT}/${table}/${uid}`).transaction((current) => {
        const added = addMatchScore(current ?? known, matchId, applyScore, details);
        return added && adjust(added);
    });
    return { [`${PREDICTIONS_ROOT}/${table}/${uid}`]: toPublicStanding(await readStanding({ table, uid, database })) };
};

module.exports = { buildStandingUpdates, countMatch, readStanding };
