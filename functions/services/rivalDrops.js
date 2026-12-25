const { admin, db } = require('../config');
const { asArray } = require('../utils/cardTracking');
const { isQuietTime } = require('../utils/quietHours');
const {
    buildRivalPush,
    getNextCheckAt,
    listDroppedRivals,
    parseLeagueMatch,
    pickReadyMatches
} = require('../utils/rivalDrops');
const { getSeasonStartYear } = require('../utils/seasonState');
const { addFeedItem } = require('./notificationFeed');
const { fetchEspnJson } = require('./opponentAnalysis');
const { findRecipients, sendToRecipients } = require('./pushDelivery');

const STATE_PATH = 'ops/rivalDrops';
const APP_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';
const HOUR_MS = 60 * 60 * 1000;
/** A result older than this is no news any more, even after a night or an ESPN outage. */
const NEWS_LIMIT_MS = 20 * HOUR_MS;
const REMEMBER_MS = 4 * 24 * HOUR_MS;

const readValue = async (database, path) => (await database.ref(path).once('value')).val();
const toUtcDay = (time) => new Date(time).toISOString().slice(0, 10).replace(/-/g, '');

const fetchMatches = async (query, fetchImpl) => {
    const data = await fetchEspnJson(`tur.1/scoreboard?${query}`, fetchImpl);
    return asArray(data?.events);
};

/** ESPN lists a season by calendar year; both halves are needed for the points. */
const fetchSeason = async (seasonStartYear, fetchImpl) => {
    const years = await Promise.all([seasonStartYear, seasonStartYear + 1]
        .map((year) => fetchMatches(`dates=${year}&limit=1000`, fetchImpl)));
    return years.flat()
        .filter((event) => Number(event?.season?.year) === seasonStartYear)
        .map(parseLeagueMatch)
        .filter(Boolean);
};

/** Points the league took off, from the table saved by the daily refresh. */
const loadDeductions = async (database, seasonStartYear) => {
    const rows = await readValue(database, `cache/dataSnapshots/${seasonStartYear}/standings/data/rows`);
    return Object.fromEntries(asArray(rows).map((row) => [
        String(row.team?.id),
        Math.min(0, Number(row.points) - 3 * Number(row.wins) - Number(row.draws)) || 0
    ]));
};

/**
 * Pushes the league results in which a rival dropped points. ESPN is only asked
 * every few hours, and at every run once a rival's match is about to end.
 */
const announceRivalDrops = async ({
    database = db,
    messaging = admin.messaging(),
    fetchImpl,
    now = Date.now()
} = {}) => {
    if (isQuietTime(now)) return null;
    const state = await readValue(database, STATE_PATH);
    if (now < Number(state?.nextCheckAt)) return null;

    // Yesterday's matches are included for a result that came in after midnight.
    const days = await Promise.all([now - 24 * HOUR_MS, now]
        .map((time) => fetchMatches(`dates=${toUtcDay(time)}`, fetchImpl)));
    const matches = [...new Map(days.flat().map(parseLeagueMatch).filter(Boolean)
        .map((match) => [match.id, match])).values()];
    const done = Object.fromEntries(Object.entries(state?.done || {})
        .filter(([, time]) => now - Number(time) < REMEMBER_MS));
    const ready = pickReadyMatches(matches, now).filter((match) => !done[match.id]);
    // The first run only takes note of what is over already.
    const news = state ? ready.filter((match) => (
        now - match.kickoffAt < NEWS_LIMIT_MS && listDroppedRivals(match).length > 0
    )) : [];

    let push = null;
    if (news.length > 0) {
        const seasonStartYear = getSeasonStartYear(new Date(now));
        const [season, deductions] = await Promise.all([
            fetchSeason(seasonStartYear, fetchImpl),
            loadDeductions(database, seasonStartYear)
        ]);
        // The day's list can be ahead of the season's.
        const merged = [...new Map([...season, ...matches].map((match) => [match.id, match])).values()];
        push = buildRivalPush({ ready: news, season: merged, deductions });
    }

    for (const match of ready) done[match.id] = now;
    await database.ref(STATE_PATH).set({ checkedAt: now, nextCheckAt: getNextCheckAt(matches, now), done });
    if (!push) return null;

    const { teamId, ...text } = push;
    const feedId = `rival-${news.map((match) => match.id).join('-')}`;
    await addFeedItem({
        id: feedId,
        kind: 'rival',
        title: text.title,
        body: text.body,
        url: APP_URL,
        ...(teamId ? { teamId } : {})
    }, { database, now });
    const recipients = findRecipients(await readValue(database, 'notifications'), 'rivalDrops');
    if (recipients.length > 0) {
        const result = await sendToRecipients({
            recipients,
            data: { ...text, url: APP_URL, type: 'rival-drop', feedId },
            database,
            messaging,
            now
        });
        console.log(`📉 Rival dropped points: sent=${result.sent} failed=${result.failed}`);
    }
    return text;
};

module.exports = { announceRivalDrops };
