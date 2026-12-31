const { db } = require('../config');
const { fetchEspnSummaryForMatch, MATCH_SUMMARY_SCHEMA_VERSION } = require('../services/espn');
const { carryLineupRatings } = require('../utils/lineupRatings');
const { buildSeasonMeta, getSeasonStartYear, resolveLegacySeasonState } = require('../utils/seasonState');
const { isUnfinishedSummary } = require('../utils/finalMatchCache');
const { isSameMatch } = require('../utils/matchIdentity');
const { TURKEY_CUP_COVERAGE_START_YEAR, isDomesticCupMatch } = require('../utils/cupFixtures');
const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const {
    refreshUefaJourneyCache,
    readUefaJourneyCache,
    buildUefaSummary
} = require('../services/uefaJourney');

const UEFA_CACHE_MAX_AGE_MS = 36 * 60 * 60 * 1000;
const LINEUP_RECHECK_MS = 24 * 60 * 60 * 1000;
const FENERBAHCE_ESPN_ID = '436';
const uefaRefreshes = new Map();

async function handleNextMatch(req, res) {
    const snapshot = await db.ref('cache/nextMatch').once('value');
    const data = snapshot.val();
    if (!data) {
        return res.status(404).json({ error: 'No match data. Run /refresh first.' });
    }
    return res.json(data);
}

async function handleNext3Matches(req, res) {
    const snapshot = await db.ref('cache/next3Matches').once('value');
    const data = snapshot.val() || [];
    return res.json(data);
}

async function handleMatchStatus(req, res) {
    const [
        nextMatchSnapshot,
        next3MatchesSnapshot,
        seasonStateSnapshot,
        seasonSnapshot,
        matchFetchStatusSnapshot,
        lastUpdateSnapshot
    ] = await Promise.all([
        db.ref('cache/nextMatch').once('value'),
        db.ref('cache/next3Matches').once('value'),
        db.ref('cache/seasonState').once('value'),
        db.ref('cache/season').once('value'),
        db.ref('cache/matchFetchStatus').once('value'),
        db.ref('cache/lastUpdate').once('value')
    ]);
    const nextMatch = nextMatchSnapshot.val() || null;
    const next3MatchesValue = next3MatchesSnapshot.val();
    const next3Matches = Array.isArray(next3MatchesValue) ? next3MatchesValue : [];
    const referenceDate = new Date();
    const seasonState = seasonStateSnapshot.val() || resolveLegacySeasonState({
        nextMatch,
        nextMatches: next3Matches,
        referenceDate
    });

    return res.json({
        nextMatch,
        next3Matches,
        seasonState,
        season: seasonSnapshot.val() || buildSeasonMeta(referenceDate),
        matchFetchStatus: matchFetchStatusSnapshot.val() || null,
        lastUpdate: lastUpdateSnapshot.val() || null
    });
}

async function handleCupFixtures(req, res) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const seasonStartYear = Number(req.query?.seasonStartYear);
    if (!Number.isInteger(seasonStartYear) || seasonStartYear < 2000 || seasonStartYear > 2100) {
        return res.status(400).json({ error: 'Valid seasonStartYear required' });
    }

    if (seasonStartYear < TURKEY_CUP_COVERAGE_START_YEAR) {
        return res.json({
            source: 'SofaScore',
            seasonStartYear,
            lastUpdate: null,
            matches: []
        });
    }

    const snapshot = await db.ref(`cache/cupFixtures/${seasonStartYear}`).once('value');
    const payload = snapshot.val() || {};
    return res.json({
        source: 'SofaScore',
        seasonStartYear,
        lastUpdate: typeof payload.lastUpdate === 'number' ? payload.lastUpdate : null,
        matches: Array.isArray(payload.matches) ? payload.matches : []
    });
}

const refreshUefaJourneyOnce = (seasonStartYear) => {
    const key = String(seasonStartYear);
    if (!uefaRefreshes.has(key)) {
        const refresh = refreshUefaJourneyCache(seasonStartYear)
            .finally(() => uefaRefreshes.delete(key));
        uefaRefreshes.set(key, refresh);
    }
    return uefaRefreshes.get(key);
};

