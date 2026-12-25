const FENERBAHCE_ESPN_ID = '436';
/** ESPN id, name and SofaScore id (for the crest) of the rivals fans hear about. */
const RIVALS = Object.freeze({
    432: { name: 'Galatasaray', teamId: 3061 },
    1895: { name: 'Beşiktaş', teamId: 3050 },
    997: { name: 'Trabzonspor', teamId: 3051 }
});
const TEAM_NAMES = Object.freeze({
    432: 'Galatasaray',
    1895: 'Beşiktaş',
    997: 'Trabzonspor',
    436: 'Fenerbahçe',
    7914: 'Başakşehir',
    6870: 'Kasımpaşa',
    996: 'Gençlerbirliği',
    20729: 'Eyüpspor',
    789: 'Göztepe',
    7656: 'Çaykur Rizespor'
});
/** A rival further behind than this is out of the race, so its result changes nothing for us. */
const MAX_POINTS_BEHIND = 9;
const HOUR_MS = 60 * 60 * 1000;
/** Longest a match takes; ESPN sometimes leaves an abandoned one open. */
const MATCH_LIMIT_MS = 4 * HOUR_MS;
const FIRST_WHISTLE_CHECK_MS = 100 * 60 * 1000;
const IDLE_CHECK_MS = 6 * HOUR_MS;

const toGoals = (score) => {
    const raw = score && typeof score === 'object' ? score.value : score;
    const goals = raw === undefined || raw === null || raw === '' ? NaN : Number(raw);
    return Number.isInteger(goals) ? goals : null;
};

/** One league match from ESPN's scoreboard, or null when it is unusable. */
const parseLeagueMatch = (event) => {
    const competition = event?.competitions?.[0];
    const side = (name) => (competition?.competitors || []).find((item) => item?.homeAway === name);
    const [home, away] = [side('home'), side('away')];
    const kickoffAt = new Date(event?.date || competition?.date).getTime();
    if (!event?.id || !home || !away || !Number.isFinite(kickoffAt)) return null;
    const status = competition.status?.type || event.status?.type || {};
    const toTeam = (item) => {
        const id = String(item.team?.id || item.id || '');
        return { id, name: TEAM_NAMES[id] || String(item.team?.displayName || 'Rakip'), goals: toGoals(item.score) };
    };
    const match = { id: String(event.id), kickoffAt, home: toTeam(home), away: toTeam(away) };
    const finished = status.completed === true && match.home.goals !== null && match.away.goals !== null;
    const unplayed = !finished && /POSTPONED|ABANDONED|SUSPENDED|CANCEL/i.test(String(status.name || ''));
    return { ...match, state: finished ? 'finished' : unplayed ? 'off' : status.state === 'in' ? 'live' : 'pre' };
};

const pointsFor = (match, teamId) => {
    const [own, other] = match.home.id === teamId
        ? [match.home.goals, match.away.goals]
        : [match.away.goals, match.home.goals];
    return own > other ? 3 : own === other ? 1 : 0;
};

const hasTeam = (match, teamId) => match.home.id === teamId || match.away.id === teamId;

/** Rivals that dropped points in a finished match. */
const listDroppedRivals = (match) => (match.state !== 'finished' || hasTeam(match, FENERBAHCE_ESPN_ID)
    ? []
    : [match.home.id, match.away.id].filter((id) => RIVALS[id] && pointsFor(match, id) < 3));

const isRivalMatch = (match) => !hasTeam(match, FENERBAHCE_ESPN_ID)
    && (Boolean(RIVALS[match.home.id]) || Boolean(RIVALS[match.away.id]));

/**
 * Finished rival matches that can be told now. Matches that kicked off together
 * wait for each other and for ours, so they make one push with a settled table.
 */
const pickReadyMatches = (matches, now) => {
    const running = matches.filter((match) => (
        ['live', 'pre'].includes(match.state)
        && match.kickoffAt <= now
        && now - match.kickoffAt < MATCH_LIMIT_MS
        && (isRivalMatch(match) || hasTeam(match, FENERBAHCE_ESPN_ID))
    ));
    return matches.filter((match) => (
        isRivalMatch(match)
        && match.state === 'finished'
        && !running.some((other) => other.kickoffAt === match.kickoffAt)
    ));
};

/** When ESPN has to be asked again: at every run around a rival's final whistle, otherwise rarely. */
const getNextCheckAt = (matches, now) => {
    const ready = new Set(pickReadyMatches(matches, now));
    // A finished match that still waits for another one.
    if (matches.some((match) => isRivalMatch(match) && match.state === 'finished' && !ready.has(match))) return now;
    const waits = matches.filter(isRivalMatch)
        .filter((match) => ['live', 'pre'].includes(match.state) && now - match.kickoffAt < MATCH_LIMIT_MS)
        .map((match) => match.kickoffAt + FIRST_WHISTLE_CHECK_MS);
    return Math.max(now, Math.min(now + IDLE_CHECK_MS, ...waits));
};

/** One team's points from the season's finished matches; `deductions` is zero or less. */
const countPoints = (matches, teamId, deductions = 0) => matches
    .filter((match) => match.state === 'finished' && hasTeam(match, teamId))
    .reduce((total, match) => total + pointsFor(match, teamId), deductions);

const describeGap = (name, gap) => (gap === 0
    ? `${name} ile puanlar eşit`
    : `${name} ${Math.abs(gap)} puan ${gap > 0 ? 'önümüzde' : 'arkamızda'}`);

/** The gap to the one rival the title names. */
const describeOwnGap = (gap) => {
    if (gap === 0) return 'Puanlar eşit';
    return gap > 0 ? `Fark ${gap} puan` : `${-gap} puan öndeyiz`;
};

/**
 * One push for the rivals that dropped points, or null when none of them is
 * close enough to matter. `deductions` holds points the league took off.
 */
const buildRivalPush = ({ ready, season, deductions = {} }) => {
    const own = countPoints(season, FENERBAHCE_ESPN_ID, deductions[FENERBAHCE_ESPN_ID]);
    const drops = ready.flatMap((match) => listDroppedRivals(match).map((id) => {
        return { id, match, gap: countPoints(season, id, deductions[id]) - own };
    })).filter((drop) => drop.gap >= -MAX_POINTS_BEHIND)
        .sort((left, right) => right.gap - left.gap);
    if (drops.length === 0) return null;

    const names = drops.map(({ id }) => RIVALS[id].name);
    const nameText = names.length > 1 ? `${names.slice(0, -1).join(', ')} ve ${names.at(-1)}` : names[0];
    const scores = [...new Set(drops.map(({ match }) => (
        `${match.home.name} ${match.home.goals}-${match.away.goals} ${match.away.name}`
    )))].join(', ');
    const [first] = drops;
    const verb = drops.length > 1 ? 'puan kaybetti' : pointsFor(first.match, first.id) === 1 ? 'takıldı' : 'kaybetti';
    return {
        title: `${nameText} ${verb}`,
        body: `${scores}. ${drops.length === 1
            ? describeOwnGap(first.gap)
            : drops.map(({ id, gap }) => describeGap(RIVALS[id].name, gap)).join(', ')}.`,
        teamId: drops.length === 1 ? RIVALS[first.id].teamId : null
    };
};

module.exports = {
    buildRivalPush,
    getNextCheckAt,
    listDroppedRivals,
    parseLeagueMatch,
    pickReadyMatches
};
