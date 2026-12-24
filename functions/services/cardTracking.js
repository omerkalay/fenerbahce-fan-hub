const crypto = require('node:crypto');
const { db } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');
const { isMatchCompleted } = require('../utils/cupFixtures');
const { getSeasonStartYear } = require('../utils/seasonState');
const {
    asArray,
    matchSquadPlayer,
    extractMatchCards,
    computeCardCounts,
    buildCardStatuses,
    mergeCardStatuses
} = require('../utils/cardTracking');

const CARD_ROOT = 'ops/cardTracking';
const LEAGUE = 'tur.1';
const FENERBAHCE_ESPN_ID = '436';
const FETCH_CONCURRENCY = 4;
// ESPN can still correct a card for a while after the match.
const RECHECK_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const PLAYER_STATUS_LOCK_TTL_MS = 30 * 1000;

const readValue = async (database, path) => (await database.ref(path).once('value')).val();

const acquirePlayerStatusLock = async (database, operationId, now = Date.now()) => {
    const lockRef = database.ref('ops/playerStatus/writeLock');
    const result = await lockRef.transaction((current) => {
        if (current?.expiresAt > now) return;
        return { operationId, acquiredAt: now, expiresAt: now + PLAYER_STATUS_LOCK_TTL_MS };
    });
    return result.committed;
};

const releasePlayerStatusLock = async (database, operationId) => {
    await database.ref('ops/playerStatus/writeLock').transaction((current) => (
        current?.operationId === operationId ? null : current
    ));
};

const seasonPath = (now) => `${CARD_ROOT}/seasons/${getSeasonStartYear(new Date(now))}`;

const loadCardStatuses = async ({ database = db, now = Date.now() } = {}) => {
    const seasonStartYear = getSeasonStartYear(new Date(now));
    const [season, hidden, squad, cupMatches] = await Promise.all([
        readValue(database, seasonPath(now)),
        readValue(database, `${CARD_ROOT}/hidden`),
        readValue(database, 'cache/squad'),
        readValue(database, `cache/cupFixtures/${seasonStartYear}/matches`)
    ]);
    const matches = Object.values(season?.matches || {});
    const counts = computeCardCounts({
        matches,
        adjustments: season?.adjustments || {},
        cupMatchTimes: asArray(cupMatches)
            .filter(isMatchCompleted)
            .map((match) => Number(match.startTimestamp) * 1000)
    });
    return {
        matches,
        counts,
        squad: asArray(squad),
        automatic: buildCardStatuses(counts, squad),
        hidden: hidden || {}
    };
};

/** Keeps a removed automatic entry away only while its card situation is unchanged. */
const buildHiddenCardUpdates = ({ automatic, hidden = {}, hiddenAuto = [] }) => {
    const requested = new Set(hiddenAuto);
    return Object.fromEntries(automatic
        .filter((entry) => requested.has(entry.playerId) || hidden[entry.playerId] === entry.signature)
        .map((entry) => [entry.playerId, entry.signature]));
};

/** Card counts for the admin panel. */
const getCardSummary = async ({ database = db, now = Date.now() } = {}) => {
    const [{ matches, counts, squad }, checkedAt] = await Promise.all([
        loadCardStatuses({ database, now }),
        readValue(database, `${CARD_ROOT}/checkedAt`)
    ]);
    return {
        checkedAt: Number(checkedAt) || null,
        matchCount: matches.length,
        incompleteMatches: matches
            .filter((match) => match.complete !== true)
            .map((match) => String(match.label || '')),
        players: counts
            .filter((player) => player.yellows > 0 || player.reds > 0 || player.adjustment !== 0)
            .map((player) => ({
                playerKey: player.playerKey,
                name: matchSquadPlayer(player.name, squad)?.name || player.name,
                inSquad: Boolean(matchSquadPlayer(player.name, squad)),
                yellows: player.yellows,
                reds: player.reds,
                adjustment: player.adjustment
            }))
    };
};

/** League card totals by squad player id, for the player page. */
const buildPublicCardCounts = (counts, squad) => Object.fromEntries(counts
    .map((player) => [matchSquadPlayer(player.name, squad)?.id, { yellows: player.yellows, reds: player.reds }])
    .filter(([playerId]) => playerId != null));

