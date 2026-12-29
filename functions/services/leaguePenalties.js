const { db } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');

const LEAGUE_PENALTIES_PATH = 'cache/leaguePenalties';
const LEAGUE = 'tur.1';
const PARALLEL_REQUESTS = 6;
const RESULTS = { 'Penalty - Scored': true, 'Penalty - Missed': false };

const readMatch = (event) => {
    const competition = event?.competitions?.[0];
    const sideOf = (homeAway) => {
        const side = competition?.competitors?.find((team) => team?.homeAway === homeAway);
        return { id: String(side?.team?.id || ''), name: String(side?.team?.displayName || ''), score: Number(side?.score) };
    };
    const isCompleted = (competition?.status || event?.status)?.type?.completed === true;
    return { id: String(event?.id || ''), date: event?.date, isCompleted, home: sideOf('home'), away: sideOf('away') };
};

/** Null while the match's own page still lacks its goals. ESPN lists a miss there, but not on the scoreboard. */
const readPenalties = (summary, { id, date, home, away }) => {
    const events = Array.isArray(summary?.keyEvents) ? summary.keyEvents : [];
    if (events.filter((event) => event?.scoringPlay).length < home.score + away.score) return null;
    return events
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
};

/**
 * Caches every penalty of this league season. A finished match is read once;
 * one that failed or is still incomplete is asked for again the next day.
 */
const refreshLeaguePenalties = async ({ seasonStartYear, database = db, fetchJson = fetchEspnJson, now = Date.now() }) => {
    const ref = database.ref(LEAGUE_PENALTIES_PATH);
    const [known, ...pages] = await Promise.all([
        ref.once('value').then((snapshot) => snapshot.val()),
        ...[seasonStartYear, seasonStartYear + 1].map((year) => fetchJson(`${LEAGUE}/scoreboard?dates=${year}&limit=1000`))
    ]);
    const events = pages.flatMap((page) => page?.events || []).filter((event) => Number(event?.season?.year) === seasonStartYear);
    const matches = [...new Map(events.map(readMatch).map((match) => [match.id, match])).values()];
    const teams = Object.fromEntries(matches.flatMap(({ home, away }) => [home, away]).filter(({ id }) => id).map(({ id, name }) => [id, name]));

    const isSameSeason = known?.seasonStartYear === seasonStartYear;
    const matchIds = isSameSeason ? [...(known.matchIds || [])] : [];
    const penalties = isSameSeason ? [...(known.penalties || [])] : [];
    const waiting = matches.filter((match) => match.isCompleted && !matchIds.includes(match.id));
    const readNext = async () => {
        for (let match = waiting.shift(); match; match = waiting.shift()) {
            try {
                const found = readPenalties(await fetchJson(`${LEAGUE}/summary?event=${encodeURIComponent(match.id)}`), match);
                if (!found) continue;
                matchIds.push(match.id);
                penalties.push(...found);
            } catch (error) {
                console.warn(`Penalties of league match ${match.id} failed:`, error?.message || error);
            }
        }
    };
    await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, readNext));

    penalties.sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());
    const value = { seasonStartYear, updatedAt: now, teams, matchIds, penalties };
    await ref.set(value);
    return value;
};

module.exports = { LEAGUE_PENALTIES_PATH, refreshLeaguePenalties };
