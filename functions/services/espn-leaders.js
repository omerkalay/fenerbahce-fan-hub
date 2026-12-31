/** Which player of each side led the match, from ESPN's per-player numbers. */

const LEADER_STATS = ['totalShots', 'shotsOnTarget', 'goalAssists', 'foulsSuffered', 'saves'];
const TIE_BREAKERS = ['totalGoals', 'shotsOnTarget', 'totalShots'];

const readPlayers = (summaryJson, teamId) => {
    const rosters = Array.isArray(summaryJson?.rosters) ? summaryJson.rosters : [];
    const roster = rosters.find((item) => String(item?.team?.id || '') === String(teamId))?.roster;
    return (Array.isArray(roster) ? roster : [])
        .map((entry) => ({
            name: String(entry?.athlete?.displayName || '').trim(),
            stats: new Map((Array.isArray(entry?.stats) ? entry.stats : [])
                .map((stat) => [stat?.name, Number(stat?.value) || 0]))
        }))
        .filter((player) => player.name);
};

const valueOf = (player, stat) => player.stats.get(stat) || 0;

const findLeader = (players, stat) => {
    const value = Math.max(0, ...players.map((player) => valueOf(player, stat)));
    if (value === 0) return null;
    const tied = players.filter((player) => valueOf(player, stat) === value);
    const [first, second] = [...tied].sort((a, b) => {
        const decisive = TIE_BREAKERS.find((key) => valueOf(a, key) !== valueOf(b, key));
        return decisive ? valueOf(b, decisive) - valueOf(a, decisive) : 0;
    });
    return { name: first.name, value, ...(tied.length > 1 ? { others: tied.length - 1 } : {}), ...(tied.length === 2 ? { sharedWith: second.name } : {}) };
};

/** Returns null when ESPN did not count the players, as in some friendlies. */
const extractLeadersFromSummary = (summaryJson, homeTeamId, awayTeamId) => {
    const home = readPlayers(summaryJson, homeTeamId);
    const away = readPlayers(summaryJson, awayTeamId);
    // A whole match without a single shot means the numbers are placeholders.
    if (![...home, ...away].some((player) => valueOf(player, 'totalShots') > 0)) return null;

    return LEADER_STATS
        .map((stat) => ({ stat, home: findLeader(home, stat), away: findLeader(away, stat) }))
        .filter((row) => row.home || row.away);
};

module.exports = { extractLeadersFromSummary };
