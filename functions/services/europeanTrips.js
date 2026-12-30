const { db } = require('../config');
const { ESPN_COMPETITIONS } = require('../constants/espnCompetitions');
const { CITIES, CLUB_CITIES } = require('../constants/europeanCities');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { fetchEspnJson } = require('./opponentAnalysis');
const { FIRST_SEASON, mapInBatches, toMeeting } = require('./pastMeetings');

/** What the site reads. */
const EUROPEAN_TRIPS_PATH = 'cache/europeanTrips';
/** Finished seasons and looked-up cities, which never change. */
const STATE_PATH = 'europeanTrips';
const FENERBAHCE_ESPN_ID = '436';
const WIKIDATA_URL = 'https://query.wikidata.org/sparql';
/** Keeps regions and islands of the same name out. */
const SETTLEMENT_WIKIDATA_ID = 'Q486972';
/** ESPN writes some cities the local way, such as Wien. */
const NAME_LANGUAGES = ['en', 'mul', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'nl', 'sv', 'cs', 'ro'];
const LOOKUP_TIMEOUT_MS = 30_000;
const EUROPEAN_LEAGUES = ESPN_COMPETITIONS.filter(({ group }) => group === 'europe').map(({ slug }) => slug);
/** UEFA's members, so that a namesake overseas is not taken for the city. */
const EUROPE = { south: 27, north: 72, west: -25, east: 80 };

const fetchSeasonTrips = async (seasonStartYear, fetchJson) => {
    const seasons = await mapInBatches(EUROPEAN_LEAGUES, async (league) => {
        const schedule = await fetchJson(`${league}/teams/${FENERBAHCE_ESPN_ID}/schedule?season=${seasonStartYear}`);
        return (schedule?.events || []).flatMap((event) => {
            const competition = event?.competitions?.[0];
            if (competition?.status?.type?.completed !== true) return [];
            const meeting = toMeeting(event, competition, league);
            if (!meeting || meeting.isHome) return [];
            const city = competition.venue?.address?.city || CLUB_CITIES[meeting.opponentId] || null;
            return [{ ...meeting, city }];
        });
    });
    return seasons.flat();
};

/** Turkish name and place of the largest European town with this name. */
const lookUpCity = async (city, fetchImpl) => {
    const query = `SELECT ?place ?people ?name WHERE {
  VALUES ?label { ${NAME_LANGUAGES.map((language) => `${JSON.stringify(city)}@${language}`).join(' ')} }
  ?item rdfs:label|skos:altLabel ?label; wdt:P625 ?place; wdt:P1082 ?people.
  FILTER EXISTS { ?item wdt:P31/wdt:P279* wd:${SETTLEMENT_WIKIDATA_ID} }
  OPTIONAL { ?item rdfs:label ?name FILTER(LANG(?name) = "tr") }
} ORDER BY DESC(?people) LIMIT 50`;
    const response = await fetchImpl(`${WIKIDATA_URL}?query=${encodeURIComponent(query)}`, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'FanHub/1.0' }
    }, LOOKUP_TIMEOUT_MS);
    if (!response.ok) throw new Error(`Wikidata responded ${response.status}`);
    for (const row of (await response.json())?.results?.bindings || []) {
        const [, lon, lat] = (row.place?.value || '').match(/^Point\((\S+) (\S+)\)$/)?.map(Number) || [];
        if (lat > EUROPE.south && lat < EUROPE.north && lon > EUROPE.west && lon < EUROPE.east) {
            return { name: row.name?.value || city, lat, lon };
        }
    }
    return null;
};

const locateCities = async (names, known, fetchImpl) => {
    const located = new Map();
    for (const name of names) {
        let place = CITIES[name] || known.find((entry) => entry.city === name) || null;
        if (!place) {
            try {
                place = await lookUpCity(name, fetchImpl);
            } catch (error) {
                console.warn(`City ${name} could not be looked up:`, error?.message || error);
            }
        }
        if (place) located.set(name, place);
        else console.warn(`City ${name} is left off the map`);
    }
    return located;
};

/** Caches our European away matches by city, the last trip first. */
const refreshEuropeanTrips = async ({
    seasonStartYear, database = db, fetchJson = fetchEspnJson, fetchImpl = fetchWithTimeout, now = Date.now()
}) => {
    const stored = (await database.ref(STATE_PATH).once('value')).val() || {};
    const trips = [];
    for (let season = FIRST_SEASON; season <= seasonStartYear; season += 1) {
        const saved = stored.seasons?.[season];
        if (saved) {
            trips.push(...Object.values(saved.trips || {}));
            continue;
        }
        const found = await fetchSeasonTrips(season, fetchJson);
        trips.push(...found);
        // A season without European matches is kept as well, or it would be asked for every day.
        if (season < seasonStartYear) await database.ref(`${STATE_PATH}/seasons/${season}`).set({ readAt: now, trips: found });
    }

    const known = Object.values(stored.cities || {});
    const located = await locateCities([...new Set(trips.map(({ city }) => city).filter(Boolean))], known, fetchImpl);
    const lookedUp = [...located].filter(([city]) => !CITIES[city]).map(([city, { name, lat, lon }]) => ({ city, name, lat, lon }));
    if (lookedUp.length > known.length) await database.ref(`${STATE_PATH}/cities`).set(lookedUp);

    const cities = new Map();
    const newestFirst = [...trips].sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());
    for (const { city, ...match } of newestFirst) {
        const place = located.get(city);
        if (!place) continue;
        const entry = cities.get(place.name) || { name: place.name, lat: place.lat, lon: place.lon, matches: [] };
        entry.matches.push(match);
        cities.set(place.name, entry);
    }
    const list = [...cities.values()];
    await database.ref(EUROPEAN_TRIPS_PATH).set({ sinceYear: FIRST_SEASON, updatedAt: now, cities: list });
    return list;
};

module.exports = { EUROPEAN_TRIPS_PATH, STATE_PATH, lookUpCity, refreshEuropeanTrips };
