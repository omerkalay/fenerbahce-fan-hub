const { ESPN_COMPETITIONS } = require('../constants/espnCompetitions');

const FENERBAHCE_ESPN_ID = '436';
const RESULTS_ROOT = 'cache/fenerbahceResults';
// ESPN's results and scorers have gaps in the seasons before this one.
const FIRST_SEASON = 2016;
const MAX_MEETINGS = 10;
const FETCH_CONCURRENCY = 6;
const FRIENDLY_LEAGUE = 'club.friendly';

const toInteger = (value) => {
    const number = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(number) ? number : null;
};

const mapInBatches = async (items, task) => {
    const results = [];
    for (let index = 0; index < items.length; index += FETCH_CONCURRENCY) {
        results.push(...await Promise.all(items.slice(index, index + FETCH_CONCURRENCY).map(task)));
    }
    return results;
};

/** The season a date belongs to; the new one starts in July. */
const seasonStartYearOf = (dateMs) => {
    const date = new Date(dateMs);
    return date.getUTCMonth() >= 6 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
};

/** Reads a finished match from an ESPN schedule or head-to-head event. */
const toMeeting = (event, competition, league) => {
    const competitors = competition?.competitors || [];
    const fenerbahce = competitors.find((item) => String(item?.team?.id) === FENERBAHCE_ESPN_ID);
    const opponent = competitors.find((item) => String(item?.team?.id) !== FENERBAHCE_ESPN_ID);
    const scoreOf = (item) => toInteger(item?.score?.displayValue ?? item?.score);
    const fenerbahceScore = scoreOf(fenerbahce);
    const opponentScore = scoreOf(opponent);
    if (!event?.id || !event.date || fenerbahceScore == null || opponentScore == null) return null;

    const meeting = {
        id: String(event.id),
        date: event.date,
        league,
        opponentId: String(opponent.team.id),
        opponentName: String(opponent.team.displayName || ''),
        isHome: fenerbahce.homeAway === 'home',
        fenerbahceScore,
        opponentScore
    };
    const fenerbahceShootout = toInteger(fenerbahce.score?.shootoutScore);
    const opponentShootout = toInteger(opponent.score?.shootoutScore);
    if (fenerbahceShootout != null && opponentShootout != null) {
        meeting.shootout = { fenerbahce: fenerbahceShootout, opponent: opponentShootout };
    }
    return meeting;
};

/** Our matches of one season in one competition; an answer without a list is a failed one, not an empty season. */
const fetchSeasonEvents = async (league, seasonStartYear, fetchJson) => {
    const schedule = await fetchJson(`${league}/teams/${FENERBAHCE_ESPN_ID}/schedule?season=${seasonStartYear}`);
    if (!Array.isArray(schedule?.events)) throw new Error(`ESPN sent no match list for ${league} ${seasonStartYear}`);
    return schedule.events;
};

const fetchSeasonResults = async (seasonStartYear, fetchJson) => {
    const seasons = await mapInBatches(ESPN_COMPETITIONS, async ({ slug: league }) => {
        return (await fetchSeasonEvents(league, seasonStartYear, fetchJson))
            .filter((event) => event?.competitions?.[0]?.status?.type?.completed === true)
            .map((event) => toMeeting(event, event.competitions[0], league))
            .filter(Boolean);
    });
    return seasons.flat();
};

/**
 * Every official result since FIRST_SEASON. Finished seasons never change, so
 * each one is read from ESPN once and kept; only the running season is read again.
 */
const loadResults = async ({ currentSeason, database, fetchJson }) => {
    const stored = (await database.ref(RESULTS_ROOT).once('value')).val() || {};
    const results = [];
    for (let season = FIRST_SEASON; season <= currentSeason; season += 1) {
        const saved = stored[season]?.matches;
        if (saved) {
            // v2.41 could store friendlies here as well.
            results.push(...Object.values(saved).filter((meeting) => meeting.league !== FRIENDLY_LEAGUE));
            continue;
        }
        const matches = await fetchSeasonResults(season, fetchJson);
        results.push(...matches);
        if (season < currentSeason && matches.length > 0) {
            await database.ref(`${RESULTS_ROOT}/${season}`).set({ matches });
        }
    }
    return results;
};

