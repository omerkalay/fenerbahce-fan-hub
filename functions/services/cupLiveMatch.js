const { db } = require('../config');
const { buildFinalMatchCachePlan } = require('../utils/finalMatchCache');
const {
    AFTER_SHOOTOUT, HALFTIME, addListedGoals, buildCupEvents, getCupClock, getCupPeriod, getCupRegulationScore, getCupStatusDetail,
    getCupTeam, isLowerScore, isShootoutResult, readCupDetail, readCupIncidents, readCupShootout, toFixtureScores, wentToExtraTime
} = require('../utils/cupLive');
const { getSeasonStartYearForTimestamp, isSuperCupMatch } = require('../utils/cupFixtures');
const { CUP_MATCH_REQUESTS, hasSpareQuota } = require('../utils/requestQuota');
const { isShootoutOver } = require('../utils/shootout');
const { EARLIEST_FINISH_MS } = require('../utils/liveClaims');
const { LIVE_ALERTS_ROOT, publishLiveAlerts } = require('./liveAlerts');
const { publishMatchPredictor, withdrawMatchPredictor } = require('./matchPredictor');
const { publishPredictionResults } = require('./predictionResults');
const { scoreCupPredictions } = require('./predictions');
const { fetchMatchDetail, fetchMatchIncidents, flushSofascoreHealth, getLatestQuota } = require('./sofascore');

const CUP_LIVE_STATE_PATH = 'ops/cupLive';
const MINUTE_MS = 60 * 1000;
// Runs start a few seconds early or late, so a wait ends just before its full minutes.
const SLACK_MS = 20 * 1000;
const POLL_MS = 3 * MINUTE_MS;
const SLOW_POLL_MS = 5 * MINUTE_MS;
const HALFTIME_POLL_MS = 10 * MINUTE_MS;
/** After this many runs without any answer SofaScore is asked less often, so an outage does not use up the match's share. */
const MAX_SILENT_RUNS = 3;
const SILENT_POLL_MS = 10 * MINUTE_MS;
/** Cards and substitutions come with the goals, or after this long. */
const INCIDENTS_MS = 15 * MINUTE_MS;
/** Every request counts against the monthly 500, so one match can never take more than this. */
const MAX_REQUESTS = 70;
/** Extra time and a shootout last almost an hour longer. The photos leave this many for every cup match. */
const MAX_REQUESTS_EXTRA_TIME = CUP_MATCH_REQUESTS;
/** The break before the shootout and the shootout itself. */
const SHOOTOUT_CODES = [34, 50];
/** How often a missing scorer is asked for before the score alone has to do. */
const MAX_MISSES = 3;
/** A level shootout with a named winner is an older copy of the kicks, so it gets longer than one without kicks. */
const MAX_WRONG_SHOOTOUTS = 6;
/** After this many answers that no other one repeated, the next is left more time. */
const MAX_DOUBTS = 5;
/** Left for the morning refreshes until the quota renews; below the second one the score is asked for less often. */
const STOP_RESERVE = { fixed: 10, perDay: 3 };
const SLOW_RESERVE = { fixed: 60, perDay: 6 };

const read = async (database, path) => (await database.ref(path).once('value')).val();
const isRunningOrOver = (current) => current?.matchState === 'in' || current?.matchState === 'post';
const isWorthSaving = (quota) => quota?.remaining != null && quota?.resetSeconds != null;

/**
 * What an answer says that takes something back or ends the match. SofaScore
 * can briefly call a match over before extra time, so this needs a second answer.
 */
const readClaim = (detail, state) => {
    if (!detail) return null;
    const score = `${detail.score.home}-${detail.score.away}`;
    if (detail.matchState === 'post') {
        const { shootout, winner } = detail;
        return ['post', detail.code, score, ...(shootout ? [`${shootout.home}-${shootout.away}`] : []), ...(winner ? [winner] : [])].join(' ');
    }
    if (detail.matchState !== 'in') return null;
    if (state.matchState === 'post') return 'resumed';
    return isLowerScore(detail.score, state.score) ? score : null;
};

/** The first quota answer of a run is not in yet, so the saved one speaks. */
const readQuota = async (database) => getLatestQuota() || await read(database, 'ops/health/sofascore/quota');

const isBelow = (quota, reserve, now) => {
    if (!isWorthSaving(quota)) return false;
    const renewsAt = (Number(quota.updatedAt) || now) + Number(quota.resetSeconds) * 1000;
    return now < renewsAt && !hasSpareQuota(quota, now, reserve);
};

