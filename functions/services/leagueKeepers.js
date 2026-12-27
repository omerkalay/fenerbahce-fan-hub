const { db } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');

const LEAGUE_KEEPERS_PATH = 'cache/leagueKeepers';
const LEAGUE = 'tur.1';
/** Before this many matches a percentage says too little. */
const MIN_LEAGUE_MATCHES = 3;

const readKeepers = (roster) => (Array.isArray(roster?.athletes) ? roster.athletes : [])
    .filter((athlete) => athlete?.position?.abbreviation === 'G')
    .map((athlete) => {
        const stats = (athlete.statistics?.splits?.categories || []).flatMap((category) => category?.stats || []);
        const valueOf = (name) => Number(stats.find((stat) => stat?.name === name)?.value) || 0;
        return {
            id: String(athlete.id || ''),
            name: String(athlete.displayName || '').trim(),
            teamId: String(roster.team?.id || ''),
            teamName: String(roster.team?.displayName || ''),
            matches: valueOf('appearances'),
            saves: valueOf('saves'),
            conceded: valueOf('goalsConceded')
        };
    })
    // ESPN lists a few outfield players as keepers; they have no saves.
    .filter((keeper) => keeper.id && keeper.name && keeper.saves > 0);

const saveRate = ({ saves, conceded }) => saves / (saves + conceded);

/** Keepers who played at least half of the season so far, the best save rate first. */
const rankKeepers = (rosters) => {
    const keepers = rosters.flatMap(readKeepers);
    const played = Math.max(0, ...keepers.map((keeper) => keeper.matches));
    if (played < MIN_LEAGUE_MATCHES) return [];
    return keepers
        .filter((keeper) => keeper.matches * 2 >= played)
        .sort((left, right) => (
            saveRate(right) - saveRate(left)
            || right.saves - left.saves
            || left.name.localeCompare(right.name, 'tr')
        ));
};

/** Caches the league's keepers. Any failed team keeps the last list, since a missing keeper would move the others up. */
const refreshLeagueKeepers = async ({ seasonStartYear, database = db, fetchJson = fetchEspnJson, now = Date.now() }) => {
    const answer = await fetchJson(`${LEAGUE}/teams`);
    const teamIds = (answer?.sports?.[0]?.leagues?.[0]?.teams || []).map((entry) => entry?.team?.id).filter(Boolean);
    if (teamIds.length === 0) throw new Error('ESPN lists no league teams');
    const rosters = await Promise.all(teamIds.map((id) => fetchJson(`${LEAGUE}/teams/${id}/roster`)));
    if (rosters.some((roster) => !Array.isArray(roster?.athletes))) throw new Error('ESPN left out a squad');
    // Around the summer break ESPN can still answer with last season's numbers.
    if (rosters.some((roster) => Number(roster.season?.year) !== seasonStartYear)) return [];

    const keepers = rankKeepers(rosters);
    if (keepers.length > 0) await database.ref(LEAGUE_KEEPERS_PATH).set({ seasonStartYear, updatedAt: now, keepers });
    return keepers;
};

module.exports = { LEAGUE_KEEPERS_PATH, rankKeepers, refreshLeagueKeepers };