/** The goals of a match, or null when they do not add up to its score. */
const readGoals = (summary, meeting) => {
    const goals = (summary?.header?.competitions?.[0]?.details || [])
        .filter((detail) => detail?.scoringPlay && !detail.shootout)
        .map((detail) => ({
            isGoal: true,
            // ESPN lists an own goal under the team it counts for.
            team: String(detail.team?.id || ''),
            player: String(detail.participants?.[0]?.athlete?.displayName || ''),
            clock: String(detail.clock?.displayValue || ''),
            isPenalty: detail.penaltyKick === true,
            isOwnGoal: detail.ownGoal === true
        }));
    const countFor = (teamId) => goals.filter((goal) => goal.team === teamId).length;
    const isComplete = goals.every((goal) => goal.player)
        && countFor(FENERBAHCE_ESPN_ID) === meeting.fenerbahceScore
        && countFor(meeting.opponentId) === meeting.opponentScore;
    return isComplete ? goals : null;
};

/** ESPN's own head-to-head list is the only place that has friendlies. */
const readFriendlies = (summary) => (Array.isArray(summary?.seasonseries) ? summary.seasonseries : [])
    .filter((series) => series?.type === 'head-to-head')
    .flatMap((series) => series.events || [])
    .filter((event) => event?.statusType?.completed && /friendl/i.test(event.competitionName || ''))
    .map((event) => toMeeting(event, event, FRIENDLY_LEAGUE))
    .filter(Boolean)
    .map((meeting) => ({ ...meeting, isFriendly: true }));

/**
 * Past matches against one opponent: the overall record in official matches
 * and the latest meetings with their scorers. Goals found earlier are reused.
 */
const buildPastMeetings = async ({ opponentId, summary, kickoffMs, knownMeetings = [], database, fetchJson }) => {
    const results = await loadResults({ currentSeason: seasonStartYearOf(kickoffMs), database, fetchJson });
    const official = results.filter((meeting) => meeting.opponentId === opponentId);
    const friendlies = readFriendlies(summary).filter((meeting) => meeting.opponentId === opponentId);
    const latest = [...official, ...friendlies]
        .filter((meeting) => new Date(meeting.date).getTime() < kickoffMs)
        .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime())
        .slice(0, MAX_MEETINGS);

    const knownGoals = new Map(knownMeetings.filter((meeting) => meeting?.goals).map((meeting) => [meeting.id, meeting.goals]));
    const matches = await mapInBatches(latest, async (meeting) => {
        if (meeting.fenerbahceScore + meeting.opponentScore === 0) return meeting;
        let goals = knownGoals.get(meeting.id) || null;
        if (!goals) {
            try {
                goals = readGoals(await fetchJson(`${meeting.league}/summary?event=${encodeURIComponent(meeting.id)}`), meeting);
            } catch (error) {
                console.warn(`Scorers of past match ${meeting.id} failed:`, error?.message || error);
            }
        }
        return goals ? { ...meeting, goals } : meeting;
    });

    const count = (isMatch) => official.filter(isMatch).length;
    return {
        sinceYear: FIRST_SEASON,
        record: {
            played: official.length,
            won: count((meeting) => meeting.fenerbahceScore > meeting.opponentScore),
            drawn: count((meeting) => meeting.fenerbahceScore === meeting.opponentScore),
            lost: count((meeting) => meeting.fenerbahceScore < meeting.opponentScore)
        },
        matches
    };
};

module.exports = { RESULTS_ROOT, FIRST_SEASON, fetchSeasonEvents, loadResults, mapInBatches, readGoals, toMeeting, buildPastMeetings };
