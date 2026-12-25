const { admin, db } = require('../config');
const { asArray } = require('../utils/cardTracking');
const {
    SHOW_AFTER_MS,
    SHOW_BEFORE_MS,
    applySummary,
    buildNationalGoalAlert,
    isDue,
    isGivenUp,
    listOurEntries,
    nameSquadAthletes,
    nextCheckTime,
    parseFixture,
    parseNationalSummary
} = require('../utils/nationalMatches');
const { isQuietTime } = require('../utils/quietHours');
const { addFeedItem } = require('./notificationFeed');
const { fetchEspnJson } = require('./opponentAnalysis');
const { findRecipients, sendToRecipients } = require('./pushDelivery');

const MATCHES_PATH = 'cache/nationalMatches';
const STATE_PATH = 'ops/nationalMatches';
const APP_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';
const FETCH_CONCURRENCY = 4;
const LAST_MATCHES_READ = 3;

const mapInBatches = async (items, task) => {
    const results = [];
    for (let index = 0; index < items.length; index += FETCH_CONCURRENCY) {
        results.push(...await Promise.all(items.slice(index, index + FETCH_CONCURRENCY).map(async (item) => {
            try {
                return await task(item);
            } catch (error) {
                console.error('National match read failed:', error?.message || error);
                return null;
            }
        })));
    }
    return results;
};

const fetchSummary = (match, fetchImpl) => fetchEspnJson(`${match.league}/summary?event=${match.id}`, fetchImpl);

/** Our players in a national team's latest match squad, shown until the new lineup is out. */
const fetchLastSquad = async (teamId, ourPlayers, { fetchImpl, now }) => {
    const schedule = await fetchEspnJson(`all/teams/${teamId}/schedule`, fetchImpl);
    const played = asArray(schedule?.events)
        .filter((event) => event.competitions?.[0]?.status?.type?.completed)
        .map(parseFixture)
        .filter((match) => match && match.date < now)
        .sort((left, right) => right.date - left.date)
        .slice(0, LAST_MATCHES_READ);
    for (const match of played) {
        const summary = await fetchSummary(match, fetchImpl);
        const hasSquad = asArray(summary?.rosters).some((team) => String(team.team?.id) === teamId && asArray(team.roster).length > 0);
        if (!hasSquad) continue;
        return listOurEntries(summary, ourPlayers)
            .filter((item) => item.teamId === teamId)
            .map(({ entry }) => ({ id: String(entry.athlete.id), name: ourPlayers[String(entry.athlete.id)], teamId }));
    }
    return [];
};

/**
 * Runs with the daily refresh. Finds the coming matches of the countries our
 * players belong to and re-reads the ones just played. Outside international
 * breaks it only asks ESPN for each country's fixtures and stores nothing.
 */
const refreshNationalMatches = async ({ squad, database = db, fetchImpl, now = Date.now() }) => {
    const roster = await fetchEspnJson('tur.1/teams/436/roster', fetchImpl);
    const athletes = asArray(roster?.athletes);
    if (athletes.length === 0) throw new Error('ESPN squad is empty');
    const ourPlayers = nameSquadAthletes(athletes, squad);

    // A friendly can bring any two countries together, so this list has every national team.
    const teams = await fetchEspnJson('fifa.friendly/teams?limit=500', fetchImpl);
    const countries = new Set(athletes.map((athlete) => athlete.citizenship).filter(Boolean));
    const teamIds = asArray(teams?.sports?.[0]?.leagues?.[0]?.teams)
        .filter(({ team }) => countries.has(team?.displayName))
        .map(({ team }) => String(team.id));

    const isListed = (match) => match.date > now - SHOW_AFTER_MS && match.date < now + SHOW_BEFORE_MS;
    const fixtures = new Map();
    const failedTeams = new Set();
    await mapInBatches(teamIds, async (teamId) => {
        try {
            const schedule = await fetchEspnJson(`all/teams/${teamId}/schedule?fixture=true`, fetchImpl);
            for (const match of asArray(schedule?.events).map(parseFixture)) {
                if (match && match.date > now && isListed(match)) fixtures.set(match.id, match);
            }
        } catch (error) {
            failedTeams.add(teamId);
            throw error;
        }
    });

    const stored = (await database.ref(MATCHES_PATH).once('value')).val()?.matches || {};
    const matches = {};
    // What our players took part in stays for the totals of the whole break.
    for (const match of asArray(stored)) {
        if (match.done && match.hasLineup && !match.players) continue;
        const isStarted = match.date <= now;
        const isUnread = failedTeams.has(match.home.id) || failedTeams.has(match.away.id);
        if (isStarted || isUnread) matches[match.id] = match;
    }

    const knownTeams = teamIds.filter((teamId) => [...fixtures.values()].some((match) => match.home.id === teamId || match.away.id === teamId));
    const lastSquads = new Map();
    await mapInBatches(knownTeams, async (teamId) => {
        lastSquads.set(teamId, await fetchLastSquad(teamId, ourPlayers, { fetchImpl, now }));
    });
    for (const match of fixtures.values()) {
        matches[match.id] = {
            ...match,
            expected: [match.home.id, match.away.id].flatMap((teamId) => lastSquads.get(teamId) || [])
        };
    }

    if (!Object.values(matches).some(isListed)) {
        await Promise.all([database.ref(MATCHES_PATH).remove(), database.ref(STATE_PATH).remove()]);
        return 0;
    }

    const recent = Object.values(matches).filter((match) => match.state === 'post' && match.players && match.date > now - SHOW_AFTER_MS);
    await mapInBatches(recent, async (match) => {
        const reading = parseNationalSummary(await fetchSummary(match, fetchImpl), ourPlayers);
        // A summary that comes back poorer must not wipe what is already known.
        if (reading?.state === 'post' && reading.players.length > 0) matches[match.id] = applySummary(match, reading, now);
    });

    await database.ref(MATCHES_PATH).set({ matches, updatedAt: now });
    await database.ref(STATE_PATH).update({ ourPlayers, nextCheckAt: nextCheckTime(matches, now) });
    return Object.keys(matches).length;
};

