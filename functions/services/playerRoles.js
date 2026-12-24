const { db } = require('../config');
const { asArray, matchSquadPlayer } = require('../utils/cardTracking');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { MIN_SEASON_STARTS, pickRole, toRole } = require('../utils/playerRoles');
const { fetchEspnJson } = require('./opponentAnalysis');

const PLAYER_ROLES_PATH = 'cache/playerRoles';
const ESPN_CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/leagues';
const FENERBAHCE_ROSTER = 'tur.1/teams/436/roster';
const RECHECK_AFTER_MS = 6.5 * 24 * 60 * 60 * 1000;
const FETCH_CONCURRENCY = 6;
// Enough to see where someone plays without reading a whole season at an old club.
const MAX_MATCHES_PER_SEASON = 30;

const readId = (reference, key) => String(reference || '').match(new RegExp(`/${key}/([\\w.-]+)`))?.[1] || null;

/** Reads each ESPN address once per run, because teammates share their matches. */
const createReader = (fetchImpl) => {
    const requests = new Map();
    return (path) => {
        if (!requests.has(path)) {
            requests.set(path, (async () => {
                const response = await fetchImpl(`${ESPN_CORE}/${path}`);
                if (response.status === 404) return null;
                if (!response.ok) throw new Error(`ESPN core responded ${response.status}`);
                return response.json();
            })());
        }
        return requests.get(path);
    };
};

const mapInBatches = async (items, task) => {
    const results = [];
    for (let index = 0; index < items.length; index += FETCH_CONCURRENCY) {
        results.push(...await Promise.all(items.slice(index, index + FETCH_CONCURRENCY).map(task)));
    }
    return results;
};

/** Roles from a player's competitive club starts in a season, at any club and in any league. */
const readSeasonRoles = async (athleteId, season, read) => {
    const log = await read(`all/seasons/${season}/athletes/${athleteId}/eventlog?limit=200`);
    const matches = asArray(log?.events?.items)
        .filter((item) => item.played === true)
        .map((item) => ({
            league: readId(item.event?.$ref, 'leagues'),
            eventId: readId(item.event?.$ref, 'events'),
            teamId: String(item.teamId || '')
        }))
        .filter(({ league, eventId, teamId }) => league && eventId && teamId && !league.includes('friendly'));

    // National teams often use a player somewhere else.
    const nationalTeams = new Set();
    const teams = new Map(matches.map((match) => [match.teamId, match.league]));
    await mapInBatches([...teams], async ([teamId, league]) => {
        const team = await read(`${league}/seasons/${season}/teams/${teamId}`);
        if (team?.isNational) nationalTeams.add(teamId);
    });

    const clubMatches = matches.filter(({ teamId }) => !nationalTeams.has(teamId)).slice(0, MAX_MATCHES_PER_SEASON);
    const roles = await mapInBatches(clubMatches, async ({ league, eventId, teamId }) => {
        const lineup = await read(`${league}/events/${eventId}/competitions/${eventId}/competitors/${teamId}/roster`);
        const starters = asArray(lineup?.entries).filter((entry) => entry.starter);
        const entry = starters.find((starter) => String(starter.playerId) === athleteId);
        if (!entry) return null;
        const positionOf = (starter) => readId(starter.position?.$ref, 'positions');
        return toRole({
            positionId: positionOf(entry),
            formation: lineup.formation?.summary,
            lineupPositionIds: starters.map(positionOf)
        });
    });
    return roles.filter(Boolean);
};

const findRole = async (athleteId, seasonStartYear, read) => {
    const current = await readSeasonRoles(athleteId, seasonStartYear, read);
    if (current.length >= MIN_SEASON_STARTS) return pickRole([current]);
    const seasons = [current, await readSeasonRoles(athleteId, seasonStartYear - 1, read)];
    return pickRole(seasons) || pickRole([...seasons, await readSeasonRoles(athleteId, seasonStartYear - 2, read)]);
};

/**
 * Works out where each squad player really plays from the lineups ESPN keeps.
 * New players are looked up on the next run and everyone else once a week. An
 * unclear player keeps an earlier role, or none, and the squad list's general
 * position is shown instead. Spends no SofaScore request.
 */
const refreshPlayerRoles = async ({ squad, seasonStartYear, database = db, fetchImpl = fetchWithTimeout, now = Date.now() }) => {
    const players = asArray(squad).filter((player) => player.id != null);
    const stored = (await database.ref(PLAYER_ROLES_PATH).once('value')).val() || {};
    const due = players.filter((player) => now - (Number(stored[player.id]?.checkedAt) || 0) >= RECHECK_AFTER_MS);
    if (due.length === 0) return 0;

    const roster = await fetchEspnJson(FENERBAHCE_ROSTER, fetchImpl);
    const athleteIds = new Map();
    for (const athlete of asArray(roster?.athletes)) {
        const player = matchSquadPlayer(athlete.displayName, players);
        if (player && athlete.id) athleteIds.set(player.id, String(athlete.id));
    }

    const read = createReader(fetchImpl);
    const updates = {};
    for (const player of due) {
        const athleteId = athleteIds.get(player.id);
        if (!athleteId) continue;
        try {
            const found = await findRole(athleteId, seasonStartYear, read);
            // A goalkeeper on one side only means two people were mixed up.
            const isPlausible = found && (!player.position || (found === 'GK') === (player.position === 'G'));
            updates[player.id] = { role: (isPlausible ? found : stored[player.id]?.role) || null, checkedAt: now };
        } catch (error) {
            console.error(`Role lookup failed for player ${player.id}:`, error?.message || error);
        }
    }
    if (Object.keys(updates).length > 0) await database.ref(PLAYER_ROLES_PATH).update(updates);
    return Object.keys(updates).length;
};

module.exports = { PLAYER_ROLES_PATH, refreshPlayerRoles };
