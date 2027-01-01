const { PREDICTIONS_ROOT, addMatchScore } = require('../utils/scorePredictions');

/** Server-only rows behind the public tables; the database rules let nobody read this path. */
const PRIVATE_ROOT = `${PREDICTIONS_ROOT}/standings`;
/** More runs than this never write one fan's row at the same moment. */
const MAX_SYNC_ROUNDS = 5;

/**
 * Which matches a fan took part in stays private: next to the published score
 * picks of a match with few predictions it would tell what the fan predicted.
 */
const toPublicStanding = ({ countedMatches: _matches, updatedAt: _at, ...row }) => row;

/** A fan's full row; until the first match is counted here the public one is all there is. */
const readStanding = async ({ table, uid, database }) => {
    const read = async (root) => (await database.ref(`${root}/${table}/${uid}`).once('value')).val();
    return await read(PRIVATE_ROOT) || read(PREDICTIONS_ROOT);
};

/**
 * Counts a match once in a fan's private row and returns the public row to
 * write with the rest of the results. A run that starts over, or comes back
 * with a corrected result, ends with the same row.
 */
const countMatch = async ({ table, uid, matchId, applyScore, details, adjust = (row) => row, database }) => {
    const known = await readStanding({ table, uid, database });
    await database.ref(`${PRIVATE_ROOT}/${table}/${uid}`).transaction((current) => {
        const added = addMatchScore(current ?? known, matchId, applyScore, details);
        return added && adjust(added);
    });
    return { [`${PREDICTIONS_ROOT}/${table}/${uid}`]: toPublicStanding(await readStanding({ table, uid, database })) };
};

/**
 * Two matches scored at the same time can write their public rows in the wrong
 * order. Every run ends here, so the last one always leaves the newest row.
 */
const syncPublicStandings = async ({ tables, uids, database }) => {
    for (const table of tables) {
        for (const uid of uids) {
            const [privateRef, publicRef] = [PRIVATE_ROOT, PREDICTIONS_ROOT].map((root) => database.ref(`${root}/${table}/${uid}`));
            let shown = (await publicRef.once('value')).val();
            for (let round = 0; round < MAX_SYNC_ROUNDS; round += 1) {
                const row = toPublicStanding((await privateRef.once('value')).val() || {});
                const isSame = Object.keys(row).every((key) => shown?.[key] === row[key]);
                if (isSame) break;
                await publicRef.set(row);
                shown = row;
            }
        }
    }
};

/** Points the site to the newest scored match, also when two were scored at the same time or one came late. */
const showLatestMatch = async ({ root, database }) => {
    const matches = Object.entries((await database.ref(`${root}/matches`).once('value')).val() || {});
    const [newest] = matches
        .filter(([, match]) => match?.result && Number(match.meta?.kickoffAt) > 0)
        .sort(([, left], [, right]) => Number(right.meta.kickoffAt) - Number(left.meta.kickoffAt));
    const latestRef = database.ref(`${root}/latest`);
    if (newest && String((await latestRef.once('value')).val()) !== newest[0]) await latestRef.set(newest[0]);
};

module.exports = { countMatch, showLatestMatch, syncPublicStandings };
