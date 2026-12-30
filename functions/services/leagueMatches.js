const { db } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');

const LEAGUE_MATCHES_PATH = 'cache/leagueMatches';
const LEAGUE = 'tur.1';
const PARALLEL_REQUESTS = 6;
const VERSION = 2;
const RESULTS = { 'Penalty - Scored': true, 'Penalty - Missed': false };
const STAT_NAMES = {
    shots: 'totalShots',
    shotsOnTarget: 'shotsOnTarget',
    possession: 'possessionPct',
    corners: 'wonCorners',
    passes: 'totalPasses',
    accuratePasses: 'accuratePasses'
};

const readMatch = (event) => {
    const competition = event?.competitions?.[0];
    const sideOf = (homeAway) => {
        const side = competition?.competitors?.find((team) => team?.homeAway === homeAway);
        return { id: String(side?.team?.id || ''), name: String(side?.team?.displayName || ''), score: Number(side?.score) };
    };
    const isCompleted = (competition?.status || event?.status)?.type?.completed === true;
    return { id: String(event?.id || ''), date: event?.date, isCompleted, home: sideOf('home'), away: sideOf('away') };
};

const readPenalties = (events, { id, date, home, away }) => events
    // ESPN lists a miss here, but not on the scoreboard.
    .filter((event) => event?.type?.text in RESULTS)
    .map((event) => {
        const teamId = String(event.team?.id || '');
        return {
            matchId: id,
            date,
            teamId,
            opponentId: teamId === home.id ? away.id : home.id,
            player: String(event.participants?.[0]?.athlete?.displayName || ''),
            clock: String(event.clock?.displayValue || ''),
            scored: RESULTS[event.type.text]
        };
    })
    .filter((penalty) => [home.id, away.id].includes(penalty.teamId));

/**
 * The clubs that were ahead at some point and did not win, and those that were behind and
 * did not lose, each with the last widest gap and the points it cost or saved.
 */
const readTurns = (goals, { id, date, home, away }) => {
    const droppedLeads = [];
    const comebacks = [];
    for (const [team, opponent] of [[home, away], [away, home]]) {
        let own = 0;
        let other = 0;
        let lead = null;
        let deficit = null;
        for (const goal of goals) {
            if (String(goal.team?.id) === team.id) own += 1;
            else other += 1;
            if (own > other && (!lead || own - other >= lead.own - lead.other)) lead = { own, other };
            if (own < other && (!deficit || other - own >= deficit.other - deficit.own)) deficit = { own, other };
        }
        const turn = {
            matchId: id,
            date,
            teamId: team.id,
            opponentId: opponent.id,
            isHome: team === home,
            score: { own: team.score, other: opponent.score }
        };
        const isDraw = team.score === opponent.score;
        if (lead && team.score <= opponent.score) droppedLeads.push({ ...turn, lead, points: isDraw ? 2 : 3 });
        if (deficit && team.score >= opponent.score) comebacks.push({ ...turn, lead: deficit, points: isDraw ? 1 : 3 });
    }
    return { droppedLeads, comebacks };
};

const readTeamStats = (summary, teamId) => {
    const stats = summary?.boxscore?.teams?.find((entry) => String(entry?.team?.id) === teamId)?.statistics || [];
    const values = Object.fromEntries(Object.entries(STAT_NAMES)
        .map(([key, name]) => [key, Number(stats.find((stat) => stat?.name === name)?.displayValue ?? NaN)]));
    return Object.values(values).every(Number.isFinite) ? values : null;
};

/** What one match adds to each club's season. */
const readTotals = (summary, { home, away }) => {
    const [homeStats, awayStats] = [home, away].map(({ id }) => readTeamStats(summary, id));
    if (!homeStats || !awayStats) return null;
    return [[home, away, homeStats, awayStats], [away, home, awayStats, homeStats]].map(([team, opponent, own, other]) => [team.id, {
        matches: 1, goals: team.score, conceded: opponent.score, shotsAgainst: other.shots, ...own
    }]);
};

/** Null while ESPN's page of the match still lacks its goals or its statistics. */
const readSummary = (summary, match) => {
    const events = Array.isArray(summary?.keyEvents) ? summary.keyEvents : [];
    const goals = events.filter((event) => event?.scoringPlay);
    const isComplete = [match.home, match.away]
        .every(({ id, score }) => goals.filter((goal) => String(goal.team?.id) === id).length === score);
    const totals = readTotals(summary, match);
    if (!isComplete || !totals) return null;
    return { penalties: readPenalties(events, match), ...readTurns(goals, match), totals };
};

const newestFirst = (left, right) => new Date(right.date).getTime() - new Date(left.date).getTime();

/**
 * Caches what this league season's match pages tell: penalties, dropped leads, comebacks and each club's
 * statistics added up. A finished match is read once;
 * one that failed or is still incomplete is asked for again the next day.
 */
const refreshLeagueMatches = async ({ seasonStartYear, database = db, fetchJson = fetchEspnJson, now = Date.now() }) => {
    const ref = database.ref(LEAGUE_MATCHES_PATH);
    const [known, ...pages] = await Promise.all([
        ref.once('value').then((snapshot) => snapshot.val()),
        ...[seasonStartYear, seasonStartYear + 1].map((year) => fetchJson(`${LEAGUE}/scoreboard?dates=${year}&limit=1000`))
    ]);
    const events = pages.flatMap((page) => page?.events || []).filter((event) => Number(event?.season?.year) === seasonStartYear);
    const matches = [...new Map(events.map(readMatch).map((match) => [match.id, match])).values()];
    const teams = Object.fromEntries(matches.flatMap(({ home, away }) => [home, away]).filter(({ id }) => id).map(({ id, name }) => [id, name]));

    // A new version reads the season's matches again, for what the stored ones do not have.
    const isSameSeason = known?.seasonStartYear === seasonStartYear && known.version === VERSION;
    const matchIds = isSameSeason ? [...(known.matchIds || [])] : [];
    const penalties = isSameSeason ? [...(known.penalties || [])] : [];
    const droppedLeads = isSameSeason ? [...(known.droppedLeads || [])] : [];
    const comebacks = isSameSeason ? [...(known.comebacks || [])] : [];
    const totals = isSameSeason ? { ...known.totals } : {};
    const addTotals = (teamId, match) => {
        totals[teamId] = Object.fromEntries(Object.entries(match)
            .map(([key, value]) => [key, Math.round(((totals[teamId]?.[key] || 0) + value) * 10) / 10]));
    };
    const waiting = matches.filter((match) => match.isCompleted && !matchIds.includes(match.id));
    const readNext = async () => {
        for (let match = waiting.shift(); match; match = waiting.shift()) {
            try {
                const found = readSummary(await fetchJson(`${LEAGUE}/summary?event=${encodeURIComponent(match.id)}`), match);
                if (!found) continue;
                matchIds.push(match.id);
                penalties.push(...found.penalties);
                droppedLeads.push(...found.droppedLeads);
                comebacks.push(...found.comebacks);
                found.totals.forEach(([teamId, values]) => addTotals(teamId, values));
            } catch (error) {
                console.warn(`Reading league match ${match.id} failed:`, error?.message || error);
            }
        }
    };
    await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, readNext));

    penalties.sort(newestFirst);
    droppedLeads.sort(newestFirst);
    comebacks.sort(newestFirst);
    const value = { version: VERSION, seasonStartYear, updatedAt: now, teams, matchIds, penalties, droppedLeads, comebacks, totals };
    await ref.set(value);
    return value;
};

module.exports = { LEAGUE_MATCHES_PATH, refreshLeagueMatches };
