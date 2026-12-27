const { db, FENERBAHCE_ID, sleep } = require('../config');
const { ensureStoredImage } = require('./imageCache');
const { fetchEspnJson, toTeamKey } = require('./opponentAnalysis');
const { LEAGUE_KEEPERS_PATH } = require('./leagueKeepers');
const { hasSpareQuota } = require('./opponentPlayers');
const { fetchSquad, getLatestQuota } = require('./sofascore');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { findUniquePlayer } = require('../utils/playerNameMatch');

/** What the site reads: ESPN player id to the id of a stored photo. */
const RANKING_PHOTOS_PATH = 'cache/rankingPhotos';
/** Known SofaScore ids and squads, so nothing is asked for twice. */
const STATE_PATH = 'rankingPhotos';
const WIKIDATA_URL = 'https://query.wikidata.org/sparql';
const FENERBAHCE_ESPN_ID = '436';
const LEAGUE = 'tur.1';
/** The site lists ten players of each ranking. */
const RANKING_SIZE = 10;
const RECHECK_MS = 30 * 24 * 60 * 60 * 1000;
const PHOTO_DELAY_MS = 250;

const readLeaders = (statistics) => (Array.isArray(statistics?.stats) ? statistics.stats : [])
    .flatMap((stat) => (stat?.leaders || []).slice(0, RANKING_SIZE))
    .map(({ athlete } = {}) => ({
        id: String(athlete?.id || ''),
        name: String(athlete?.displayName || ''),
        teamId: String(athlete?.team?.id || ''),
        teamName: String(athlete?.team?.displayName || '')
    }));

/** Other clubs' players in the scorer, assist and keeper rankings. */
const collectPlayers = async ({ seasonStartYear, europeSlug, database, fetchJson }) => {
    const lists = await Promise.all([LEAGUE, europeSlug].filter(Boolean).map((slug) => (
        fetchJson(`${slug}/statistics?season=${seasonStartYear}`).then(readLeaders, (error) => {
            console.warn(`Ranking of ${slug} could not be read:`, error?.message || error);
            return [];
        })
    )));
    const stored = (await database.ref(LEAGUE_KEEPERS_PATH).once('value')).val();
    const keepers = stored?.seasonStartYear === seasonStartYear ? (stored.keepers || []).slice(0, RANKING_SIZE) : [];
    const players = [...lists.flat(), ...keepers]
        .filter((player) => /^\d+$/.test(player.id) && player.name && player.teamId && player.teamId !== FENERBAHCE_ESPN_ID);
    return [...new Map(players.map((player) => [player.id, player])).values()];
};

/** SofaScore ids by ESPN id. Wikidata knows both for many players and costs no RapidAPI request. */
const fetchWikidataIds = async (espnIds, fetchImpl) => {
    const query = `SELECT ?espn ?sofascore WHERE {
  VALUES ?espn { ${espnIds.map((id) => `"${id}"`).join(' ')} }
  ?player wdt:P3681 ?espn; wdt:P12302 ?sofascore.
}`;
    const response = await fetchImpl(`${WIKIDATA_URL}?query=${encodeURIComponent(query)}`, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'FanHub/1.0' }
    }, 30_000);
    if (!response.ok) throw new Error(`Wikidata responded ${response.status}`);
    const found = new Map();
    for (const row of (await response.json())?.results?.bindings || []) {
        const id = row.sofascore?.value;
        if (!/^\d+$/.test(id || '')) continue;
        const known = found.get(row.espn.value);
        // Two different answers for one player leave no safe one.
        found.set(row.espn.value, known === undefined || known === id ? id : null);
    }
    return found;
};

/** The SofaScore id of a club, read from our own fixture list. */
const findTeamId = (teamName, events) => {
    const key = toTeamKey(teamName);
    if (!key) return null;
    const ids = events.flatMap((event) => [event?.homeTeam, event?.awayTeam])
        .filter((team) => team?.id != null && String(team.id) !== String(FENERBAHCE_ID))
        .filter((team) => {
            const other = toTeamKey(team.name);
            return other && (other === key || other.startsWith(`${key} `) || key.startsWith(`${other} `));
        })
        .map((team) => String(team.id));
    return new Set(ids).size === 1 ? ids[0] : null;
};

/**
 * Stores the photos of other clubs' players in the rankings. Each photo is
 * fetched once, a club's squad at most once a month, and only from quota that
 * nothing else needs. Without a photo the site shows the club's crest.
 */
const refreshRankingPhotos = async ({
    seasonStartYear,
    europeSlug = null,
    events = [],
    database = db,
    fetchJson = fetchEspnJson,
    fetchImpl = fetchWithTimeout,
    loadSquad = fetchSquad,
    storePhoto = ensureStoredImage,
    readQuota = getLatestQuota,
    delayMs = PHOTO_DELAY_MS,
    now = Date.now()
}) => {
    const wanted = await collectPlayers({ seasonStartYear, europeSlug, database, fetchJson });
    if (wanted.length === 0) return null;
    const canFetch = () => hasSpareQuota(readQuota(), now);
    const stateRef = database.ref(STATE_PATH);
    const state = (await stateRef.once('value')).val() || {};
    const players = { ...state.players };
    const teams = { ...state.teams };
    const isDue = (checkedAt) => now - (Number(checkedAt) || 0) >= RECHECK_MS;

    const unknown = wanted.filter(({ id }) => !players[id]?.imageId && isDue(players[id]?.checkedAt));
    if (unknown.length > 0) {
        try {
            const found = await fetchWikidataIds(unknown.map(({ id }) => id), fetchImpl);
            for (const { id } of unknown) players[id] = { imageId: found.get(id) || null, checkedAt: now };
        } catch (error) {
            console.warn('Player ids could not be read from Wikidata:', error?.message || error);
        }
    }

    for (const player of wanted) {
        if (players[player.id]?.imageId) continue;
        const team = teams[player.teamId] || {};
        const teamId = team.id || findTeamId(player.teamName, events);
        if (!teamId) continue;
        if (isDue(team.checkedAt) && canFetch()) {
            try {
                const squad = await loadSquad(teamId);
                teams[player.teamId] = { id: teamId, checkedAt: now, squad: squad.map(({ id, name }) => ({ id: String(id), name })) };
            } catch (error) {
                console.warn(`Squad of ${player.teamName} failed:`, error?.message || error);
                // Not asked again before next month either, so a broken club cannot use up the quota.
                teams[player.teamId] = { ...team, id: teamId, checkedAt: now };
            }
            if (delayMs > 0) await sleep(delayMs);
        }
        const match = findUniquePlayer(player.name, teams[player.teamId]?.squad || []);
        if (match) players[player.id] = { imageId: match.id, checkedAt: now };
    }
    // Saved before the photos, so a run that is cut short does not ask for the squads again.
    await stateRef.set({ players, teams });

    const photos = { ...(await database.ref(RANKING_PHOTOS_PATH).once('value')).val() };
    for (const { id } of wanted) {
        const imageId = players[id]?.imageId;
        if (!imageId || photos[id] === imageId) continue;
        try {
            if (await storePhoto('player', imageId, { canFetch, now })) photos[id] = imageId;
        } catch (error) {
            console.warn(`Ranking photo failed for ${imageId}:`, error?.message || error);
        }
        if (delayMs > 0) await sleep(delayMs);
    }
    await database.ref(RANKING_PHOTOS_PATH).set(photos);
    return { players: wanted.length, stored: wanted.filter(({ id }) => photos[id]).length };
};

module.exports = { RANKING_PHOTOS_PATH, refreshRankingPhotos };
