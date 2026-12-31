const { FENERBAHCE_ID, IMAGE_USER_AGENT, getApiHost, getSofascoreHeaders } = require('../config');
const { readRapidApiQuota } = require('../utils/healthChecks');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { detectImageType, readLimitedBody } = require('../utils/imageFile');

// What the RapidAPI calls in this run saw, saved to ops/health/sofascore by
// flushSofascoreHealth so the admin health check can read it.
let healthReport = {};

/**
 * fetch() for RapidAPI SofaScore routes that remembers the quota headers and,
 * for data routes, whether the call worked.
 */
const sofascoreFetch = async (url, init, { endpoint, trackOutcome = true } = {}) => {
    let response;
    try {
        response = await fetchWithTimeout(url, init);
    } catch (error) {
        if (trackOutcome) {
            healthReport = {
                ...healthReport,
                lastFailureAt: Date.now(),
                lastStatus: null,
                lastError: String(error?.name || 'network-error').slice(0, 60),
                lastEndpoint: endpoint || null
            };
        }
        throw error;
    }
    const quota = readRapidApiQuota(response.headers);
    if (quota) healthReport = { ...healthReport, quota: { ...quota, updatedAt: Date.now() } };
    if (trackOutcome) {
        healthReport = response.ok
            ? { ...healthReport, lastSuccessAt: Date.now() }
            : {
                ...healthReport,
                lastFailureAt: Date.now(),
                lastStatus: response.status,
                lastError: null,
                lastEndpoint: endpoint || null
            };
    }
    return response;
};

/** The quota as the latest RapidAPI answer of this run stated it; null before the first one. */
const getLatestQuota = () => healthReport.quota || null;

/** Saves what this run's SofaScore calls saw, then starts a fresh report. */
const flushSofascoreHealth = async (database) => {
    const report = healthReport;
    healthReport = {};
    if (Object.keys(report).length === 0) return false;
    await database.ref('ops/health/sofascore').update(report);
    return true;
};

const listEvents = (data) => (Array.isArray(data?.events) ? data.events : []);
/** Whether a match can be shown; an entry without teams or a kickoff cannot. */
const isReadableEvent = (event) => Boolean(
    event?.id && Number(event.startTimestamp) > 0 && event.homeTeam?.id && event.awayTeam?.id
);
const readEvents = (data) => listEvents(data).filter(isReadableEvent);

/** Upcoming matches, and how many entries of the answer were too broken to read. */
const fetchNextMatches = async () => {
    const response = await sofascoreFetch(
        `https://${getApiHost()}/teams/get-next-matches?teamId=${FENERBAHCE_ID}`,
        { headers: getSofascoreHeaders() },
        { endpoint: 'next-matches' }
    );
    if (!response.ok) {
        throw new Error(`Match fetch failed: ${response.status}`);
    }
    const data = await response.json();
    const events = readEvents(data);
    return { events, brokenCount: listEvents(data).length - events.length };
};

const fetchLastMatches = async (pageIndex = 0) => {
    const response = await sofascoreFetch(
        `https://${getApiHost()}/teams/get-last-matches?teamId=${FENERBAHCE_ID}&pageIndex=${pageIndex}`,
        { headers: getSofascoreHeaders() },
        { endpoint: 'last-matches' }
    );
    if (!response.ok) {
        throw new Error(`Last match fetch failed: ${response.status}`);
    }
    return readEvents(await response.json());
};

const fetchSquad = async (teamId = FENERBAHCE_ID) => {
    const response = await sofascoreFetch(
        `https://${getApiHost()}/teams/get-squad?teamId=${encodeURIComponent(teamId)}`,
        { headers: getSofascoreHeaders() },
        { endpoint: 'squad' }
    );
    if (!response.ok) {
        throw new Error(`Squad fetch failed: ${response.status}`);
    }
    const data = await response.json();
    // An empty answer must not replace the squad every screen depends on.
    if (!Array.isArray(data.players) || data.players.length === 0) {
        throw new Error('Squad fetch returned no players');
    }
    return data.players.map(item => ({
        id: item.player.id,
        name: item.player.name || 'Unknown',
        position: item.player.position || null,
        number: item.player.jerseyNumber || null,
        country: item.player.country?.name || null,
        marketValue: item.player.proposedMarketValue || null,
        contractUntil: Number(item.player.contractUntilTimestamp) * 1000 || null
    }));
};

