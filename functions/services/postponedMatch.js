const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { isSameMatch } = require('../utils/matchIdentity');
const { isUnplayedMatch } = require('../utils/matchPhase');
const { fetchEspnJson } = require('./opponentAnalysis');

// Reminders go out within a minute, so a slow answer must not hold them back.
const fetchQuickly = (url) => fetchWithTimeout(url, undefined, 5000);

const toIdentity = (event) => {
    const competitors = event?.competitions?.[0]?.competitors || [];
    const teamOf = (side) => ({ name: competitors.find((team) => team.homeAway === side)?.team?.displayName });
    return { date: event?.date, homeTeam: teamOf('home'), awayTeam: teamOf('away') };
};

/**
 * Whether ESPN lists the match as postponed or cancelled. The fixture is only
 * read at 06:00, so this catches a match called off later that day. A match
 * ESPN does not list, or a failed request, counts as still on.
 */
const isMatchCalledOff = async (match, fetchImpl = fetchQuickly) => {
    const day = new Date(Number(match?.startTimestamp) * 1000).toISOString().slice(0, 10).replace(/-/g, '');
    for (const league of getEspnLeaguesForMatch(match)) {
        try {
            const scoreboard = await fetchEspnJson(`${league}/scoreboard?dates=${day}`, fetchImpl);
            const event = (scoreboard?.events || []).find((candidate) => isSameMatch(toIdentity(candidate), match));
            if (event) return isUnplayedMatch(event.status?.type);
        } catch (error) {
            console.warn(`Postponement check failed for ${league}:`, error?.message || error);
        }
    }
    return false;
};

module.exports = { isMatchCalledOff };
