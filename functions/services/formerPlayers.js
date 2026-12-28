const { db } = require('../config');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { fetchEspnJson } = require('./opponentAnalysis');

/** What the site reads: this season's league numbers of players who left. */
const FORMER_PLAYERS_PATH = 'cache/formerPlayers';
/** Past squads and our own league starts, which ESPN is asked for once a season. */
const STATE_PATH = 'formerPlayers';
const ESPN_ATHLETE_URL = 'https://site.web.api.espn.com/apis/common/v3/sports/soccer';
const FENERBAHCE_ESPN_ID = '436';
const LEAGUE = 'tur.1';
const FIRST_SEASON = 2018;
/** Fewer league starts than this and most fans would not remember the player. */
const MIN_STARTS = 10;
const LAST_MATCHES = 5;
const FETCH_CONCURRENCY = 8;
const MAX_IDLE_MS = 150 * 24 * 60 * 60 * 1000;
// National teams and European cups are not league matches.
const OTHER_COMPETITION = /^(fifa|uefa|caf|concacaf|conmebol|afc|club)\./;

const toNumber = (value) => Number(value) || 0;

const fetchAthleteJson = async (path, fetchImpl = fetchWithTimeout) => {
    const response = await fetchImpl(`${ESPN_ATHLETE_URL}/${path}`);
    // Youth players without a league match have no page at all.
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`ESPN athlete data responded ${response.status}`);
    return response.json();
};

/** Runs the task for every item; an item that fails gives null, so one player cannot stop the rest. */
const mapInBatches = async (items, task) => {
    const results = [];
    for (let index = 0; index < items.length; index += FETCH_CONCURRENCY) {
        results.push(...await Promise.all(items.slice(index, index + FETCH_CONCURRENCY).map((item) => (
            task(item).catch((error) => {
                console.warn(`ESPN player ${item.id} failed:`, error?.message || error);
                return null;
            })
        ))));
    }
    return results;
};

/** One row per club, league and season from ESPN's outfield table, which lists keepers too. */
const readSeasons = (stats) => {
    const table = (stats?.categories || []).find((category) => category?.displayName === 'offensive');
    const names = table?.names || [];
    return (table?.statistics || []).map((row) => {
        const valueOf = (name) => toNumber(row.stats?.[names.indexOf(name)]);
        return {
            teamId: String(row.teamId || ''),
            league: String(row.leagueSlug || ''),
            year: toNumber(row.season?.year),
            starts: valueOf('STRT'),
            goals: valueOf('G'),
            assists: valueOf('A')
        };
    });
};

const countFenerbahceStarts = (stats) => readSeasons(stats)
    .filter((row) => row.teamId === FENERBAHCE_ESPN_ID && row.league === LEAGUE)
    .reduce((sum, row) => sum + row.starts, 0);

/** This season's league rows at other clubs. Leagues played within one year count under that year. */
const readCurrentSeason = (stats, seasonStartYear) => {
    const rows = readSeasons(stats).filter((row) => (
        row.teamId !== FENERBAHCE_ESPN_ID && row.year >= seasonStartYear && !OTHER_COMPETITION.test(row.league)
    ));
    const year = Math.max(0, ...rows.map((row) => row.year));
    return rows.filter((row) => row.year === year);
};

/** The matches of one league, latest first. A keeper's columns are other numbers. */
const readMatches = (log, isKeeper) => {
    const names = log?.names || [];
    const statsById = new Map((log?.seasonTypes || [])
        .flatMap((type) => type?.categories || [])
        .flatMap((category) => category?.events || [])
        .map((event) => [String(event.eventId), event.stats || []]));
    return Object.values(log?.events || {})
        .filter((event) => statsById.has(String(event?.id)) && event.opponent?.id)
        .map((event) => {
            const valueOf = (name) => (isKeeper ? 0 : toNumber(statsById.get(String(event.id))[names.indexOf(name)]));
            const isAway = String(event.awayTeamId) !== String(event.opponent.id);
            const [score, opponentScore] = isAway
                ? [event.awayTeamScore, event.homeTeamScore]
                : [event.homeTeamScore, event.awayTeamScore];
            return {
                id: String(event.id),
                date: event.gameDate,
                opponentId: String(event.opponent.id),
                opponentName: String(event.opponent.displayName || ''),
                score: toNumber(score),
                opponentScore: toNumber(opponentScore),
                goals: valueOf('totalGoals'),
                assists: valueOf('goalAssists')
            };
        })
        .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());
};

const readSquad = (roster) => (Array.isArray(roster?.athletes) ? roster.athletes : [])
    .filter((athlete) => athlete?.id && athlete.displayName)
    .map((athlete) => ({ id: String(athlete.id), name: String(athlete.displayName) }));

