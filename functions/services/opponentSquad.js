const { getSeasonStartYear } = require('../utils/seasonState');
const { normalizeTeamLineup } = require('../utils/lineupAutomation');
const { extractLineupsFromSummary } = require('./espn');

const FRIENDLY_LEAGUE = 'club.friendly';
// ESPN has no lineup for some cup matches, so a few earlier ones are tried as well.
const MAX_MATCHES_TRIED = 3;
const MAX_SCORERS = 3;

const listFinishedMatches = (schedule, now) => (Array.isArray(schedule?.events) ? schedule.events : [])
    .filter((event) => (
        event?.id
        && event.league?.slug
        && event.league.slug !== FRIENDLY_LEAGUE
        && event.competitions?.[0]?.status?.type?.completed === true
        && new Date(event.date).getTime() < now
    ))
    .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());

/** The opponent's starting eleven from a match summary, or null unless all eleven are known. */
const readLineup = (summary, opponentId) => {
    const competitors = summary?.header?.competitions?.[0]?.competitors || [];
    const other = competitors.find((item) => String(item?.team?.id) !== opponentId);
    const hasRoster = (summary?.rosters || []).some((item) => String(item?.team?.id) === opponentId);
    if (!other || !hasRoster) return null;
    const lineup = normalizeTeamLineup(extractLineupsFromSummary(summary, opponentId, String(other.team?.id))?.home);
    if (!lineup) return null;
    return {
        opponentName: String(other.team?.displayName || ''),
        formation: lineup.formation,
        formationSource: lineup.formationSource,
        starters: lineup.starters
    };
};

const findLastLineup = async ({ opponentId, matches, fetchJson }) => {
    for (const match of matches.slice(0, MAX_MATCHES_TRIED)) {
        const summary = await fetchJson(`${match.league.slug}/summary?event=${encodeURIComponent(match.id)}`);
        const lineup = readLineup(summary, opponentId);
        if (lineup) return { ...lineup, date: match.date };
    }
    return null;
};

/** Players with the most goals and assists together; more goals come first when level. */
const pickTopScorers = (roster) => (Array.isArray(roster?.athletes) ? roster.athletes : [])
    .map((athlete) => {
        const stats = (athlete?.statistics?.splits?.categories || []).flatMap((category) => category?.stats || []);
        const valueOf = (name) => Number(stats.find((stat) => stat?.name === name)?.value) || 0;
        return { name: String(athlete?.displayName || '').trim(), goals: valueOf('totalGoals'), assists: valueOf('goalAssists') };
    })
    .filter((player) => player.name && player.goals + player.assists > 0)
    .sort((left, right) => (
        (right.goals + right.assists) - (left.goals + left.assists)
        || right.goals - left.goals
        || left.name.localeCompare(right.name)
    ))
    .slice(0, MAX_SCORERS);

/** Goals and assists in the opponent's own league, also before a European match. */
const loadTopScorers = async ({ opponentId, matches, fetchJson, now }) => {
    const league = matches.map((match) => match.league.slug).find((slug) => /^[a-z]{3}\.1$/.test(slug));
    if (!league) return [];
    const roster = await fetchJson(`${league}/teams/${opponentId}/roster`);
    // Around the summer break ESPN can still answer with last season's numbers.
    if (Number(roster?.season?.year) !== getSeasonStartYear(new Date(now))) return [];
    return pickTopScorers(roster);
};

/**
 * The opponent's eleven in its last official match and its top three by goals
 * and assists. Either part keeps its known value when ESPN does not answer.
 */
const buildOpponentSquad = async ({ opponentId, known = null, fetchJson, now = Date.now() }) => {
    const keepKnown = (part) => (error) => {
        console.warn(`Opponent ${part} refresh failed:`, error?.message || error);
        return known?.[part] || null;
    };
    let matches;
    try {
        matches = listFinishedMatches(await fetchJson(`all/teams/${opponentId}/schedule`), now);
    } catch (error) {
        return { lastLineup: keepKnown('lastLineup')(error), topScorers: known?.topScorers || null };
    }
    const [lastLineup, topScorers] = await Promise.all([
        findLastLineup({ opponentId, matches, fetchJson }).catch(keepKnown('lastLineup')),
        loadTopScorers({ opponentId, matches, fetchJson, now }).catch(keepKnown('topScorers'))
    ]);
    return { lastLineup, topScorers: topScorers?.length > 0 ? topScorers : null };
};

module.exports = { buildOpponentSquad, pickTopScorers };
