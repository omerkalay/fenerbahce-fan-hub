const { db } = require('../config');
const { ESPN_COMPETITIONS } = require('../constants/espnCompetitions');
const { isSameMatch } = require('../utils/matchIdentity');
const { getRegulationScore, wentToExtraTime } = require('../utils/regulationScore');
const { PREDICTIONS_ROOT } = require('../utils/scorePredictions');
const { XI_ROOT } = require('../utils/xiPredictions');
const { extractLineupsFromSummary } = require('./espn');
const { fetchEspnJson } = require('./opponentAnalysis');
const { scoreMatchPredictions } = require('./predictions');
const { fenerbahceStartersFromLineups, scoreXiPredictions } = require('./xiPredictions');

const HOUR_MS = 60 * 60 * 1000;
/** Until then the live scheduler still looks for the result itself. */
const LIVE_SEARCH_MS = 5 * HOUR_MS;
const RESULT_SEARCH_MS = 7 * 24 * HOUR_MS;

const teamsOf = (event) => {
    const competitors = event?.competitions?.[0]?.competitors || [];
    return Object.fromEntries(['home', 'away'].map((side) => [side, competitors.find((team) => team.homeAway === side)]));
};

/** The finished match of these predictions on ESPN, whichever competition it belongs to. */
const findFinishedMatch = async (meta, fetchImpl) => {
    const names = meta.fenerbahceIsHome === false ? [meta.opponentName, 'Fenerbahçe'] : ['Fenerbahçe', meta.opponentName];
    const scheduled = { startTimestamp: meta.kickoffAt, homeTeam: { name: names[0] }, awayTeam: { name: names[1] } };
    const day = new Date(meta.kickoffAt).toISOString().slice(0, 10).replace(/-/g, '');
    for (const { slug } of ESPN_COMPETITIONS) {
        const board = await fetchEspnJson(`${slug}/scoreboard?dates=${day}`, fetchImpl).catch(() => null);
        const event = (board?.events || []).find((candidate) => {
            const { home, away } = teamsOf(candidate);
            return isSameMatch({
                date: candidate.date, homeTeam: { name: home?.team?.displayName }, awayTeam: { name: away?.team?.displayName }
            }, scheduled);
        });
        if (event) return event.status?.type?.completed === true ? { event, slug } : null;
    }
    return null;
};

/**
 * Scores the league and European matches whose end was missed live because
 * ESPN stayed silent all evening. Cup matches have scoreMissedCupPredictions.
 * No push goes out: it is early in the morning by then.
 */
const scoreMissedEspnPredictions = async ({ database = db, fetchImpl, now = Date.now() } = {}) => {
    const read = async (path) => (await database.ref(path).once('value')).val() || {};
    const [scores, lineups] = await Promise.all([`${PREDICTIONS_ROOT}/matches`, `${XI_ROOT}/matches`].map(read));
    let scored = 0;
    for (const matchId of new Set([...Object.keys(scores), ...Object.keys(lineups)])) {
        const open = [scores[matchId], lineups[matchId]].filter((match) => match?.meta && !match.result);
        const kickoffAt = Number(open[0]?.meta.kickoffAt);
        if (!(now - kickoffAt > LIVE_SEARCH_MS && now - kickoffAt < RESULT_SEARCH_MS)) continue;
        const { meta } = open[0];
        const found = await findFinishedMatch(meta, fetchImpl);
        if (!found) continue;
        const { event, slug } = found;
        const { home, away } = teamsOf(event);
        const side = meta.fenerbahceIsHome === false ? 'away' : 'home';
        const other = side === 'home' ? 'away' : 'home';
        const summary = await fetchEspnJson(`${slug}/summary?event=${event.id}`, fetchImpl).catch(() => null);
        const regulation = getRegulationScore({
            status: event.status, home, away,
            summaryCompetitors: summary?.header?.competitions?.[0]?.competitors,
            details: event.competitions[0].details
        });
        const final = { home: home.score, away: away.score };
        const result = regulation && await scoreMatchPredictions({
            matchId,
            regulationScore: { fenerbahce: regulation[side], opponent: regulation[other] },
            extraTimeScore: wentToExtraTime(event.status) ? { fenerbahce: final[side], opponent: final[other] } : null,
            database,
            now
        });
        const starters = fenerbahceStartersFromLineups(
            extractLineupsFromSummary(summary, String(home.team?.id), String(away.team?.id)), side
        );
        const xiResult = starters && await scoreXiPredictions({ matchId, starters, database, now });
        if (result || xiResult) scored += 1;
    }
    return scored;
};

module.exports = { scoreMissedEspnPredictions };