const createUefaJourneyHandler = ({
    readCache = readUefaJourneyCache,
    refreshCache = refreshUefaJourneyOnce,
    summarize = buildUefaSummary,
    now = () => Date.now()
} = {}) => async function uefaJourneyHandler(req, res) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const seasonStartYear = Number(req.query?.seasonStartYear);
    if (!Number.isInteger(seasonStartYear) || seasonStartYear < 2000 || seasonStartYear > 2100) {
        return res.status(400).json({ error: 'Valid seasonStartYear required' });
    }

    const summaryOnly = String(req.query?.summary || '').toLowerCase() === 'true';
    const requestTime = now();
    const currentSeasonStartYear = getSeasonStartYear(new Date(requestTime));
    if (seasonStartYear > currentSeasonStartYear + 1) {
        return res.status(400).json({ error: 'Valid seasonStartYear required' });
    }
    let cached = await readCache(seasonStartYear);
    const cacheAge = cached?.lastUpdate ? requestTime - Number(cached.lastUpdate) : Infinity;
    const shouldRefresh = !cached
        || (seasonStartYear === currentSeasonStartYear && cacheAge > UEFA_CACHE_MAX_AGE_MS);

    if (shouldRefresh) {
        try {
            cached = await refreshCache(seasonStartYear);
        } catch (error) {
            console.error(`UEFA journey refresh failed for ${seasonStartYear}:`, error.message);
            if (!cached) {
                return res.status(502).json({ error: 'UEFA journey data unavailable' });
            }
            cached = { ...cached, stale: true };
        }
    }

    if (summaryOnly) {
        return res.json(summarize(cached));
    }

    return res.json(cached);
};

const handleUefaJourney = createUefaJourneyHandler();

async function handleStandings(req, res) {
    const snapshot = await db.ref('cache/standings').once('value');
    const data = snapshot.val() || [];
    return res.json(data);
}

/** How long a cup match may go without a word from SofaScore. */
const CUP_SILENCE_MS = 15 * 60 * 1000;
const isCupRecordStale = (live, now) => (
    live.source === 'sofascore' && live.matchState !== 'post' && now - Number(live.lastUpdated) > CUP_SILENCE_MS
);

/**
 * A running match is read every minute from ESPN, and every three to five from
 * SofaScore. A few missed answers are normal and not worth a note.
 */
const OLD_SCORE_MS = 5 * 60 * 1000;
const OLD_CUP_SCORE_MS = 10 * 60 * 1000;

/** Says how old the score is once new ones stop coming; the half-time pause of a cup match is not a gap. */
const markOldScore = (live, now) => {
    const age = now - Number(live.lastUpdated);
    const isCup = live.source === 'sofascore';
    const isExpected = live.matchState !== 'in' || (isCup && live.displayClock === 'HT');
    return !isExpected && age > (isCup ? OLD_CUP_SCORE_MS : OLD_SCORE_MS) ? { ...live, scoreAgeMs: age } : live;
};

/** The live scheduler has nowhere to read these matches from, such as friendlies. */
const hasNoLiveSource = (match) => getEspnLeaguesForMatch(match).length === 0 && !isDomesticCupMatch(match);

const createLiveMatchHandler = ({
    database = db,
    sameMatch = isSameMatch,
    unsupportedMatch = hasNoLiveSource,
    now = Date.now
} = {}) => async function liveMatchHandler(req, res) {
    try {
        const currentMatchSnapshot = await database.ref('cache/nextMatch').once('value');
        const currentMatch = currentMatchSnapshot.val();
        if (!currentMatch) {
            return res.json({ matchState: 'no-match' });
        }

        if (unsupportedMatch(currentMatch)) {
            return res.json({ matchState: 'unsupported' });
        }

        const [liveSnapshot, lastFinishedSnapshot] = await Promise.all([
            database.ref('cache/liveMatch').once('value'),
            database.ref('cache/lastFinishedMatch').once('value')
        ]);
        const liveData = liveSnapshot.val();

        if (liveData && !isCupRecordStale(liveData, now()) && sameMatch(liveData, currentMatch)) {
            return res.json(markOldScore(liveData, now()));
        }

        const lastFinished = lastFinishedSnapshot.val();
        if (lastFinished && sameMatch(lastFinished, currentMatch)) {
            return res.json(lastFinished);
        }

        // SofaScore gives nothing for this cup match, so the card stops promising a score.
        const isCupSilent = isDomesticCupMatch(currentMatch) && (!liveData || isCupRecordStale(liveData, now()))
            && now() >= Number(currentMatch.startTimestamp) * 1000 + CUP_SILENCE_MS;
        return res.json({ matchState: isCupSilent ? 'unsupported' : 'no-match' });
    } catch (error) {
        console.error('Live match error:', error);
        return res.status(500).json({ error: 'Failed to fetch live match' });
    }
};

