const { db, FENERBAHCE_ID, sleep } = require('../config');
const { ensureStoredImage } = require('./imageCache');
const { fetchSquad, getLatestQuota } = require('./sofascore');
const { findUniquePlayer } = require('../utils/playerNameMatch');
const { hasSpareQuota } = require('../utils/requestQuota');

const OPPONENT_PLAYERS_ROOT = 'opponentPlayers';
/** Squads and stored photos of the ranking and league photos. */
const PHOTO_STATE_PATH = 'rankingPhotos';
const DAY_MS = 24 * 60 * 60 * 1000;
const FETCH_WINDOW_MS = 4 * DAY_MS;
const PHOTO_DELAY_MS = 250;

/** The same players with those of the last eleven first. */
const putStartersFirst = (players, starterNames) => {
    const starters = starterNames.map((name) => findUniquePlayer(name, players)).filter(Boolean);
    return [...new Set([...starters, ...players])];
};

/**
 * Stores the next opponent's photos in the last days before the match. Every
 * photo is fetched once and kept for good, and players who leave the club stay
 * listed for the matches they played. What does not fit in the quota today is
 * tried again the next day.
 */
const refreshOpponentPlayers = async ({
    nextMatch,
    espnTeamId,
    /** ESPN names of the opponent's last eleven; their photos come first when the quota is short. */
    starterNames = [],
    database = db,
    loadSquad = fetchSquad,
    storePhoto = ensureStoredImage,
    readQuota = getLatestQuota,
    delayMs = PHOTO_DELAY_MS,
    /** Gets the squad when one was asked for. */
    onSquad = async () => {},
    /** Known fixtures, so the quota keeps the live scores of cup matches. */
    matches = [],
    /** No new request after this time; the rest waits for the next day. */
    deadline = Infinity,
    now = Date.now()
}) => {
    const untilKickoff = Number(nextMatch?.startTimestamp) * 1000 - now;
    // Lineups come from ESPN, so a team ESPN does not list has nowhere to show photos.
    if (!espnTeamId || !(untilKickoff > 0 && untilKickoff <= FETCH_WINDOW_MS)) return null;
    const opponent = [nextMatch.homeTeam, nextMatch.awayTeam]
        .find((team) => team?.id != null && String(team.id) !== String(FENERBAHCE_ID));
    if (!opponent) return null;

    const canFetch = () => Date.now() < deadline && hasSpareQuota(readQuota(), now, undefined, matches);
    const ref = database.ref(`${OPPONENT_PLAYERS_ROOT}/${espnTeamId}`);
    const known = (await ref.once('value')).val();
    let players = { ...known?.players };
    let matchId = known?.matchId ?? null;

    if (String(matchId) !== String(nextMatch.id)) {
        if (!canFetch()) return null;
        const squad = await loadSquad(opponent.id);
        players = Object.fromEntries(Object.entries(players).filter(([, player]) => player.hasPhoto));
        for (const { id, name } of squad) {
            players[id] = { id, name, hasPhoto: players[id]?.hasPhoto === true };
        }
        matchId = String(nextMatch.id);
        // Saved before the photos, so a run that is cut short does not ask for the squad again.
        await ref.set({ name: String(opponent.name || ''), matchId, updatedAt: now, players });
        await onSquad({ teamId: espnTeamId, teamName: opponent.name, squad });
    }

    for (const player of putStartersFirst(Object.values(players), starterNames)) {
        if (player.hasPhoto) continue;
        try {
            if (!await storePhoto('player', player.id, { canFetch, now })) continue;
            player.hasPhoto = true;
            await ref.child(`players/${player.id}/hasPhoto`).set(true);
        } catch (error) {
            console.warn(`Opponent photo failed for ${player.id}:`, error?.message || error);
        }
        if (delayMs > 0) await sleep(delayMs);
    }

    const all = Object.values(players);
    return { players: all.length, stored: all.filter((player) => player.hasPhoto).length };
};

/**
 * A club's players whose photo is stored: opponents of past matches, also those
 * who have left, and today's squad as the league and ranking photos fill it.
 */
const listPlayersWithPhoto = async (espnTeamId, database = db) => {
    const read = async (path) => Object.values((await database.ref(path).once('value')).val() || {});
    const [opponents, squad] = await Promise.all([
        read(`${OPPONENT_PLAYERS_ROOT}/${espnTeamId}/players`),
        read(`${PHOTO_STATE_PATH}/teams/${espnTeamId}/squad`)
    ]);
    const stored = squad.length > 0 ? (await database.ref(`${PHOTO_STATE_PATH}/stored`).once('value')).val() || {} : {};
    const players = [
        ...squad.filter((player) => stored[player?.id] === true),
        ...opponents.filter((player) => player?.hasPhoto === true)
    ].map(({ id, name }) => ({ id, name }));
    return [...new Map(players.map((player) => [String(player.id), player])).values()];
};

module.exports = { PHOTO_STATE_PATH, listPlayersWithPhoto, refreshOpponentPlayers };
