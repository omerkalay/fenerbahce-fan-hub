const { db } = require('../config');
const { asArray } = require('../utils/cardTracking');
const { isMatchCompleted, isSuperCupMatch } = require('../utils/cupFixtures');
const { fetchMatchIncidents, fetchMatchLineups } = require('./sofascore');
const { PLAYER_MATCHES_ROOT } = require('./playerMatches');

const SOFASCORE_TEAM_ID = 3052;
const CUP_KEY = 'turkiye-kupasi';
// Each match costs two SofaScore requests, so one that never gets a lineup is given up on.
const RETRY_WINDOW_MS = 10 * 24 * 60 * 60 * 1000;

const toNumber = (value) => (value != null && Number.isFinite(Number(value)) ? Number(value) : null);
const isPlayer = (player, id) => player?.id != null && String(player.id) === id;

const matchLength = (status) => (
    [110, 120].includes(Number(status?.code)) || /^(aet|ap)$|extra time|penalt/i.test(String(status?.description || '')) ? 120 : 90
);

/**
 * Builds the player page's rows for a Türkiye Kupası match, which ESPN does
 * not cover, from SofaScore's lineup and incidents. Returns null without a lineup.
 */
const buildCupPlayerRecord = ({ match, lineups, incidents }) => {
    const isHome = Number(match?.homeTeam?.id) === SOFASCORE_TEAM_ID;
    const side = isHome ? 'home' : 'away';
    const opponentSide = isHome ? 'away' : 'home';
    const players = asArray(lineups?.[side]?.players).filter((entry) => entry?.player?.id != null);
    const events = asArray(incidents?.incidents);
    if (!players.some((entry) => entry.substitute !== true) || events.length === 0) return null;

    const ofType = (type) => events.filter((event) => event?.incidentType === type);
    const substitutions = ofType('substitution');
    const goals = ofType('goal').filter((event) => event.incidentClass !== 'ownGoal');
    const cards = ofType('card').filter((event) => event.rescinded !== true);

    const toRow = (entry) => {
        const id = String(entry.player.id);
        const started = entry.substitute !== true;
        const cameOn = substitutions.find((event) => isPlayer(event.playerIn, id));
        if (!started && !cameOn) return null;
        const sentOff = cards.find((event) => isPlayer(event.player, id) && /red/i.test(String(event.incidentClass)));
        const cameOff = substitutions.find((event) => isPlayer(event.playerOut, id)) || sentOff;
        const rating = toNumber(entry.statistics?.rating);
        return {
            name: String(entry.player.name || ''),
            jersey: String(entry.shirtNumber ?? entry.jerseyNumber ?? entry.player.jerseyNumber ?? ''),
            started,
            in: started ? null : toNumber(cameOn.time),
            out: toNumber(cameOff?.time),
            goals: goals.filter((event) => isPlayer(event.player, id)).length,
            assists: goals.filter((event) => isPlayer(event.assist1, id)).length,
            yellowCards: cards.filter((event) => isPlayer(event.player, id) && event.incidentClass === 'yellow').length,
            redCards: sentOff ? 1 : 0,
            rating: rating > 0 ? rating : null
        };
    };

    const opponent = match[`${opponentSide}Team`];
    const scoreOf = (team) => String(match[`${team}Score`]?.display ?? match[`${team}Score`]?.current ?? '');
    return {
        date: Number(match.startTimestamp) * 1000,
        league: CUP_KEY,
        length: matchLength(match.status),
        opponentName: String(opponent?.shortName || opponent?.name || 'Rakip'),
        fenerbahceIsHome: isHome,
        score: { fenerbahce: scoreOf(side), opponent: scoreOf(opponentSide) },
        players: players.map(toRow).filter(Boolean)
    };
};

/** Saves the player rows of finished Türkiye Kupası matches that have none yet. */
const syncCupPlayerMatches = async ({
    matches,
    seasonStartYear,
    database = db,
    fetchLineups = fetchMatchLineups,
    fetchIncidents = fetchMatchIncidents,
    now = Date.now()
}) => {
    const root = `${PLAYER_MATCHES_ROOT}/${seasonStartYear}`;
    const recent = asArray(matches).filter((match) => {
        const age = now - Number(match?.startTimestamp) * 1000;
        return match?.id && !isSuperCupMatch(match) && isMatchCompleted(match) && age >= 0 && age < RETRY_WINDOW_MS;
    });
    let saved = 0;
    for (const match of recent) {
        const recordRef = database.ref(`${root}/${match.id}`);
        if ((await recordRef.once('value')).val()) continue;
        try {
            const lineups = await fetchLineups(match.id);
            const side = Number(match.homeTeam?.id) === SOFASCORE_TEAM_ID ? 'home' : 'away';
            if (asArray(lineups?.[side]?.players).length === 0) continue;
            const record = buildCupPlayerRecord({ match, lineups, incidents: await fetchIncidents(match.id) });
            if (!record) continue;
            await recordRef.set(record);
            saved += 1;
        } catch (error) {
            console.error(`Türkiye Kupası player rows failed for ${match.id}:`, error?.message || error);
        }
    }
    return saved;
};

module.exports = { buildCupPlayerRecord, syncCupPlayerMatches };
