const { db } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');
const { FIRST_SEASON, loadResults, readGoals } = require('./pastMeetings');
const { mapInBatches } = require('../utils/mapInBatches');

/** Every club we have met with our record against it. */
const OPPONENTS_PATH = 'cache/opponents';
/** The matches themselves by club, so opening one club downloads only its own. */
const OPPONENT_MATCHES_ROOT = 'cache/opponentMatches';
/** The scorers of all seasons are gathered over a few mornings; later there is only the newest match. */
const MAX_SUMMARIES = 120;
const FETCH_CONCURRENCY = 6;
/** ESPN can still correct the goals of a match this new. */
const RECHECK_MS = 3 * 24 * 60 * 60 * 1000;

const emptyRecord = () => ({ won: 0, drawn: 0, lost: 0 });

const buildOpponents = (results) => {
    const clubs = new Map();
    for (const match of [...results].sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime())) {
        // The newest match comes first and gives the club its name.
        const club = clubs.get(match.opponentId) || { id: match.opponentId, name: match.opponentName, home: emptyRecord(), away: emptyRecord() };
        const margin = match.fenerbahceScore - match.opponentScore;
        club[match.isHome ? 'home' : 'away'][margin > 0 ? 'won' : margin < 0 ? 'lost' : 'drawn'] += 1;
        clubs.set(match.opponentId, club);
    }
    return [...clubs.values()];
};

/**
 * Counts our record against every club and keeps each match with its scorers.
 * A summary is read once; `goalsChecked` also marks the few whose goals do not add up.
 */
const refreshOpponentRecords = async ({ seasonStartYear, database = db, fetchJson = fetchEspnJson, now = Date.now() }) => {
    const [results, storedValue] = await Promise.all([
        loadResults({ currentSeason: seasonStartYear, database, fetchJson }),
        database.ref(OPPONENT_MATCHES_ROOT).once('value')
    ]);
    const stored = storedValue.val() || {};
    const updates = {};
    const wanted = [];
    for (const match of results) {
        const known = stored[match.opponentId]?.[match.id];
        const isSame = known && known.fenerbahceScore === match.fenerbahceScore && known.opponentScore === match.opponentScore;
        if (!isSame) updates[`${match.opponentId}/${match.id}`] = match;
        if (!isSame || !known.goalsChecked) wanted.push(match);
    }

    const newest = wanted.sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()).slice(0, MAX_SUMMARIES);
    await mapInBatches(newest, FETCH_CONCURRENCY, async (match) => {
        try {
            const goals = match.fenerbahceScore + match.opponentScore === 0
                ? []
                : readGoals(await fetchJson(`${match.league}/summary?event=${encodeURIComponent(match.id)}`), match);
            const isSettled = now - new Date(match.date).getTime() > RECHECK_MS;
            if (!goals && !isSettled) return;
            updates[`${match.opponentId}/${match.id}`] = { ...match, ...(goals?.length ? { goals } : {}), goalsChecked: true };
        } catch (error) {
            console.warn(`Scorers of match ${match.id} failed:`, error?.message || error);
        }
    });

    if (Object.keys(updates).length > 0) await database.ref(OPPONENT_MATCHES_ROOT).update(updates);
    const clubs = buildOpponents(results);
    if (clubs.length > 0) await database.ref(OPPONENTS_PATH).set({ sinceYear: FIRST_SEASON, updatedAt: now, clubs });
    return { clubs: clubs.length, withoutScorers: wanted.length - Object.values(updates).filter((match) => match.goalsChecked).length };
};

module.exports = { OPPONENTS_PATH, OPPONENT_MATCHES_ROOT, buildOpponents, refreshOpponentRecords };
