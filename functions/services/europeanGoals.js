const { db } = require('../config');
const { extractShotsFromSummary } = require('./espn-shots');
const { fetchEspnJson } = require('./opponentAnalysis');
const { loadResults } = require('./pastMeetings');
const { getSeasonStartYear } = require('../utils/seasonState');

const EUROPEAN_GOALS_PATH = 'cache/europeanGoals';
const FENERBAHCE_ESPN_ID = '436';

const readGoals = (summary) => (extractShotsFromSummary(summary, { withGoalDetails: true }) || [])
    .filter((shot) => shot.result === 'goal')
    .map(({ team, result: _result, ...goal }) => ({ ...goal, isOwn: team === FENERBAHCE_ESPN_ID }));

/**
 * Caches where the goals of this season's European matches were scored from.
 * A match is read once; one whose goals are still missing is asked for again.
 */
const refreshEuropeanGoals = async ({ seasonStartYear, database = db, fetchJson = fetchEspnJson, now = Date.now() }) => {
    const ref = database.ref(EUROPEAN_GOALS_PATH);
    const known = (await ref.once('value')).val();
    const knownMatches = new Map((known?.seasonStartYear === seasonStartYear ? known.matches || [] : [])
        .map((match) => [match.id, match]));
    const results = (await loadResults({ currentSeason: seasonStartYear, database, fetchJson }))
        .filter((match) => match.league.startsWith('uefa.') && getSeasonStartYear(new Date(match.date)) === seasonStartYear)
        .sort((left, right) => new Date(left.date).getTime() - new Date(right.date).getTime());

    const matches = [];
    for (const { shootout: _shootout, ...match } of results) {
        const total = match.fenerbahceScore + match.opponentScore;
        let goals = knownMatches.get(match.id)?.goals || [];
        if (goals.length < total) {
            try {
                goals = readGoals(await fetchJson(`${match.league}/summary?event=${encodeURIComponent(match.id)}`));
            } catch (error) {
                console.warn(`Goals of European match ${match.id} failed:`, error?.message || error);
            }
        }
        matches.push({ ...match, goals });
    }
    await ref.set({ seasonStartYear, updatedAt: now, matches });
    return matches;
};

module.exports = { EUROPEAN_GOALS_PATH, refreshEuropeanGoals };
