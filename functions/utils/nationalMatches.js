const { matchSquadPlayer, asArray } = require('./cardTracking');
const { toTurkishCountry } = require('./countryNames');
const { isUnplayedMatch } = require('./matchPhase');

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** A match is listed this long before kick-off and this long after it. Matches SHOW_* in src/utils/nationalMatches.ts. */
const SHOW_BEFORE_MS = 3 * DAY_MS;
const SHOW_AFTER_MS = 2 * DAY_MS;
const LINEUP_LEAD_MS = HOUR_MS;
const GIVE_UP_AFTER_MS = 4 * HOUR_MS;
/** ESPN still corrects goals and changes in the first minutes after the whistle. */
const SETTLE_MS = 10 * MINUTE_MS;

const toNumber = (value) => {
    const number = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(number) ? number : null;
};

const statOf = (entry, name) => Number(asArray(entry?.stats).find((stat) => stat.name === name)?.value) || 0;

const athleteIds = (event) => asArray(event?.participants).map((participant) => String(participant?.athlete?.id || ''));

const toTeam = (competitor) => ({
    id: String(competitor?.team?.id || ''),
    name: toTurkishCountry(competitor?.team?.displayName),
    logo: competitor?.team?.logos?.[0]?.href || competitor?.team?.logo || null
});

const readSides = (competition) => {
    const competitors = asArray(competition?.competitors);
    const home = competitors.find((item) => item.homeAway === 'home');
    const away = competitors.find((item) => item.homeAway === 'away');
    return home && away ? { home, away } : null;
};

/** An upcoming match from a national team's ESPN fixture list. */
const parseFixture = (event) => {
    const sides = readSides(event?.competitions?.[0]);
    const date = new Date(event?.date).getTime();
    if (!sides || !event.id || !event.league?.slug || !Number.isFinite(date)) return null;
    return {
        id: String(event.id),
        league: event.league.slug,
        date,
        state: 'pre',
        home: toTeam(sides.home),
        away: toTeam(sides.away)
    };
};

/** Our players in ESPN's match squads, substitutes who stayed on the bench included. */
const listOurEntries = (summary, ourPlayers) => asArray(summary?.rosters).flatMap((team) => (
    asArray(team?.roster)
        .filter((entry) => ourPlayers[String(entry?.athlete?.id)])
        .map((entry) => ({ entry, teamId: String(team.team?.id || '') }))
));

/**
 * Minutes on the pitch, or null when ESPN does not say when the player came
 * on or went off. Nothing is guessed.
 */
const countMinutes = ({ entry, events, length, complete }) => {
    const id = String(entry.athlete.id);
    const isIn = entry.subbedIn === true;
    if (!entry.starter && !isIn) return 0;
    const changes = events.filter((event) => event?.type?.type === 'substitution');
    const minuteOf = (event) => toNumber(event?.clock?.displayValue);
    const cameOn = entry.starter ? 0 : minuteOf(changes.find((event) => athleteIds(event)[0] === id));
    const sentOff = events.find((event) => /red-card/.test(String(event?.type?.type)) && athleteIds(event)[0] === id);
    let wentOff = length;
    if (entry.subbedOut === true) wentOff = minuteOf(changes.find((event) => athleteIds(event)[1] === id));
    else if (sentOff) wentOff = minuteOf(sentOff);
    else if (!complete) return null;
    if (cameOn === null || wentOff === null) return null;
    // Someone who comes on in stoppage time still played.
    return Math.max(1, Math.min(wentOff, length) - Math.min(cameOn, length));
};

/**
 * Reads the score and our players from an ESPN match summary. `ourPlayers`
 * maps ESPN athlete ids to the names the site uses.
 */
