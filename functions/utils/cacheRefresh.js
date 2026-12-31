const { buildSeasonMeta, resolveSeasonState } = require('./seasonState');
const { sortMatchesChronologically } = require('./cupFixtures');

const asArray = (value) => (Array.isArray(value) ? value : []);

// SofaScore keeps a postponed or cancelled match in the list with its old date.
const isStillScheduled = (match) => !/^(postponed|cancell?ed)$/i.test(String(match?.status?.type || ''));

/** What a refresh starts from; the rest of `cache` is far larger and not needed. */
const REFRESH_CACHE_KEYS = Object.freeze([
    'nextMatch', 'next3Matches', 'lastFinishedMatch', 'cupFixtures', 'squad', 'lastUpdate', 'seasonState'
]);

const readRefreshCache = async (database) => Object.fromEntries(await Promise.all(REFRESH_CACHE_KEYS.map(async (key) => (
    [key, (await database.ref(`cache/${key}`).once('value')).val()]
))));

const createRefreshCache = ({
    existingCache = {},
    now = Date.now(),
    referenceDate = new Date(now)
} = {}) => ({
    nextMatch: existingCache.nextMatch || null,
    next3Matches: asArray(existingCache.next3Matches),
    lastFinishedMatch: existingCache.lastFinishedMatch || null,
    cupFixtures: existingCache.cupFixtures && typeof existingCache.cupFixtures === 'object'
        ? existingCache.cupFixtures
        : {},
    squad: asArray(existingCache.squad),
    lastUpdate: typeof existingCache.lastUpdate === 'number' ? existingCache.lastUpdate : null,
    lastAttempt: now,
    matchFetchStatus: 'pending',
    seasonState: existingCache.seasonState || 'unknown',
    season: buildSeasonMeta(referenceDate)
});

const isStillToCome = (match, now) => Number(match?.startTimestamp) * 1000 > now;

/**
 * Takes over the fetched matches. An empty answer while a known match is still
 * to come is a broken one, so it throws and the last good matches stay.
 */
const applyMatchFetchSuccess = (cache, events, {
    now = Date.now(),
    referenceDate = new Date(now)
} = {}) => {
    if (asArray(events).length === 0 && [cache.nextMatch, ...asArray(cache.next3Matches)].some((match) => isStillToCome(match, now))) {
        throw new Error('No matches in the answer although one is still to come');
    }
    const normalizedEvents = sortMatchesChronologically(asArray(events)).filter(isStillScheduled);

    return {
        ...cache,
        nextMatch: normalizedEvents[0] || null,
        // The match on the big card plus the three listed after it.
        next3Matches: normalizedEvents.slice(0, 4),
        lastUpdate: now,
        matchFetchStatus: 'ok',
        seasonState: resolveSeasonState({
            nextMatches: normalizedEvents,
            matchFetchOk: true,
            referenceDate
        })
    };
};

const applyMatchFetchFailure = (cache) => ({
    ...cache,
    matchFetchStatus: 'error'
});

module.exports = {
    readRefreshCache,
    createRefreshCache,
    applyMatchFetchSuccess,
    applyMatchFetchFailure
};