const handleLiveMatch = createLiveMatchHandler();

function teamLineupHasDetailedSlots(teamLineup) {
    return Array.isArray(teamLineup?.starters) && teamLineup.starters.some((player) =>
        Number.isFinite(Number(player?.formationPlace))
        || (typeof player?.positionCode === 'string' && player.positionCode.trim().length > 0)
    );
}

function lineupsNeedRefresh(lineups) {
    if (!lineups) return true;
    return !teamLineupHasDetailedSlots(lineups.home) || !teamLineupHasDetailedSlots(lineups.away);
}

const createMatchSummaryHandler = ({
    database = db,
    fetchSummary = fetchEspnSummaryForMatch
} = {}) => async function matchSummaryHandler(req, res, matchId) {
    if (!matchId) {
        return res.status(400).json({ error: 'Match ID required' });
    }
    if (!/^\d{1,20}$/.test(String(matchId))) {
        return res.status(400).json({ error: 'Invalid match ID' });
    }

    const normalizedMatchId = String(matchId);

    try {
        const snapshot = await database.ref(`cache/matchSummaries/${normalizedMatchId}`).once('value');
        const cachedSummary = snapshot.val();
        if (cachedSummary && !isUnfinishedSummary(cachedSummary)) {
            // Some old matches have no detailed lineup on ESPN; don't ask on every view.
            const lineupsCheckedRecently = Date.now() - Number(cachedSummary.lineupsCheckedAt || 0) < LINEUP_RECHECK_MS;
            const shouldRefreshLineups = lineupsNeedRefresh(cachedSummary.lineups) && !lineupsCheckedRecently;
            const shouldRefreshSummarySchema = Number(cachedSummary.schemaVersion || 0) < MATCH_SUMMARY_SCHEMA_VERSION;

            // Lazy enrichment: backfill stale lineups and normalized event/stat payloads.
            if (shouldRefreshLineups || shouldRefreshSummarySchema) {
                try {
                    const enriched = await fetchSummary(normalizedMatchId);
                    if (enriched) {
                        const updates = {
                            updatedAt: enriched.updatedAt || Date.now(),
                            lineupsCheckedAt: Date.now()
                        };

                        if (shouldRefreshLineups && enriched.lineups) {
                            updates.lineups = carryLineupRatings(cachedSummary.lineups, enriched.lineups);
                        }

                        if (shouldRefreshSummarySchema) {
                            updates.schemaVersion = MATCH_SUMMARY_SCHEMA_VERSION;
                            updates.events = Array.isArray(enriched.events) ? enriched.events : [];
                            updates.stats = Array.isArray(enriched.stats) ? enriched.stats : [];
                            updates.shots = enriched.shots || null;
                            updates.leaders = enriched.leaders || null;
                            updates.shootout = enriched.shootout || null;
                        }

                        Object.assign(cachedSummary, updates);
                        await database.ref(`cache/matchSummaries/${normalizedMatchId}`).update(updates);
                    }
                } catch (enrichErr) {
                    console.warn(`Match summary enrichment skipped for ${normalizedMatchId}:`, enrichErr.message);
                }
            }
            return res.json(cachedSummary);
        }

        const fetchedSummary = await fetchSummary(normalizedMatchId);
        if (!fetchedSummary) {
            return res.status(404).json({ error: 'Match summary not found' });
        }

        // Only our own finished matches are worth keeping in the cache.
        const isFenerbahceMatch = [fetchedSummary.homeTeam, fetchedSummary.awayTeam]
            .some((team) => String(team?.id) === FENERBAHCE_ESPN_ID);
        if (isFenerbahceMatch && !isUnfinishedSummary(fetchedSummary)) {
            await database.ref(`cache/matchSummaries/${normalizedMatchId}`).set(fetchedSummary);
        }
        return res.json(fetchedSummary);
    } catch (error) {
        console.error('Match summary error:', error);
        return res.status(500).json({ error: 'Failed to fetch match summary' });
    }
};

const handleMatchSummary = createMatchSummaryHandler();

module.exports = {
    handleNextMatch,
    handleNext3Matches,
    handleMatchStatus,
    handleCupFixtures,
    handleUefaJourney,
    createUefaJourneyHandler,
    handleLiveMatch,
    createLiveMatchHandler,
    createMatchSummaryHandler,
    handleMatchSummary,
    handleStandings
};