/** Writes the automatic entries to the live list and leaves the admin's own entries alone. */
const publishCardStatuses = async ({ database = db, now = Date.now() } = {}) => {
    const operationId = crypto.randomUUID();
    if (!await acquirePlayerStatusLock(database, operationId, now)) {
        throw new Error('Another player status operation is in progress');
    }
    try {
        const [{ automatic, hidden, counts, squad }, publishedValue] = await Promise.all([
            loadCardStatuses({ database, now }),
            readValue(database, 'admin/playerStatus')
        ]);
        const published = asArray(publishedValue);
        const entries = mergeCardStatuses({
            manual: published.filter((entry) => entry.auto !== true),
            automatic,
            hidden,
            previous: published,
            now
        });
        await database.ref().update({
            'admin/playerStatus': entries.length > 0 ? entries : null,
            [`cache/playerCards/${getSeasonStartYear(new Date(now))}`]: buildPublicCardCounts(counts, squad)
        });
        return entries.filter((entry) => entry.auto === true).length;
    } finally {
        await releasePlayerStatusLock(database, operationId);
    }
};

const setCardAdjustment = async ({ playerKey, delta, database = db, now = Date.now() }) => {
    const { counts, matches } = await loadCardStatuses({ database, now });
    if (!counts.some((player) => player.playerKey === playerKey)) return false;
    const leagueDate = matches.reduce((latest, match) => Math.max(latest, Number(match.date) || 0), 0);
    await database.ref(`${seasonPath(now)}/adjustments/${playerKey}`).set(delta === 0 ? null : { delta, leagueDate });
    await publishCardStatuses({ database, now });
    return true;
};

const toFinishedMatch = (event) => {
    const competition = event?.competitions?.[0];
    const date = new Date(event?.date || competition?.date).getTime();
    if (!event?.id || !Number.isFinite(date) || competition?.status?.type?.completed !== true) return null;
    const opponent = asArray(competition.competitors)
        .find((item) => String(item?.team?.id || item?.id) !== FENERBAHCE_ESPN_ID);
    return { id: String(event.id), date, label: String(opponent?.team?.displayName || '') };
};

/**
 * Reads the cards of this season's finished league matches from ESPN, stores
 * them, and updates the live suspension list. Matches older than three days
 * are read only once, so a normal run costs one or two ESPN requests.
 */
const refreshCardTracking = async ({
    seasonStartYear,
    finishedMatch = null,
    database = db,
    fetchImpl,
    now = Date.now()
} = {}) => {
    const season = Number(seasonStartYear) || getSeasonStartYear(new Date(now));
    const path = `${CARD_ROOT}/seasons/${season}/matches`;
    const [schedule, storedValue] = await Promise.all([
        fetchEspnJson(`${LEAGUE}/teams/${FENERBAHCE_ESPN_ID}/schedule?season=${season}`, fetchImpl),
        readValue(database, path)
    ]);
    const stored = storedValue || {};
    const finished = new Map(asArray(schedule?.events)
        .map(toFinishedMatch)
        .filter(Boolean)
        .map((match) => [match.id, match]));
    // ESPN's schedule can trail the live feed by a few minutes.
    if (finishedMatch?.id && !finished.has(String(finishedMatch.id))) {
        finished.set(String(finishedMatch.id), { ...finishedMatch, id: String(finishedMatch.id), label: '' });
    }

    const pending = [...finished.values()].filter((match) => (
        stored[match.id]?.complete !== true || now - match.date < RECHECK_WINDOW_MS
    ));
    let failed = 0;
    for (let index = 0; index < pending.length; index += FETCH_CONCURRENCY) {
        await Promise.all(pending.slice(index, index + FETCH_CONCURRENCY).map(async (match) => {
            try {
                const summary = await fetchEspnJson(`${LEAGUE}/summary?event=${match.id}`, fetchImpl);
                await database.ref(`${path}/${match.id}`).set({
                    date: match.date,
                    label: match.label || stored[match.id]?.label || '',
                    ...extractMatchCards(summary)
                });
            } catch (error) {
                if (!stored[match.id]) failed += 1;
                console.error(`Card lookup failed for ESPN match ${match.id}:`, error?.message || error);
            }
        }));
    }
    // A missing match would shorten the counts, so the live list stays as it is.
    if (failed > 0) throw new Error(`Cards of ${failed} league matches could not be read`);

    const statusCount = await publishCardStatuses({ database, now });
    await database.ref(`${CARD_ROOT}/checkedAt`).set(now);
    return { matchCount: finished.size, statusCount };
};

module.exports = {
    acquirePlayerStatusLock,
    releasePlayerStatusLock,
    loadCardStatuses,
    buildHiddenCardUpdates,
    getCardSummary,
    publishCardStatuses,
    setCardAdjustment,
    refreshCardTracking
};