/**
 * Sends each goal once, however many runs see it. A goal taken back is not
 * announced. At night a goal only goes to the "Bildirimler" list.
 */
const announceGoals = async (match, { database, messaging, now }) => {
    const news = [];
    for (const player of match.players) {
        if (player.goals === 0) continue;
        const outcome = await database.ref(`${STATE_PATH}/goals/${match.id}_${player.id}`)
            .transaction((current) => (Number(current) >= player.goals ? undefined : player.goals));
        if (outcome?.committed) news.push(player);
    }
    if (news.length === 0) return;

    const recipients = isQuietTime(now)
        ? []
        : findRecipients((await database.ref('notifications').once('value')).val(), 'nationalGoals');
    for (const player of news) {
        const alert = buildNationalGoalAlert(match, player);
        const feedId = `national-${match.id}-${player.id}-${player.goals}`;
        // The list draws its own icons, so the emoji at the start of a push title goes.
        await addFeedItem({ id: feedId, kind: 'nationalGoal', title: `${player.name} gol attı`, body: alert.body, url: APP_URL }, { database, now });
        if (recipients.length === 0) continue;
        const result = await sendToRecipients({
            recipients,
            data: { ...alert, url: APP_URL, type: 'national-goal', matchId: match.id, feedId },
            database,
            messaging,
            now
        });
        console.log(`🌍 National goal alert: sent=${result.sent} failed=${result.failed}`);
    }
};

/**
 * Rides on the minute scheduler. Outside a match window it reads one number
 * and stops.
 */
const updateNationalMatches = async ({ database = db, messaging, fetchImpl, now = Date.now() } = {}) => {
    const nextCheckAt = (await database.ref(`${STATE_PATH}/nextCheckAt`).once('value')).val();
    if (!nextCheckAt || now < nextCheckAt) return 0;

    const [matchesSnapshot, playersSnapshot] = await Promise.all([
        database.ref(`${MATCHES_PATH}/matches`).once('value'),
        database.ref(`${STATE_PATH}/ourPlayers`).once('value')
    ]);
    const matches = matchesSnapshot.val() || {};
    const ourPlayers = playersSnapshot.val() || {};
    const due = Object.values(matches).filter((match) => isDue(match, now));
    const updates = {};

    await mapInBatches(due, async (match) => {
        if (isGivenUp(match, now)) {
            // ESPN never closed it: a running clock would stay on the page.
            matches[match.id] = { ...match, done: true, ...(match.state === 'post' ? {} : { unplayed: true }) };
            updates[match.id] = matches[match.id];
            return;
        }
        const reading = parseNationalSummary(await fetchSummary(match, fetchImpl), ourPlayers);
        if (!reading) return;
        matches[match.id] = applySummary(match, reading, now);
        updates[match.id] = matches[match.id];
        if (reading.state !== 'pre' && !reading.unplayed) {
            await announceGoals(matches[match.id], { database, messaging: messaging || admin.messaging(), now });
        }
    });

    if (Object.keys(updates).length > 0) await database.ref(`${MATCHES_PATH}/matches`).update(updates);
    await database.ref(`${STATE_PATH}/nextCheckAt`).set(nextCheckTime(matches, now));
    return due.length;
};

module.exports = { MATCHES_PATH, STATE_PATH, refreshNationalMatches, updateNationalMatches };