/** Players of the finished seasons who are not in today's squad and started often enough. */
const loadCandidates = async ({ seasonStartYear, database, fetchJson, fetchAthlete }) => {
    const current = readSquad(await fetchJson(`${LEAGUE}/teams/${FENERBAHCE_ESPN_ID}/roster`));
    if (current.length === 0) throw new Error('ESPN lists no Fenerbahçe squad');
    const currentIds = new Set(current.map((player) => player.id));

    const state = (await database.ref(STATE_PATH).once('value')).val() || {};
    const squads = { ...state.squads };
    for (let season = FIRST_SEASON; season < seasonStartYear; season += 1) {
        if (squads[season]) continue;
        const squad = readSquad(await fetchJson(`${LEAGUE}/teams/${FENERBAHCE_ESPN_ID}/roster?season=${season}`));
        if (squad.length > 0) squads[season] = squad;
    }

    const players = [...new Map(Object.values(squads).flat().map((player) => [player.id, player])).values()]
        .filter((player) => !currentIds.has(player.id));
    const starts = { ...state.starts };
    const uncounted = players.filter((player) => starts[player.id]?.countedIn !== seasonStartYear);
    const counted = await mapInBatches(uncounted, async ({ id }) => (
        { id, total: countFenerbahceStarts(await fetchAthlete(`athletes/${id}/stats?team=${FENERBAHCE_ESPN_ID}&league=${LEAGUE}`)) }
    ));
    for (const { id, total } of counted.filter(Boolean)) starts[id] = { total, countedIn: seasonStartYear };
    await database.ref(STATE_PATH).set({ squads, starts });

    return players.filter((player) => starts[player.id]?.total >= MIN_STARTS);
};

const describePlayer = async (player, { seasonStartYear, fetchAthlete, now }) => {
    const season = readCurrentSeason(await fetchAthlete(`athletes/${player.id}/stats`), seasonStartYear);
    if (season.length === 0) return null;
    const athlete = (await fetchAthlete(`athletes/${player.id}`))?.athlete;
    const teamId = String(athlete?.team?.id || '');
    if (!teamId || teamId === FENERBAHCE_ESPN_ID) return null;
    const isKeeper = athlete.position?.abbreviation === 'G';
    const { league, year } = season[0];
    let matches = readMatches(await fetchAthlete(`${league}/athletes/${player.id}/gamelog`), isKeeper);
    // A few leagues only answer under the general address.
    if (matches.length === 0) matches = readMatches(await fetchAthlete(`all/athletes/${player.id}/gamelog?league=${league}&season=${year}`), isKeeper);
    // Someone who stopped playing months ago is not news, whatever the season's numbers say.
    if (matches.length > 0 && now - new Date(matches[0].date).getTime() > MAX_IDLE_MS) return null;
    return {
        ...player,
        teamId,
        teamName: String(athlete.team.displayName || ''),
        league,
        isKeeper,
        goals: season.reduce((sum, row) => sum + row.goals, 0),
        assists: season.reduce((sum, row) => sum + row.assists, 0),
        matches: matches.length,
        lastMatches: matches.slice(0, LAST_MATCHES)
    };
};

/** Caches how players who left are doing in their league this season, the most goals and assists first. */
const refreshFormerPlayers = async ({
    seasonStartYear,
    database = db,
    fetchJson = fetchEspnJson,
    fetchAthlete = fetchAthleteJson,
    now = Date.now()
}) => {
    const candidates = await loadCandidates({ seasonStartYear, database, fetchJson, fetchAthlete });
    let failed = 0;
    const described = await mapInBatches(candidates, (player) => (
        describePlayer(player, { seasonStartYear, fetchAthlete, now }).catch((error) => {
            failed += 1;
            throw error;
        })
    ));
    // On a bad day the last full list is better than one with holes.
    if (failed * 10 > candidates.length) throw new Error(`${failed} of ${candidates.length} former players failed`);

    const players = described.filter(Boolean)
        .filter((player) => player.matches > 0 || player.goals + player.assists > 0)
        .sort((left, right) => (
            (right.goals + right.assists) - (left.goals + left.assists)
            || right.goals - left.goals
            || right.matches - left.matches
            || left.name.localeCompare(right.name, 'tr')
        ));
    await database.ref(FORMER_PLAYERS_PATH).set({ seasonStartYear, updatedAt: now, players });
    return players;
};

module.exports = { FORMER_PLAYERS_PATH, fetchAthleteJson, mapInBatches, refreshFormerPlayers };