/** Writes the result into the fixture list right away instead of the next morning. */
const saveFixtureResult = async (database, match, event, score, shootout = null) => {
    const path = `cache/cupFixtures/${getSeasonStartYearForTimestamp(match.startTimestamp)}/matches`;
    const [index] = Object.entries(await read(database, path) || {})
        .find(([, fixture]) => String(fixture?.id) === String(match.id)) || [];
    if (index === undefined) return;
    const { homeScore, awayScore } = toFixtureScores(event, score);
    await database.ref(`${path}/${index}`).update({
        status: event.status,
        // The kicks can come from the list of incidents alone.
        homeScore: { ...homeScore, ...(shootout ? { penalties: shootout.home } : {}) },
        awayScore: { ...awayScore, ...(shootout ? { penalties: shootout.away } : {}) },
        winnerCode: shootout ? (shootout.home > shootout.away ? 1 : 2) : event.winnerCode ?? null
    });
};

/** Puts the points of the score predictions into the tables, tells the fans and shows the best predictor. */
const settleCupPredictions = async ({ match, event, incidents, score, shootout, winner, database, now }) => {
    const result = await scoreCupPredictions({ match, event, incidents, score, shootout, winner, database, now });
    if (result?.correctedAt === now) await withdrawMatchPredictor({ matchId: match.id, database });
    await publishPredictionResults({ matchId: match.id, database, now });
    await publishMatchPredictor({ matchId: match.id, database, now });
};

/**
 * Keeps `cache/liveMatch` up to date during a Türkiye Kupası or Süper Kupa
 * match. It is called every minute but asks SofaScore only every few minutes;
 * in between only the match minute moves on. Returns a word for the health record.
 */
