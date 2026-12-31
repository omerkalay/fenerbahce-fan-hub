const { db, FENERBAHCE_ID, sleep } = require('../config');
const { ensureStoredImage } = require('./imageCache');
const { fetchEspnJson, toTeamKey } = require('./opponentAnalysis');
const { FORMER_PLAYERS_PATH } = require('./formerPlayers');
const { LEAGUE_KEEPERS_PATH } = require('./leagueKeepers');
const { PHOTO_STATE_PATH: STATE_PATH } = require('./opponentPlayers');
const { fetchSquad, findTeamByName, getLatestQuota } = require('./sofascore');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { hasSpareQuota } = require('../utils/requestQuota');
const { findUniquePlayer } = require('../utils/playerNameMatch');

/** What the site reads: ESPN player id to the id of a stored photo. */
const RANKING_PHOTOS_PATH = 'cache/rankingPhotos';
const WIKIDATA_URL = 'https://query.wikidata.org/sparql';
const FENERBAHCE_ESPN_ID = '436';
const LEAGUE = 'tur.1';
/** The site lists ten players of each ranking. */
const RANKING_SIZE = 10;
const RECHECK_MS = 30 * 24 * 60 * 60 * 1000;
const PHOTO_DELAY_MS = 250;
/** What does not fit in one run goes on the next day. */
const TIME_LIMIT_MS = 200_000;
/** Left untouched for the site's own calls: a fixed rest, and this many for each day until the quota renews. */
const QUOTA_RESERVE = { fixed: 20, perDay: 12 };

const readLeaders = (statistics) => (Array.isArray(statistics?.stats) ? statistics.stats : [])
    .map((stat) => (stat?.leaders || []).map(({ athlete } = {}) => ({
        id: String(athlete?.id || ''),
        name: String(athlete?.displayName || ''),
        teamId: String(athlete?.team?.id || ''),
        teamName: String(athlete?.team?.displayName || '')
    })));

/** Our former players. Their clubs are spread over many leagues, so the rest of those squads is never asked for. */
const readFormerPlayers = async ({ seasonStartYear, database }) => {
    const former = (await database.ref(FORMER_PLAYERS_PATH).once('value')).val();
    return former?.seasonStartYear === seasonStartYear
        ? (former.players || []).map(({ id, name, teamId, teamName }) => ({ id, name, teamId, teamName, former: true }))
        : [];
};

