const { db } = require('../config');
const { PREDICTIONS_ROOT, getSeasonStartYearForMs } = require('../utils/scorePredictions');
const { XI_LOCK_BEFORE_KICKOFF_MS, XI_ROOT } = require('../utils/xiPredictions');
const { LIVE_ALERTS_ROOT } = require('./liveAlerts');
const { buildFeedRemoval } = require('./notificationFeed');

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A postponed match comes back under the same id. What the first match day left
 * behind would lock the new one: old lineups close the lineup predictions, sent
 * pushes are not sent again, and the predictions count as closed.
 */
const resetMovedMatches = async ({ matches, database = db, now = Date.now() }) => {
    const read = async (path) => (await database.ref(path).once('value')).val();
    let moved = 0;
    for (const match of matches || []) {
        const kickoffAt = Number(match?.startTimestamp) * 1000;
        if (!(kickoffAt > now)) continue;
        const id = String(match.id);
        const [scoreMeta, xiMeta, lineupAt, detectedAt, alertsAt] = await Promise.all([
            `${PREDICTIONS_ROOT}/matches/${id}/meta`,
            `${XI_ROOT}/matches/${id}/meta`,
            `cache/matchLineups/${id}/publishedAt`,
            `ops/lineups/${id}/detection/lastSeenAt`,
            `${LIVE_ALERTS_ROOT}/${id}/updatedAt`
        ].map(read));
        // Lineups and live scores never exist a whole day before their match.
        const isStale = (time) => Number(time) > 0 && Number(time) < kickoffAt - DAY_MS;
        const hasMoved = (meta) => Boolean(meta) && Number(meta.kickoffAt) !== kickoffAt;
        const seasonStartYear = getSeasonStartYearForMs(kickoffAt);
        const updates = {
            ...(hasMoved(scoreMeta) ? {
                [`${PREDICTIONS_ROOT}/matches/${id}/meta`]: { ...scoreMeta, kickoffAt, seasonStartYear },
                [`${PREDICTIONS_ROOT}/matches/${id}/distribution`]: null,
                ...buildFeedRemoval(`prediction-${id}`)
            } : {}),
            ...(hasMoved(xiMeta) ? {
                [`${XI_ROOT}/matches/${id}/meta`]: {
                    ...xiMeta, kickoffAt, seasonStartYear, lockAt: kickoffAt - XI_LOCK_BEFORE_KICKOFF_MS
                }
            } : {}),
            ...(isStale(lineupAt) || isStale(detectedAt) ? {
                [`cache/matchLineups/${id}`]: null,
                [`ops/lineups/${id}`]: null,
                ...(xiMeta ? { [`cache/xiPicks/${xiMeta.seasonStartYear ?? seasonStartYear}/${id}`]: null } : {}),
                ...buildFeedRemoval(`lineup-${id}`)
            } : {}),
            ...(isStale(alertsAt) ? { [`${LIVE_ALERTS_ROOT}/${id}`]: null } : {})
        };
        if (Object.keys(updates).length === 0) continue;
        await database.ref().update(updates);
        moved += 1;
    }
    return moved;
};

module.exports = { resetMovedMatches };