const updateCupLiveMatch = async ({
    match,
    existingFinal = null,
    database = db,
    fetchDetail = fetchMatchDetail,
    fetchIncidents = fetchMatchIncidents,
    publishAlerts = publishLiveAlerts,
    saveHealth = flushSofascoreHealth,
    settlePredictions = settleCupPredictions,
    now = Date.now()
}) => {
    const matchId = String(match.id);
    const analysis = await read(database, 'cache/opponentAnalysis');
    const opponentEspnId = String(analysis?.matchId) === matchId ? analysis?.opponent?.id : null;
    const teams = { home: getCupTeam(match.homeTeam, opponentEspnId), away: getCupTeam(match.awayTeam, opponentEspnId) };
    const announce = async (snapshot) => {
        try {
            await publishAlerts({
                matchId,
                snapshot: {
                    homeId: teams.home.id,
                    awayId: teams.away.id,
                    homeCrestId: match.homeTeam?.id,
                    awayCrestId: match.awayTeam?.id,
                    homeName: teams.home.name,
                    awayName: teams.away.name,
                    ...snapshot
                },
                now
            });
        } catch (error) {
            console.error('Cup live alerts failed:', error?.code || error?.message || error);
        }
    };

    if (now < Number(match.startTimestamp) * 1000) {
        // Without this start an early goal would only be taken as the first known score.
        await announce({ matchState: 'pre', statusName: '', period: 0, homeScore: 0, awayScore: 0, events: [] });
        return 'cup-waiting';
    }

    const saved = await read(database, CUP_LIVE_STATE_PATH);
    // A postponed match comes back under the same id with a new kickoff.
    const isSameFixture = String(saved?.matchId) === matchId && Number(saved.startTimestamp) === Number(match.startTimestamp);
    const state = isSameFixture ? saved : { matchId, startTimestamp: match.startTimestamp, requests: 0 };
    if (state.done) return 'cup-done';

    const liveRef = database.ref('cache/liveMatch');
    const stateRef = database.ref(CUP_LIVE_STATE_PATH);
    if (now < Number(state.nextAt || 0) - SLACK_MS) {
        const clock = getCupClock(state, now);
        // Without news the minute stands still, so an old score does not look current.
        if (state.matchState === 'in' && clock && !state.silentRuns) await liveRef.update({ displayClock: clock });
        return 'cup-waiting';
    }

    const quota = await readQuota(database);
    if (state.requests >= (state.hasExtraTime ? MAX_REQUESTS_EXTRA_TIME : MAX_REQUESTS) || isBelow(quota, STOP_RESERVE, now)) {
        await stateRef.set({ ...state, done: true });
        await liveRef.remove();
        console.warn(`Cup live score stopped after ${state.requests} requests`);
        return 'cup-quota';
    }

    let requests = Number(state.requests) || 0;
    const ask = async (request) => {
        requests += 1;
        try {
            return await request(match.id);
        } catch (error) {
            console.error('Cup live request failed:', error?.message || error);
            return null;
        }
    };
    const pollMs = isBelow(quota, SLOW_RESERVE, now) ? SLOW_POLL_MS : POLL_MS;
    // Saved before asking, so that a run cut short cannot repeat its requests every minute.
    await stateRef.set({ ...state, requests: requests + 1, nextAt: now + pollMs });

    const storeHealth = () => saveHealth(database)
        .catch((error) => console.error('SofaScore health update failed:', error?.code || 'unknown'));
    const event = await ask(fetchDetail);
    // The Süper Kupa always has a winner on the night.
    const needsWinner = isSuperCupMatch(match);
    const detail = readCupDetail(event, state.score, Boolean(state.isPlayOver), needsWinner);
    const claim = readClaim(detail, state);
    const isLevelFinish = detail?.matchState === 'post' && detail.code !== AFTER_SHOOTOUT && !detail.shootout
        && detail.score.home === detail.score.away;
    // No match is over this soon, however often SofaScore says so.
    const isTooEarly = detail?.matchState === 'post' && now < Number(match.startTimestamp) * 1000 + EARLIEST_FINISH_MS;
    if (isTooEarly) {
        await storeHealth();
        await stateRef.set({ ...state, requests, silentRuns: 0, nextAt: now + pollMs });
        return 'cup-confirming';
    }
    // A level finish is then only the break before extra time.
    if (claim && (state.claim !== claim || (isLevelFinish && needsWinner))) {
        const doubts = (Number(state.doubts) || 0) + 1;
        const waitMs = doubts > MAX_DOUBTS ? SILENT_POLL_MS : isLevelFinish ? pollMs : MINUTE_MS;
        await storeHealth();
        await stateRef.set({ ...state, requests, silentRuns: 0, claim, doubts, nextAt: now + waitMs });
        return 'cup-confirming';
    }
    let current = detail;
    const scoreKey = current && `${current.score.home}-${current.score.away}`;
    const needsIncidents = !current || (current.matchState !== 'pre' && current.matchState !== 'off' && (
        scoreKey !== state.scoreKey
        || SHOOTOUT_CODES.includes(current.code)
        || current.redCards > (Number(state.redCards) || 0)
        || current.matchState === 'post'
        || (current.code === HALFTIME && state.code !== HALFTIME)
        || now - (Number(state.incidentsAt) || 0) >= INCIDENTS_MS
    ));
    const incidents = needsIncidents ? await ask(fetchIncidents) : null;
    current ??= readCupIncidents(incidents);
    // A started match cannot go back to before kickoff, and the incidents alone cannot take a goal back.
    if ((state.matchState === 'in' || state.matchState === 'post') && current?.matchState === 'pre') current = null;
    if (!detail && current && isLowerScore(current.score, state.score)) current = null;
    // Nor can they reopen a match that is over.
    if (!detail && state.matchState === 'post') current = null;
    await storeHealth();

    if (!current) {
        const silentRuns = (Number(state.silentRuns) || 0) + 1;
        await stateRef.set({ ...state, requests, silentRuns, nextAt: now + (silentRuns >= MAX_SILENT_RUNS ? SILENT_POLL_MS : pollMs) });
        return 'cup-no-answer';
    }
    const hasIncidents = Array.isArray(incidents?.incidents);
    if (detail && hasIncidents && [...SHOOTOUT_CODES, AFTER_SHOOTOUT].includes(current.code)) {
        current = { ...current, score: addListedGoals(current.score, incidents, needsWinner) };
    }
    let shootout = hasIncidents ? readCupShootout(current.shootout, incidents) : current.shootout;
    if (current.matchState === 'post' && current.code === AFTER_SHOOTOUT && !current.shootout
        && !(isShootoutOver(shootout?.kicks) && isShootoutResult(shootout, current.winner))) {
        // Kicks are missing from the list, so counting them could name the wrong winner.
        const shootoutMisses = (Number(state.shootoutMisses) || 0) + 1;
        const isUnclear = current.isWrongShootout && !current.winner;
        if (isUnclear || shootoutMisses < (current.isWrongShootout ? MAX_WRONG_SHOOTOUTS : MAX_MISSES)) {
            const waitMs = shootoutMisses > MAX_WRONG_SHOOTOUTS ? SILENT_POLL_MS : pollMs;
            await stateRef.set({ ...state, requests, silentRuns: 0, claim, shootoutMisses, nextAt: now + waitMs });
            return 'cup-confirming';
        }
        shootout = null;
    }
    const nextState = {
        ...state,
        requests,
        silentRuns: 0,
        matchState: current.matchState,
        code: current.code,
        periodStartedAt: current.periodStartedAt,
        hasExtraTime: Boolean(state.hasExtraTime) || wentToExtraTime(current.code),
        score: isRunningOrOver(current) ? current.score : null,
        // From the break before the shootout on there are no more goals.
        isPlayOver: detail ? [...SHOOTOUT_CODES, AFTER_SHOOTOUT].includes(detail.code) : Boolean(state.isPlayOver),
        claim: current.matchState === 'post' ? claim : null,
        doubts: 0,
        nextAt: now + (current.code === HALFTIME && state.code !== HALFTIME ? HALFTIME_POLL_MS : pollMs)
    };
    if (current.matchState === 'off') {
        await stateRef.set({ ...nextState, done: true });
        await liveRef.remove();
        // A refresh during the next hours would otherwise take it for a match being played.
        const nextRef = database.ref('cache/nextMatch');
        if (String((await nextRef.once('value')).val()?.id) === matchId) await nextRef.update({ status: event.status });
        // The match starts over on its new date, also for the alerts.
        await database.ref(`${LIVE_ALERTS_ROOT}/${matchId}`).remove();
        return 'not-played';
    }

    const previous = await liveRef.once('value').then((snapshot) => snapshot.val());
    const known = String(previous?.matchId) === matchId ? previous : null;
    const events = hasIncidents ? buildCupEvents(incidents, { home: teams.home.id, away: teams.away.id }) : known?.events || [];
    if (!hasIncidents && shootout) shootout = { ...known?.shootout, ...shootout };
    const goalCount = events.filter((event) => event.isGoal).length;
    // A new goal can be in the score before its scorer is known.
    const isComplete = goalCount === current.score.home + current.score.away;
    const misses = isComplete ? 0 : (Number(state.misses) || 0) + 1;
    const lineups = (await read(database, `cache/matchLineups/${matchId}`))?.lineups || null;
    const liveData = {
        source: 'sofascore',
        matchState: current.matchState,
        matchId,
        startTimestamp: match.startTimestamp,
        displayClock: current.matchState === 'in' ? getCupClock(current, now) : '',
        period: getCupPeriod(current.code),
        statusDetail: getCupStatusDetail(current.code),
        homeTeam: { ...teams.home, score: String(current.score.home) },
        awayTeam: { ...teams.away, score: String(current.score.away) },
        shootout,
        events,
        stats: [],
        lineups,
        lastUpdated: now
    };

    if (claim === 'resumed') {
        // The match was not over after all, so its end is announced and archived anew.
        await database.ref('cache/lastFinishedMatch').remove();
        await database.ref(`${LIVE_ALERTS_ROOT}/${matchId}/phases/fulltime`).remove();
        await saveFixtureResult(database, match, event, current.score)
            .catch((error) => console.error('Cup fixture result failed:', error?.message || error));
    }

    await announce({
        matchState: current.matchState,
        statusName: current.code === HALFTIME ? 'STATUS_HALFTIME' : '',
        period: liveData.period,
        homeScore: current.score.home,
        awayScore: current.score.away,
        shootout,
        endedOnPenalties: current.code === AFTER_SHOOTOUT,
        winner: current.winner || null,
        isPredictionPending: current.matchState === 'post' && !getCupRegulationScore({ event, incidents, score: current.score, needsWinner }),
        // Otherwise the push would name the scorer of the goal before.
        events: isComplete ? events : events.filter((event) => !event.isGoal)
    });

    if (current.matchState === 'post') {
        const plan = buildFinalMatchCachePlan({ liveData, existingFinal, now });
        await database.ref('cache/lastFinishedMatch').set(plan.finalPayload);
        await liveRef.set(plan.livePayload);
        if (event) {
            await saveFixtureResult(database, match, event, current.score, shootout)
                .catch((error) => console.error('Cup fixture result failed:', error?.message || error));
        }
        await settlePredictions({ match, event, incidents, score: current.score, shootout, winner: current.winner || null, database, now })
            .catch((error) => console.error('Cup prediction scoring failed:', error?.message || error));
        // One more look: the last goal's scorer can come after the whistle.
        nextState.done = state.matchState === 'post';
    } else {
        await liveRef.set(liveData);
    }
    await stateRef.set({
        ...nextState,
        misses,
        ...(hasIncidents ? { incidentsAt: now, redCards: current.redCards || 0 } : {}),
        ...(hasIncidents && (isComplete || misses >= MAX_MISSES) ? { misses: 0, scoreKey: `${current.score.home}-${current.score.away}` } : {})
    });
    return 'cup-live';
};

module.exports = { CUP_LIVE_STATE_PATH, MAX_REQUESTS, MAX_REQUESTS_EXTRA_TIME, updateCupLiveMatch };