const parseNationalSummary = (summary, ourPlayers) => {
    const competition = summary?.header?.competitions?.[0];
    const sides = readSides(competition);
    if (!sides) return null;
    const status = competition.status || {};
    const detail = String(status.type?.detail || '');
    const events = asArray(summary.keyEvents);
    const goals = events.filter((event) => event.scoringPlay && !event.shootout && !/own-goal/.test(String(event.type?.type)));
    const state = status.type?.state || 'pre';
    const length = /aet|extra|pen/i.test(detail) || Number(status.period) > 2 ? 120 : 90;
    const isPost = state === 'post';
    // ESPN sometimes stops following a match halfway.
    const complete = events.some((event) => /^end-(regular|extra)-time$|^end-match$/.test(String(event?.type?.type)))
        || events.some((event) => toNumber(event?.clock?.displayValue) >= length - 5);

    const players = listOurEntries(summary, ourPlayers).map(({ entry, teamId }) => {
        const id = String(entry.athlete.id);
        const scored = goals.filter((event) => athleteIds(event)[0] === id);
        const assisted = goals.filter((event) => athleteIds(event)[1] === id);
        return {
            id,
            name: ourPlayers[id],
            teamId,
            started: entry.starter === true,
            played: entry.starter === true || entry.subbedIn === true,
            off: entry.subbedOut === true,
            minutes: isPost ? countMinutes({ entry, events, length, complete }) : null,
            goals: Math.max(scored.length, statOf(entry, 'totalGoals')),
            assists: Math.max(assisted.length, statOf(entry, 'goalAssists')),
            lastGoalClock: scored.at(-1)?.clock?.displayValue || null
        };
    });
    // Some matches come without lineups, but their goals still name the scorer.
    for (const event of goals) {
        const [id] = athleteIds(event);
        if (!ourPlayers[id] || players.some((player) => player.id === id)) continue;
        const scored = goals.filter((goal) => athleteIds(goal)[0] === id);
        players.push({
            id,
            name: ourPlayers[id],
            teamId: String(event.team?.id || ''),
            played: true,
            off: false,
            minutes: null,
            goals: scored.length,
            assists: 0,
            lastGoalClock: scored.at(-1).clock?.displayValue || null
        });
    }
    const lineups = asArray(summary.rosters).filter((team) => asArray(team?.roster).some((entry) => entry.starter));

    return {
        state,
        unplayed: isUnplayedMatch(status.type),
        clock: state === 'in' ? (status.type?.name === 'STATUS_HALFTIME' ? 'Devre' : status.displayClock || '') : '',
        homeScore: toNumber(sides.home.score),
        awayScore: toNumber(sides.away.score),
        hasLineup: lineups.length === 2,
        players
    };
};

/** Joins a fresh ESPN reading into a stored match and decides whether it still needs polling. */
const applySummary = (match, reading, now) => {
    const finishedAt = reading.state === 'post' ? match.finishedAt || now : null;
    const nobodyOurs = reading.hasLineup && reading.players.length === 0;
    return {
        ...match,
        state: reading.state,
        clock: reading.clock,
        homeScore: reading.homeScore,
        awayScore: reading.awayScore,
        hasLineup: reading.hasLineup,
        players: reading.players,
        finishedAt,
        done: reading.unplayed || nobodyOurs || (finishedAt !== null && now - finishedAt >= SETTLE_MS),
        ...(reading.unplayed ? { unplayed: true } : {})
    };
};

/** When the matches next need a look, or null when none is waiting. */
const nextCheckTime = (matches, now) => {
    const times = asArray(matches).filter((match) => !match.done).map((match) => {
        if (now < match.date - LINEUP_LEAD_MS) return match.date - LINEUP_LEAD_MS;
        // Lineups only need a look every few minutes, a running match every minute.
        return now < match.date ? Math.min(now + 5 * MINUTE_MS, match.date) : now;
    });
    return times.length > 0 ? Math.min(...times) : null;
};

const isDue = (match, now) => !match.done && now >= match.date - LINEUP_LEAD_MS;
const isGivenUp = (match, now) => now > match.date + GIVE_UP_AFTER_MS;

/** Maps ESPN athlete ids to the squad's own spelling of the names. */
const nameSquadAthletes = (athletes, squad) => Object.fromEntries(asArray(athletes)
    .filter((athlete) => athlete.id && athlete.displayName)
    .map((athlete) => [String(athlete.id), String(matchSquadPlayer(athlete.displayName, squad)?.name || athlete.displayName).trim()]));

/** Push for a goal one of our players scored for a national team. */
const buildNationalGoalAlert = (match, player) => ({
    title: `${player.name} gol attı`,
    body: `Milli maç · ${match.home.name} ${match.homeScore}-${match.awayScore} ${match.away.name}${player.lastGoalClock ? ` · ${player.lastGoalClock}` : ''}`
});

module.exports = {
    SHOW_AFTER_MS,
    SHOW_BEFORE_MS,
    applySummary,
    buildNationalGoalAlert,
    isDue,
    isGivenUp,
    listOurEntries,
    nameSquadAthletes,
    nextCheckTime,
    parseFixture,
    parseNationalSummary
};
