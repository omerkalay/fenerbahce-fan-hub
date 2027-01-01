const { buildSeasonMeta, resolveSeasonState } = require('./seasonState');
const { sortMatchesChronologically } = require('./cupFixtures');
const { isSameMatch } = require('./matchIdentity');
const { LATE_MATCH_LIMIT_MS } = require('./matchPhase');

/** The result is still looked at for a few minutes after the whistle. */
const FINISH_SETTLE_MS = 10 * 60 * 1000;

const asArray = (value) => (Array.isArray(value) ? value : []);

// SofaScore keeps a postponed, cancelled or abandoned match in the list with its old date.
const isStillScheduled = (match) => !/^(postponed|cancell?ed|abandoned)$/i.test(String(match?.status?.type || ''));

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
 * A match that has kicked off leaves SofaScore's list of coming matches, but the
 * live score and its pushes follow `nextMatch` until the result has settled.
 */
const isStillPlayed = ({ nextMatch, lastFinishedMatch }, now) => {
    const kickoffMs = Number(nextMatch?.startTimestamp) * 1000;
    if (!(now >= kickoffMs && now < kickoffMs + LATE_MATCH_LIMIT_MS)) return false;
    return !(lastFinishedMatch && isSameMatch(lastFinishedMatch, nextMatch)
        && now - Number(lastFinishedMatch.finalizedAt) >= FINISH_SETTLE_MS);
};

/**
 * Takes over the fetched matches. An answer that is empty or partly broken and
 * lacks a match still to come cannot be trusted, so it throws and the last good
 * matches stay.
 */
const applyMatchFetchSuccess = (cache, events, {
    brokenCount = 0,
    now = Date.now(),
    referenceDate = new Date(now)
} = {}) => {
    const listedIds = new Set(asArray(events).map(({ id }) => String(id)));
    const isMissing = [cache.nextMatch, ...asArray(cache.next3Matches)]
        .some((match) => isStillToCome(match, now) && !listedIds.has(String(match.id)));
    if (isMissing && (listedIds.size === 0 || brokenCount > 0)) {
        throw new Error('A match still to come is missing from a broken answer');
    }
    const isPlaying = cache.nextMatch && !listedIds.has(String(cache.nextMatch.id)) && isStillPlayed(cache, now);
    const normalizedEvents = sortMatchesChronologically([...(isPlaying ? [cache.nextMatch] : []), ...asArray(events)]).filter(isStillScheduled);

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
