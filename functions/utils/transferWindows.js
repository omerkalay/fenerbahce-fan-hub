const DAY_MS = 24 * 60 * 60 * 1000;
const OWN_COUNTRY = 'TUR';
/** FIFA's codes of the countries on the list; the site has the same ones in src/utils/transferWindows.ts. */
const COUNTRIES = Object.freeze([OWN_COUNTRY, 'KSA', 'QAT', 'ENG', 'ESP', 'ITA', 'GER', 'FRA', 'NED', 'POR', 'RUS', 'BRA', 'USA']);
const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const MIN_LENGTH_DAYS = 7;
const MAX_LENGTH_DAYS = 150;
/** Two dates this close speak of the same window. */
const SAME_WINDOW_DAYS = 45;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** NaN for a day that is not on the calendar, such as 31 February. */
const toTime = (day) => {
    const time = DAY_PATTERN.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
    return Number.isFinite(time) && new Date(time).toISOString().startsWith(day) ? time : NaN;
};
const daysBetween = (from, to) => (toTime(to) - toTime(from)) / DAY_MS;

const isWindow = ({ opens, closes }) => {
    const length = daysBetween(opens, closes);
    return length >= MIN_LENGTH_DAYS && length <= MAX_LENGTH_DAYS;
};

/** A country can list two leagues at once; the window that is open longest counts. */
const joinOverlaps = (windows) => windows
    .sort((left, right) => left.closes.localeCompare(right.closes))
    .filter((window, index, sorted) => !(sorted[index + 1] && sorted[index + 1].opens <= window.closes));

const findAssociations = (value, found = new Map()) => {
    if (Array.isArray(value)) value.forEach((item) => findAssociations(item, found));
    else if (value && typeof value === 'object') {
        if (COUNTRIES.includes(value.associationId) && Array.isArray(value.data)) {
            if (!found.has(value.associationId)) found.set(value.associationId, value.data);
        } else Object.values(value).forEach((item) => findAssociations(item, found));
    }
    return found;
};

/** The men's professional windows in FIFA's page, by country. Throws when the page no longer looks as it did. */
const parseFifaPage = (html) => {
    const json = String(html).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    if (!json) throw new Error('FIFA page has no data');
    const countries = {};
    for (const [code, groups] of findAssociations(JSON.parse(json))) {
        const windows = groups
            .filter((group) => group?.type === "Men's professional")
            .flatMap((group) => (Array.isArray(group.timelineItems) ? group.timelineItems : []))
            .filter((item) => /(first|second)Registration$/.test(item?.id))
            .map((item) => ({ opens: String(item.startDate).slice(0, 10), closes: String(item.endDate).slice(0, 10) }))
            .filter(isWindow);
        if (windows.length > 0) countries[code] = joinOverlaps(windows);
    }
    if (Object.keys(countries).length < COUNTRIES.length / 2) throw new Error(`FIFA page lists only ${Object.keys(countries).length} of our countries`);
    return countries;
};

/** The TFF writes some letters as they are and some as codes, even on one page. */
const ENTITIES = { nbsp: ' ', uuml: 'ü', Uuml: 'Ü', ouml: 'ö', Ouml: 'Ö', ccedil: 'ç', Ccedil: 'Ç' };
const toText = (html) => String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d{1,5});/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&([a-z]+);/gi, (entity, name) => ENTITIES[name] ?? entity)
    .replace(/\s+/g, ' ');

/**
 * The TFF's newest announcement of professional windows by season, such as
 * `{ 2026: 50633 }`. Amateur ones have another title. Throws when the page is
 * not the list of announcements.
 */
const parseTffList = (html) => {
    const links = [...String(html).matchAll(/<a[^>]*ftxtID=(\d+)[^>]*>([^<]*)/gi)];
    if (links.length === 0) throw new Error('TFF page lists no announcements');
    const newest = {};
    for (const [, id, title] of links) {
        const year = toText(title).match(/^\s*(\d{4})\s*-\s*\d{4} (?:Futbol )?Sezonu Transfer ve Tescil Dönemleri/i)?.[1];
        if (year) newest[year] = Math.max(newest[year] || 0, Number(id));
    }
    return newest;
};

const toDay = (day, month, year) => {
    const index = MONTHS.indexOf(month.toLocaleLowerCase('tr'));
    return index < 0 ? '' : `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
};

/** The summer and winter window in one TFF announcement. Throws unless both are there and fit the season. */
const parseTffAnnouncement = (html, seasonStartYear) => {
    const date = '(\\d{1,2}) (\\p{L}+) (\\d{4}) tarihinde';
    const windows = [...toText(html).matchAll(new RegExp(`${date} başlayıp ?,? ?${date} sona er`, 'giu'))]
        .map(([, ...parts]) => ({ opens: toDay(...parts.slice(0, 3)), closes: toDay(...parts.slice(3, 6)) }));
    const [summer, winter] = windows;
    const fits = windows.length === 2 && windows.every(isWindow)
        && summer.closes.startsWith(`${seasonStartYear}-`) && winter.closes.startsWith(`${seasonStartYear + 1}-`);
    if (!fits) throw new Error(`TFF announcement for ${seasonStartYear} could not be read`);
    return windows;
};

const isSameWindow = (left, right) => Math.abs(daysBetween(left.closes, right.closes)) <= SAME_WINDOW_DAYS;

/**
 * Adds today's windows of a country to the saved ones. A window that is missing
 * today stays as it was, because a half-filled page is no reason to forget it.
 */
const mergeWindows = (saved = [], current = []) => [
    ...saved.filter((window) => !current.some((other) => isSameWindow(window, other) || (other.opens <= window.closes && window.opens <= other.closes))),
    ...current
].sort((left, right) => left.closes.localeCompare(right.closes));

/**
 * Brings an announced season up to date with FIFA. FIFA has the later changes,
 * but also rough dates from before the announcement, so its first and its last
 * day each count only once they have been the same as the TFF's.
 */
const followFifa = (windows, fifaWindows = []) => windows.map((window) => {
    const match = fifaWindows.find((other) => isSameWindow(window, other));
    if (!match) return window;
    const agreed = {
        opens: Boolean(window.agreed?.opens) || match.opens === window.opens,
        closes: Boolean(window.agreed?.closes) || match.closes === window.closes
    };
    const latest = {
        opens: agreed.opens ? match.opens : window.opens,
        closes: agreed.closes ? match.closes : window.closes
    };
    return { ...window, agreed, latest };
});

/** The windows of all announced seasons, or only those that FIFA has confirmed before. */
const readOwnWindows = (seasons, onlyConfirmed = false) => Object.values(seasons)
    .flatMap(({ windows }) => windows)
    .filter(({ agreed }) => !onlyConfirmed || agreed?.closes)
    .map(({ opens, closes, latest }) => latest || { opens, closes })
    .sort((left, right) => left.closes.localeCompare(right.closes));

module.exports = {
    COUNTRIES, DAY_MS, OWN_COUNTRY, followFifa, isSameWindow, mergeWindows,
    parseFifaPage, parseTffAnnouncement, parseTffList, readOwnWindows
};