/** The id of the men's football club a name most likely means; null when the search finds none. */
const findTeamByName = async (name) => {
    const response = await sofascoreFetch(
        `https://${getApiHost()}/teams/search?name=${encodeURIComponent(name)}`,
        { headers: getSofascoreHeaders() },
        { endpoint: 'team-search', trackOutcome: false }
    );
    if (!response.ok) throw new Error(`Team search failed: ${response.status}`);
    const data = await response.json();
    // The best known club comes first; reserve and youth sides carry a mark after the name.
    const club = (data.teams || []).find((team) => (
        team?.id
        && (!team.sport?.slug || team.sport.slug === 'football')
        && team.gender !== 'F'
        && !/\b(U\d{2}|II|B|Women)$/i.test(team.name || '')
    ));
    return club ? String(club.id) : null;
};

const IMAGE_ACCEPT = 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8';
/** Player photos and crests are far below this. */
const MAX_IMAGE_BYTES = 1024 * 1024;
const RAPIDAPI_IMAGE_ENDPOINTS = {
    player: { route: '/players/get-image', param: 'playerId' },
    team: { route: '/teams/get-logo', param: 'teamId' }
};

const getImageHeaders = () => ({
    'User-Agent': IMAGE_USER_AGENT,
    'Accept': IMAGE_ACCEPT
});

const readImageResponse = async (response, type, id, source) => {
    if (!response.ok) {
        console.warn(`${source} image fetch failed for ${type}/${id}: ${response.status}`);
        return null;
    }

    if (response.status === 204) {
        console.warn(`${source} image fetch returned no content for ${type}/${id}`);
        return null;
    }

    const contentType = response.headers.get('content-type') || 'image/png';
    if (!contentType.startsWith('image/')) {
        console.warn(`${source} image fetch returned non-image content for ${type}/${id}: ${contentType}`);
        return null;
    }

    const buffer = await readLimitedBody(response, MAX_IMAGE_BYTES);
    // What the file is, not what the answer calls it.
    const imageType = buffer && detectImageType(buffer);
    if (!imageType) {
        console.warn(`${source} image fetch returned no usable picture for ${type}/${id}`);
        return null;
    }

    return {
        contentType: imageType,
        source,
        buffer
    };
};

/** The picture of a player or a team; null when the source has none. */
const fetchImage = async (type, id) => {
    const endpoint = RAPIDAPI_IMAGE_ENDPOINTS[type];
    if (!endpoint) return null;

    const imageUrl = new URL(`https://${getApiHost()}${endpoint.route}`);
    imageUrl.searchParams.set(endpoint.param, id);
    // A missing picture is not an outage, so only the quota is recorded here.
    const response = await sofascoreFetch(imageUrl, {
        redirect: 'follow',
        headers: {
            ...getSofascoreHeaders(),
            ...getImageHeaders()
        }
    }, { trackOutcome: false });

    return readImageResponse(response, type, id, 'RapidAPI SofaScore');
};

const fetchMatchData = async (route, eventId, endpoint) => {
    const response = await sofascoreFetch(
        `https://${getApiHost()}/matches/${route}?matchId=${encodeURIComponent(eventId)}`,
        { headers: getSofascoreHeaders() },
        { endpoint }
    );
    if (!response.ok) throw new Error(`Match ${endpoint} fetch failed: ${response.status}`);
    return response.json();
};

const fetchMatchLineups = (eventId) => fetchMatchData('get-lineups', eventId, 'lineups');
const fetchMatchDetail = async (eventId) => {
    const data = await fetchMatchData('detail', eventId, 'detail');
    return data?.event || data;
};
const fetchMatchIncidents = (eventId) => fetchMatchData('get-incidents', eventId, 'incidents');

/**
 * Returns Fenerbahçe player ratings for a SofaScore event keyed by shirt number.
 * An empty map means ratings are not available yet.
 */
const fetchFenerbahceRatings = async (eventId, fenerbahceSide) => {
    if (!eventId || (fenerbahceSide !== 'home' && fenerbahceSide !== 'away')) return new Map();
    const data = await fetchMatchLineups(eventId);
    const ratings = new Map();
    for (const entry of data?.[fenerbahceSide]?.players || []) {
        const jersey = String(entry?.shirtNumber ?? entry?.jerseyNumber ?? entry?.player?.jerseyNumber ?? '').trim();
        const rating = Number(entry?.statistics?.rating);
        if (jersey && Number.isFinite(rating) && rating > 0) ratings.set(jersey, rating);
    }
    return ratings;
};

module.exports = {
    fetchFenerbahceRatings,
    fetchMatchDetail,
    fetchMatchLineups,
    fetchMatchIncidents,
    fetchNextMatches,
    fetchLastMatches,
    fetchSquad,
    findTeamByName,
    fetchImage,
    getLatestQuota,
    flushSofascoreHealth
};