/** Other clubs' players the site lists in the scorer, assist and keeper rankings; `all` adds the ones after them. */
const collectPlayers = async ({ seasonStartYear, europeSlug, all, database, fetchJson }) => {
    const rankings = (await Promise.all([LEAGUE, europeSlug].filter(Boolean).map((slug) => (
        fetchJson(`${slug}/statistics?season=${seasonStartYear}`).then(readLeaders, (error) => {
            console.warn(`Ranking of ${slug} could not be read:`, error?.message || error);
            return [];
        })
    )))).flat();
    const keepers = (await database.ref(LEAGUE_KEEPERS_PATH).once('value')).val();
    if (keepers?.seasonStartYear === seasonStartYear) rankings.push(keepers.keepers || []);
    const players = [
        ...rankings.flatMap((ranking) => ranking.slice(0, RANKING_SIZE)),
        ...await readFormerPlayers({ seasonStartYear, database }),
        ...(all ? rankings.flatMap((ranking) => ranking.slice(RANKING_SIZE)) : [])
    ].filter((player) => /^\d+$/.test(player.id) && player.name && player.teamId && player.teamId !== FENERBAHCE_ESPN_ID);
    // Of a player listed twice the first entry stays.
    return [...new Map([...players].reverse().map((player) => [player.id, player])).values()].reverse();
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
 * fetched once and only from quota that nothing else needs, so later runs only
 * ask for new names. Without a photo the site shows the club's crest.
 */
const refreshRankingPhotos = async ({
    seasonStartYear,
    europeSlug = null,
    events = [],
    matches = events,
    deadline: runDeadline = Infinity,
    database = db,
    fetchJson = fetchEspnJson,
    fetchImpl = fetchWithTimeout,
    loadSquad = fetchSquad,
    searchTeam = findTeamByName,
    storePhoto = ensureStoredImage,
    readQuota = getLatestQuota,
    delayMs = PHOTO_DELAY_MS,
    now = Date.now()
}) => {
    const stateRef = database.ref(STATE_PATH);
    const photosRef = database.ref(RANKING_PHOTOS_PATH);
    // Known SofaScore ids, squads and stored photos, so nothing is asked for twice. Until `fillUntil`,
    // a time set by hand, spare quota also goes to players the rankings do not list yet.
    const state = (await stateRef.once('value')).val() || {};
    const filling = now < Number(state.fillUntil);
    const wanted = await collectPlayers({ seasonStartYear, europeSlug, all: filling, database, fetchJson });
    if (wanted.length === 0) return null;
    const players = { ...state.players };
    const teams = { ...state.teams };
    const stored = { ...state.stored };
    const photos = { ...(await photosRef.once('value')).val() };
    const save = () => Promise.all([stateRef.update({ players, teams, stored }), photosRef.set(photos)]);

    const deadline = Math.min(runDeadline, Date.now() + TIME_LIMIT_MS);
    const canFetch = () => Date.now() < deadline && hasSpareQuota(readQuota(), now, QUOTA_RESERVE, matches);
    const isDue = (checkedAt) => now - (Number(checkedAt) || 0) >= RECHECK_MS;
    const pause = () => (delayMs > 0 ? sleep(delayMs) : null);

    const unknown = wanted.filter(({ id }) => !players[id]?.imageId && isDue(players[id]?.checkedAt));
    if (unknown.length > 0) {
        try {
            const found = await fetchWikidataIds(unknown.map(({ id }) => id), fetchImpl);
            for (const { id } of unknown) players[id] = { imageId: found.get(id) || null, checkedAt: now };
        } catch (error) {
            console.warn('Player ids could not be read from Wikidata:', error?.message || error);
        }
    }

    /** Reads a club's squad unless that was done or tried less than a month ago. */
    const refreshSquad = async ({ teamId, teamName }) => {
        const team = teams[teamId] || {};
        if (!isDue(team.checkedAt) || !canFetch()) return;
        // Saved for failures too, so a broken club cannot use up the quota.
        teams[teamId] = { ...team, checkedAt: now };
        try {
            const id = team.id || findTeamId(teamName, events) || await searchTeam(teamName);
            if (!id) return;
            teams[teamId].id = id;
            teams[teamId].squad = (await loadSquad(id)).map((player) => ({ id: String(player.id), name: player.name }));
        } catch (error) {
            console.warn(`Squad of ${teamName} failed:`, error?.message || error);
        }
        await pause();
    };

    const store = async (imageId) => {
        if (stored[imageId]) return true;
        try {
            if (await storePhoto('player', imageId, { canFetch, now })) stored[imageId] = true;
        } catch (error) {
            console.warn(`Ranking photo failed for ${imageId}:`, error?.message || error);
        }
        await pause();
        return stored[imageId] === true;
    };

    for (const player of wanted) {
        if (!players[player.id]?.imageId) {
            const find = () => findUniquePlayer(player.name, teams[player.teamId]?.squad || []);
            let match = find();
            if (!match) {
                await refreshSquad(player);
                match = find();
            }
            if (match) players[player.id] = { imageId: match.id, checkedAt: now };
        }
        const imageId = players[player.id]?.imageId;
        if (imageId && await store(imageId)) photos[player.id] = imageId;
        else if (!canFetch()) break;
    }
    await save();

    // With quota to use up, the rest of these clubs' squads follow.
    const clubs = [...new Map(wanted.filter((player) => !player.former).map((player) => [player.teamId, player])).values()];
    for (const club of filling ? clubs : []) {
        if (!canFetch()) break;
        if (!teams[club.teamId]?.squad) await refreshSquad(club);
        for (const { id } of teams[club.teamId]?.squad || []) {
            if (!canFetch()) break;
            await store(id);
        }
    }
    await save();

    return {
        players: wanted.length,
        listed: wanted.filter(({ id }) => photos[id]).length,
        stored: Object.keys(stored).length,
        quotaLeft: readQuota()?.remaining ?? null
    };
};

module.exports = {
    RANKING_PHOTOS_PATH,
    RANKING_PHOTOS_STATE_PATH: STATE_PATH,
    RANKING_QUOTA_RESERVE: QUOTA_RESERVE,
    findTeamId,
    refreshRankingPhotos
};
