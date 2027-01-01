const { db } = require('../config');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { DAY_MS, OWN_COUNTRY, followFifa, parseFifaPage, parseTffAnnouncement, parseTffList, readOwnWindows } = require('../utils/transferWindows');

/** What the site reads. */
const WINDOWS_PATH = 'cache/transferWindows';
/** The seasons the TFF has announced. */
const SEASONS_PATH = 'ops/transferWindows/seasons';
const FIFA_URL = 'https://inside.fifa.com/transfer-system/player-transfers';
const TFF_URL = 'https://www.tff.org/default.aspx';
/** Announced in May 2026, long gone from the first page of the TFF's list. */
const FIRST_SEASON = { 2026: [{ opens: '2026-06-22', closes: '2026-09-04' }, { opens: '2027-01-01', closes: '2027-02-05' }] };
const KEEP_BEFORE_MS = 60 * DAY_MS;
const KEEP_AFTER_MS = 300 * DAY_MS;
/** The TFF announces a season in May or June. */
const ANNOUNCED_BY_MONTH = 7;

const fetchPage = async (url, fetchImpl, encoding = 'utf-8') => {
    const response = await fetchImpl(url);
    if (!response.ok) throw new Error(`${new URL(url).hostname} responded ${response.status}`);
    return new TextDecoder(encoding).decode(await response.arrayBuffer());
};

const loadNewSeasons = async (seasons, fetchImpl) => {
    const listed = parseTffList(await fetchPage(`${TFF_URL}?pageID=686`, fetchImpl, 'windows-1254'));
    const added = {};
    for (const { seasonStartYear, id } of listed) {
        if (seasons[seasonStartYear] || added[seasonStartYear]) continue;
        const html = await fetchPage(`${TFF_URL}?pageID=687&ftxtID=${id}`, fetchImpl, 'windows-1254');
        added[seasonStartYear] = parseTffAnnouncement(html, seasonStartYear);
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
    const known = { ...FIRST_SEASON, ...storedSeasons };
    const [added, fifa] = await Promise.all([
        attempt(loadNewSeasons(known, fetchImpl)),
        attempt(fetchPage(FIFA_URL, fetchImpl).then(parseFifaPage))
    ]);

    const oldest = new Date(now - KEEP_BEFORE_MS).toISOString().slice(0, 10);
    const newest = new Date(now + KEEP_AFTER_MS).toISOString().slice(0, 10);
    const keepNear = (windows) => windows.filter(({ opens, closes }) => closes >= oldest && opens <= newest);

    const seasons = Object.fromEntries(Object.entries({ ...known, ...added })
        .map(([year, windows]) => [year, followFifa(windows, fifa?.[OWN_COUNTRY])]));
    const countries = Object.fromEntries(Object.entries({ ...stored?.countries, ...fifa, [OWN_COUNTRY]: readOwnWindows(seasons) })
        .map(([code, windows]) => [code, keepNear(windows)])
        .filter(([, windows]) => windows.length > 0));
    await database.ref(SEASONS_PATH).set(seasons);
    await database.ref(WINDOWS_PATH).set({ updatedAt: now, countries });

    const today = new Date(now);
    const year = today.getUTCFullYear();
    if (today.getUTCMonth() + 1 >= ANNOUNCED_BY_MONTH && !seasons[year]) errors.push(`No TFF announcement for ${year}`);
    if (errors.length > 0) throw new Error(errors.join('; '));
    return countries;
};

module.exports = { SEASONS_PATH, WINDOWS_PATH, refreshTransferWindows };
