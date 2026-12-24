const { db } = require('../config');
const { countEvents, resolveFenerbahceSide } = require('../utils/manOfTheMatch');
const { isUnfinishedSummary } = require('../utils/finalMatchCache');
const { buildSummaryPayloadFromEspnSummary } = require('./espn');
const { fetchEspnJson } = require('./opponentAnalysis');
const { asArray } = require('../utils/cardTracking');

const PLAYER_MATCHES_ROOT = 'cache/playerMatches';
const FETCH_CONCURRENCY = 4;
// Keeps the first run of a season inside the scheduler's time limit; later runs pick up the rest.
const MAX_ESPN_FETCHES = 16;
// Ratings and corrections can still arrive for a while after the match.
const RECHECK_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const toMinute = (value) => {
    const minute = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(minute) ? minute : null;
};

const playedLength = (statusDetail) => (/aet|extra time|pen/i.test(String(statusDetail || '')) ? 120 : 90);

/**
 * Reduces a finished match to what the player page needs: the opponent, the
 * score and one row per Fenerbahçe player who took the field. Returns null
 * without a lineup.
 */
const buildPlayerMatchRecord = (match, dateMs) => {
    const side = resolveFenerbahceSide(match);
    const lineup = side ? match.lineups?.[side] : null;
    const starters = asArray(lineup?.starters);
    if (starters.length === 0 || !Number.isFinite(Number(dateMs))) return null;

    const opponentSide = side === 'home' ? 'away' : 'home';
    const teamId = String(match[`${side}Team`]?.id || lineup.teamId || '');
    const substitutions = asArray(lineup.substitutions);
    const minuteOf = (name, key) => toMinute(substitutions.find((item) => item[key] === name)?.minute);
    const sentOffAt = (name) => toMinute(asArray(match.events).find((event) => event?.isRedCard && event.player === name)?.clock);
    const toRow = (player, started) => {
        const { goals, assists, yellowCards, redCards } = countEvents(match.events, teamId, player.name);
        const rating = Number(player.rating);
        return {
            name: player.name,
            jersey: String(player.jersey || ''),
            started,
            in: started ? null : minuteOf(player.name, 'playerIn'),
            out: minuteOf(player.name, 'playerOut') ?? (redCards > 0 ? sentOffAt(player.name) : null),
            goals,
            assists,
            yellowCards,
            redCards,
            rating: Number.isFinite(rating) && rating > 0 ? rating : null
        };
    };
    const entered = new Set(substitutions.map((item) => item.playerIn).filter(Boolean));

    return {
        date: Number(dateMs),
        league: match.league || null,
        length: playedLength(match.statusDetail),
        ...(match.eventsIncomplete ? { minutesUnknown: true } : {}),
        opponentName: String(match[`${opponentSide}Team`]?.name || 'Rakip'),
        fenerbahceIsHome: side === 'home',
        score: {
            fenerbahce: String(match[`${side}Team`]?.score ?? ''),
            opponent: String(match[`${opponentSide}Team`]?.score ?? '')
        },
        players: [
            ...starters.map((player) => toRow(player, true)),
            ...asArray(lineup.bench).filter((player) => entered.has(player.name)).map((player) => toRow(player, false))
        ]
    };
};

const savePlayerMatch = async ({ match, matchId, dateMs, seasonStartYear, database = db }) => {
    const record = buildPlayerMatchRecord(match, dateMs);
    if (!record) return false;
    await database.ref(`${PLAYER_MATCHES_ROOT}/${seasonStartYear}/${matchId}`).set(record);
    return true;
};

/**
 * Fills in this season's finished matches that have no player rows yet. Uses
 * the match summaries already cached and asks ESPN only for missing ones, so
 * it never spends a SofaScore request.
 */
const syncPlayerMatches = async ({ seasonStartYear, database = db, fetchImpl, now = Date.now() }) => {
    const [fixtures, storedValue] = await Promise.all([
        database.ref(`cache/dataSnapshots/${seasonStartYear}/fixtures/data/matches`).once('value'),
        database.ref(`${PLAYER_MATCHES_ROOT}/${seasonStartYear}`).once('value')
    ]);
    const stored = storedValue.val() || {};
    const pending = asArray(fixtures.val())
        .filter((match) => match.source === 'espn' && match.status?.completed === true)
        .map((match) => ({ id: String(match.id), league: match.competitionKey, date: new Date(match.date).getTime() }))
        .filter((match) => Number.isFinite(match.date) && (!stored[match.id]?.length || now - match.date < RECHECK_WINDOW_MS))
        .sort((left, right) => right.date - left.date);

    let fetches = 0;
    let saved = 0;
    const syncMatch = async ({ id, league, date }) => {
        try {
            let summary = (await database.ref(`cache/matchSummaries/${id}`).once('value')).val();
            if (!summary?.lineups || isUnfinishedSummary(summary)) {
                if (fetches >= MAX_ESPN_FETCHES) return;
                fetches += 1;
                summary = buildSummaryPayloadFromEspnSummary(
                    await fetchEspnJson(`${league}/summary?event=${id}`, fetchImpl),
                    league,
                    now
                );
            }
            if (summary && await savePlayerMatch({
                match: { ...summary, league: summary.league || league },
                matchId: id,
                dateMs: date,
                seasonStartYear,
                database
            })) saved += 1;
        } catch (error) {
            console.error(`Player rows failed for ESPN match ${id}:`, error?.message || error);
        }
    };
    for (let index = 0; index < pending.length; index += FETCH_CONCURRENCY) {
        await Promise.all(pending.slice(index, index + FETCH_CONCURRENCY).map(syncMatch));
    }
    return saved;
};

module.exports = { PLAYER_MATCHES_ROOT, buildPlayerMatchRecord, savePlayerMatch, syncPlayerMatches };
