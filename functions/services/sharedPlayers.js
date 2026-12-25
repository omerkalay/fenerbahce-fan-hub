const { db } = require('../config');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { parseClubPlayers, findSharedPlayers } = require('../utils/sharedPlayers');

const CLUB_PLAYERS_PATH = 'clubPlayers';
const WIKIDATA_URL = 'https://query.wikidata.org/sparql';
const FENERBAHCE_WIKIDATA_ID = 'Q6601875';
// The list changes a few times a year and the query is a heavy one.
const REFRESH_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 20 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 65_000;
const MIN_EXPECTED_PLAYERS = 200;

// The full statement path is needed: wdt: skips Fenerbahçe when another club is marked as preferred.
const QUERY = `SELECT ?player ?name ?known ?club ?clubTr ?clubEn ?start ?end WHERE {
  ?player p:P54/ps:P54 wd:${FENERBAHCE_WIKIDATA_ID}; wikibase:sitelinks ?known; p:P54 ?spell.
  ?spell ps:P54 ?club; pq:P580 ?start.
  OPTIONAL { ?spell pq:P582 ?end }
  OPTIONAL { ?club rdfs:label ?clubTr FILTER(LANG(?clubTr) = "tr") }
  OPTIONAL { ?club rdfs:label ?clubEn FILTER(LANG(?clubEn) = "en") }
  OPTIONAL { ?player rdfs:label ?nameTr FILTER(LANG(?nameTr) = "tr") }
  OPTIONAL { ?player rdfs:label ?nameEn FILTER(LANG(?nameEn) = "en") }
  BIND(COALESCE(?nameTr, ?nameEn) AS ?name)
}`;

const fetchClubPlayers = async (fetchImpl) => {
    const response = await fetchImpl(`${WIKIDATA_URL}?query=${encodeURIComponent(QUERY)}`, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'FanHub/1.0' }
    }, REQUEST_TIMEOUT_MS);
    if (!response.ok) throw new Error(`Wikidata responded ${response.status}`);
    const players = parseClubPlayers((await response.json())?.results?.bindings, FENERBAHCE_WIKIDATA_ID);
    // A cut answer must not replace the full list.
    if (players.length < MIN_EXPECTED_PLAYERS) throw new Error(`Wikidata listed only ${players.length} players`);
    return players;
};

/** The stored player list, renewed once a month. An old list stays in use when Wikidata does not answer. */
const loadClubPlayers = async ({ database, fetchImpl, now }) => {
    const ref = database.ref(CLUB_PLAYERS_PATH);
    const stored = (await ref.once('value')).val();
    if (now < (stored?.nextRefreshAt || 0)) return stored.players || [];
    try {
        const players = await fetchClubPlayers(fetchImpl);
        await ref.set({ nextRefreshAt: now + REFRESH_INTERVAL_MS, players });
        return players;
    } catch (error) {
        console.warn('Club player list refresh failed:', error?.message || error);
        await ref.child('nextRefreshAt').set(now + RETRY_INTERVAL_MS);
        return stored?.players || [];
    }
};

/** Adds the players who wore both shirts to the cached opponent analysis. */
const refreshSharedPlayers = async ({ analysis, squad, database = db, fetchImpl = fetchWithTimeout, now = Date.now() }) => {
    if (!analysis?.opponent?.name) return 0;
    const players = await loadClubPlayers({ database, fetchImpl, now });
    const shared = findSharedPlayers({
        players,
        opponentName: analysis.opponent.name,
        squad: Array.isArray(squad) ? squad : []
    });
    await database.ref('cache/opponentAnalysis/sharedPlayers').set(shared.length > 0 ? shared : null);
    return shared.length;
};

module.exports = { CLUB_PLAYERS_PATH, refreshSharedPlayers };
