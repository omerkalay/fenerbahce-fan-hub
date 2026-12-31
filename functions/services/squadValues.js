const { db, sleep } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');
const { ensureStoredImage } = require('./imageCache');
const { RANKING_PHOTOS_STATE_PATH, RANKING_QUOTA_RESERVE, findTeamId } = require('./rankingPhotos');
const { fetchSquad, findTeamByName, getLatestQuota } = require('./sofascore');
const { hasSpareQuota } = require('../utils/requestQuota');

/** What the site reads: every club with a known squad value, by ESPN team id. */
const SQUAD_VALUES_PATH = 'cache/squadValues';
/**
 * Every valued player's past, by SofaScore player id and month. It belongs to
 * the player, not to a club or a season, so neither a transfer nor a new season
 * ends it.
 */
const VALUE_HISTORY_PATH = 'cache/valueHistory';
const LEAGUE = 'tur.1';
const FENERBAHCE_ESPN_ID = '436';
const DAY_MS = 24 * 60 * 60 * 1000;
const RECHECK_MS = 30 * DAY_MS;
/** A club whose squad did not come is asked for again sooner. */
const RETRY_MS = 3 * DAY_MS;
/** Enough of each club for the league's ten most valuable players. */
const LISTED_PLAYERS = 10;
const REQUEST_DELAY_MS = 250;

/** The players with a known value, the most valuable first. */
const listValuedPlayers = (squad) => (Array.isArray(squad) ? squad : [])
    .map(({ id, name, marketValue }) => ({ id: String(id), name: String(name || ''), value: Number(marketValue) || 0 }))
    .filter(({ value }) => value > 0)
    .sort((left, right) => right.value - left.value);

/** A squad's total and its most valuable players; null when no player has a value. */
const summarizeSquad = (squad) => {
    const valued = listValuedPlayers(squad);
    if (valued.length === 0) return null;
    return {
        total: valued.reduce((sum, { value }) => sum + value, 0),
        players: valued.slice(0, LISTED_PLAYERS)
    };
};

/** A month keeps the last value seen in it. */
const saveValueHistory = async (players, time, database) => {
    const month = new Date(time).toISOString().slice(0, 7);
    const values = Object.fromEntries(players.map(({ id, value }) => [`players/${id}/${month}`, value]));
    if (players.length > 0) await database.ref(VALUE_HISTORY_PATH).update(values);
};

/** The values stored before the history existed are its first month. */
const startValueHistory = async ({ database, now }) => {
    const startedAt = database.ref(`${VALUE_HISTORY_PATH}/startedAt`);
    if ((await startedAt.once('value')).val()) return;
    const clubs = (await database.ref(`${SQUAD_VALUES_PATH}/clubs`).once('value')).val() || {};
    for (const { players, updatedAt } of Object.values(clubs)) {
        if (updatedAt) await saveValueHistory(players || [], updatedAt, database);
    }
    await startedAt.set(now);
};

/** Keeps the value of a squad that was asked for anyway. */
const saveSquadValue = async ({ teamId, teamName, squad, database = db, now = Date.now() }) => {
    const summary = summarizeSquad(squad);
    if (!teamId || !summary) return false;
    await startValueHistory({ database, now });
    await saveValueHistory(listValuedPlayers(squad), now, database);
    await database.ref(`${SQUAD_VALUES_PATH}/clubs/${teamId}`).set({ name: String(teamName || ''), updatedAt: now, checkedAt: now, ...summary });
    return true;
};

/** The league's most valuable players, each counted for the club that listed him last. */
const pickLeaguePlayers = (clubs) => {
    const newest = new Map();
    for (const club of clubs) {
        for (const player of club.players || []) {
            const known = newest.get(player.id);
            if (!known || known.updatedAt < club.updatedAt) newest.set(player.id, { ...player, updatedAt: club.updatedAt });
        }
    }
    return [...newest.values()].sort((left, right) => right.value - left.value).slice(0, LISTED_PLAYERS);
};

/**
 * Renews every league club's squad value once a month, from quota nothing else
 * needs. The squads are shared with the ranking photos, which then do not ask
 * for them again.
 */
const refreshSquadValues = async ({
    squad,
    events = [],
    matches = events,
    deadline = Infinity,
    database = db,
    fetchJson = fetchEspnJson,
    loadSquad = fetchSquad,
    searchTeam = findTeamByName,
    storePhoto = ensureStoredImage,
    readQuota = getLatestQuota,
    delayMs = REQUEST_DELAY_MS,
    now = Date.now()
}) => {
    await saveSquadValue({ teamId: FENERBAHCE_ESPN_ID, teamName: 'Fenerbahçe', squad, database, now });

    const answer = await fetchJson(`${LEAGUE}/teams`);
    const teams = (answer?.sports?.[0]?.leagues?.[0]?.teams || [])
        .map((entry) => ({ id: String(entry?.team?.id || ''), name: String(entry?.team?.displayName || '') }))
        .filter(({ id }) => /^\d+$/.test(id));
    if (teams.length === 0) throw new Error('ESPN lists no league teams');
    await database.ref(`${SQUAD_VALUES_PATH}/leagueTeamIds`).set(teams.map(({ id }) => id));

    const clubs = { ...(await database.ref(`${SQUAD_VALUES_PATH}/clubs`).once('value')).val() };
    const knownTeams = (await database.ref(`${RANKING_PHOTOS_STATE_PATH}/teams`).once('value')).val() || {};
    const canFetch = () => Date.now() < deadline && hasSpareQuota(readQuota(), now, RANKING_QUOTA_RESERVE, matches);
    const isDue = ({ updatedAt, checkedAt } = {}) => (
        now - (Number(updatedAt) || 0) >= RECHECK_MS && now - (Number(checkedAt) || 0) >= RETRY_MS
    );

    for (const { id, name } of teams) {
        if (id === FENERBAHCE_ESPN_ID || !isDue(clubs[id])) continue;
        if (!canFetch()) break;
        let saved = false;
        try {
            const sofascoreId = knownTeams[id]?.id || findTeamId(name, events) || await searchTeam(name);
            if (sofascoreId) {
                const players = await loadSquad(sofascoreId);
                await database.ref(`${RANKING_PHOTOS_STATE_PATH}/teams/${id}`).set({
                    id: sofascoreId,
                    checkedAt: now,
                    squad: players.map((player) => ({ id: String(player.id), name: player.name }))
                });
                saved = await saveSquadValue({ teamId: id, teamName: name, squad: players, database, now });
            }
        } catch (error) {
            console.warn(`Squad value of ${name} failed:`, error?.message || error);
        }
        if (!saved) await database.ref(`${SQUAD_VALUES_PATH}/clubs/${id}/checkedAt`).set(now);
        if (delayMs > 0) await sleep(delayMs);
    }

    const stored = (await database.ref(`${SQUAD_VALUES_PATH}/clubs`).once('value')).val() || {};
    const league = teams.map(({ id }) => stored[id]).filter((club) => club?.total > 0);
    const photos = {};
    for (const { id } of pickLeaguePlayers(league)) {
        try {
            if (await storePhoto('player', id, { canFetch, now })) photos[id] = true;
        } catch (error) {
            console.warn(`Photo of a valuable player failed for ${id}:`, error?.message || error);
        }
    }
    await database.ref(`${SQUAD_VALUES_PATH}/photos`).set(photos);
    return { clubs: teams.length, known: league.length };
};

module.exports = { SQUAD_VALUES_PATH, VALUE_HISTORY_PATH, pickLeaguePlayers, refreshSquadValues, saveSquadValue, summarizeSquad };
