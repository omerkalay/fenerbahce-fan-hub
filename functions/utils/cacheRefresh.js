const { buildSeasonMeta, resolveSeasonState } = require('./seasonState');
const { sortMatchesChronologically } = require('./cupFixtures');

const asArray = (value) => (Array.isArray(value) ? value : []);

// SofaScore keeps a postponed or cancelled match in the list with its old date.
const isStillScheduled = (match) => !/^(postponed|cancell?ed)$/i.test(String(match?.status?.type || ''));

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

const applyMatchFetchSuccess = (cache, events, {
    now = Date.now(),
    referenceDate = new Date(now)
} = {}) => {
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
    createRefreshCache,
    applyMatchFetchSuccess,
    applyMatchFetchFailure
};
