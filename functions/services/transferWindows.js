const { db } = require('../config');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const {
    COUNTRIES, DAY_MS, OWN_COUNTRY, followFifa, isSameWindow, mergeWindows,
    parseFifaPage, parseTffAnnouncement, parseTffList, readOwnWindows
} = require('../utils/transferWindows');

/** What the site reads. */
const WINDOWS_PATH = 'cache/transferWindows';
/** The seasons the TFF has announced. */
const SEASONS_PATH = 'ops/transferWindows/seasons';
const FIFA_URL = 'https://inside.fifa.com/transfer-system/player-transfers';
const TFF_URL = 'https://www.tff.org/default.aspx';
/** Announced in May 2026, long gone from the first page of the TFF's list. */
const FIRST_SEASON = {
    2026: { id: 50633, windows: [{ opens: '2026-06-22', closes: '2026-09-04' }, { opens: '2027-01-01', closes: '2027-02-05' }] }
};
const KEEP_BEFORE_MS = 60 * DAY_MS;
const KEEP_AFTER_MS = 300 * DAY_MS;
/** The TFF announces a season in May or June. */
const ANNOUNCED_BY_MONTH = 7;

const fetchPage = async (url, fetchImpl, encoding = 'utf-8') => {
    const response = await fetchImpl(url);
    if (!response.ok) throw new Error(`${new URL(url).hostname} responded ${response.status}`);
    return new TextDecoder(encoding).decode(await response.arrayBuffer());
};

/** The seasons announced, or announced anew, since the last refresh. One that cannot be read does not stop the others. */
const loadNewSeasons = async (seasons, fetchImpl, attempt) => {
    const newest = parseTffList(await fetchPage(`${TFF_URL}?pageID=686`, fetchImpl, 'windows-1254'));
    const added = {};
    for (const [year, id] of Object.entries(newest)) {
        if (Number(seasons[year]?.id) >= id) continue;
        const windows = await attempt(fetchPage(`${TFF_URL}?pageID=687&ftxtID=${id}`, fetchImpl, 'windows-1254')
            .then((html) => parseTffAnnouncement(html, Number(year))));
        if (windows) added[year] = { id, windows };
    }
    return added;
};

/**
 * Saves when the transfer windows open and close. Türkiye's are shown only for
 * seasons the TFF has announced. A source that cannot be read leaves the last
 * good dates in place, and the error then reaches the health check.
 */
const refreshTransferWindows = async ({ database = db, fetchImpl = fetchWithTimeout, now = Date.now() } = {}) => {
    const errors = [];
    const attempt = (promise) => promise.catch((error) => { errors.push(error.message); return null; });
    const [storedSeasons, stored] = await Promise.all([SEASONS_PATH, WINDOWS_PATH].map(async (path) => (await database.ref(path).once('value')).val()));
    // v2.72.0 saved the first season without the announcement's number; the known one replaces it.
    const readable = Object.entries(storedSeasons || {}).filter(([, season]) => Array.isArray(season?.windows));
    const known = { ...FIRST_SEASON, ...Object.fromEntries(readable) };
    const [added, fifa] = await Promise.all([
        attempt(loadNewSeasons(known, fetchImpl, attempt)),
        attempt(fetchPage(FIFA_URL, fetchImpl).then(parseFifaPage))
    ]);

    const toDay = (time) => new Date(time).toISOString().slice(0, 10);
    const [today, oldest, newest] = [now, now - KEEP_BEFORE_MS, now + KEEP_AFTER_MS].map(toDay);
    const keepNear = (windows) => windows.filter(({ opens, closes }) => closes >= oldest && opens <= newest);

    const seasons = Object.fromEntries(Object.entries({ ...known, ...added })
        .map(([year, season]) => [year, { ...season, windows: followFifa(season.windows, fifa?.[OWN_COUNTRY]) }]));
    const countries = {};
    for (const code of COUNTRIES) {
        const saved = stored?.countries?.[code] || [];
        const windows = keepNear(code === OWN_COUNTRY ? readOwnWindows(seasons) : mergeWindows(saved, fifa?.[code]));
        if (windows.length > 0) countries[code] = windows;
        const isMissing = (window) => window.closes >= today && !(fifa[code] || []).some((other) => isSameWindow(window, other));
        // FIFA may list a season of ours later than the TFF announces it.
        const expected = code === OWN_COUNTRY ? readOwnWindows(seasons, true) : saved;
        if (fifa && expected.some(isMissing)) errors.push(`FIFA page misses a window of ${code}`);
    }
    await database.ref(SEASONS_PATH).set(seasons);
    await database.ref(WINDOWS_PATH).set({ updatedAt: now, countries });

    const year = new Date(now).getUTCFullYear();
    if (new Date(now).getUTCMonth() + 1 >= ANNOUNCED_BY_MONTH && !seasons[year]) errors.push(`No TFF announcement for ${year}`);
    if (errors.length > 0) throw new Error(errors.join('; '));
    return countries;
};

module.exports = { SEASONS_PATH, WINDOWS_PATH, refreshTransferWindows };
