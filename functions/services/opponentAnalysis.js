const { db } = require('../config');
const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { isSameMatch, normalizeTeamName } = require('../utils/matchIdentity');
const { buildOpponentSquad } = require('./opponentSquad');
const { buildPastMeetings } = require('./pastMeetings');

const FENERBAHCE_ESPN_ID = '436';
const LEAGUE = 'tur.1';
const ESPN_HOSTS = ['site.web.api.espn.com', 'site.api.espn.com'];
const OPPONENT_ANALYSIS_PATH = 'cache/opponentAnalysis';
const MATCH_WINDOW_MS = 3 * 60 * 60 * 1000;
const MAX_H2H = 5;

const fetchEspnJson = async (path, fetchImpl = fetchWithTimeout, hosts = ESPN_HOSTS) => {
    let lastError = null;
    for (const host of hosts) {
        try {
            const response = await fetchImpl(`https://${host}/apis/site/v2/sports/soccer/${path}`);
            if (response.ok) return await response.json();
            lastError = new Error(`ESPN ${host} responded ${response.status}`);
        } catch (error) {
            lastError = error;
        }
    }
    throw lastError || new Error('ESPN request failed');
};

const toResult = (value) => (['W', 'D', 'L'].includes(value) ? value : null);
const toScore = (value) => {
    const score = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(score) ? score : null;
};
const toTeam = (team) => ({
    id: String(team?.id || ''),
    name: String(team?.displayName || team?.name || ''),
    logo: team?.logo || team?.logos?.[0]?.href || null
});

const findStandingsRow = (standings, teamId) => {
    for (const group of Array.isArray(standings?.groups) ? standings.groups : []) {
        const entries = Array.isArray(group?.standings?.entries) ? group.standings.entries : [];
        const entry = entries.find((item) => String(item?.id) === teamId);
        if (!entry) continue;
        const stat = (name) => {
            const value = Number((entry.stats || []).find((item) => item?.name === name)?.value);
            return Number.isFinite(value) ? value : null;
        };
        return {
            rank: stat('rank'),
            points: stat('points'),
            played: stat('gamesPlayed'),
            group: typeof group.header === 'string' ? group.header : null
        };
    }
    return null;
};

/**
 * Builds the opponent card from an ESPN summary of an upcoming match: the
 * opponent's last five results, the latest head-to-head meetings and both
 * league positions. Sections ESPN leaves out stay empty.
 */
const buildOpponentAnalysis = (summary, { matchId, league = null, now = Date.now() } = {}) => {
    const competitors = summary?.header?.competitions?.[0]?.competitors || [];
    const opponentCompetitor = competitors.find((item) => String(item?.team?.id || item?.id) !== FENERBAHCE_ESPN_ID);
    if (!opponentCompetitor) return null;
    const opponentId = String(opponentCompetitor.team?.id || opponentCompetitor.id);

    const lastFive = (Array.isArray(summary?.lastFiveGames) ? summary.lastFiveGames : [])
        .find((entry) => String(entry?.team?.id) === opponentId);
    const form = (Array.isArray(lastFive?.events) ? lastFive.events : [])
        .map((event) => ({
            result: toResult(event?.gameResult),
            date: event?.gameDate || null,
            isHome: String(event?.homeTeamId) === opponentId,
            opponentId: String(event?.opponent?.id || ''),
            opponentName: String(event?.opponent?.displayName || ''),
            teamScore: toScore(String(event?.homeTeamId) === opponentId ? event?.homeTeamScore : event?.awayTeamScore),
            opponentScore: toScore(String(event?.homeTeamId) === opponentId ? event?.awayTeamScore : event?.homeTeamScore),
            competition: event?.leagueName || null
        }))
        .filter((event) => event.result)
        .sort((left, right) => new Date(left.date || 0).getTime() - new Date(right.date || 0).getTime())
        .slice(-5);

    const series = (Array.isArray(summary?.seasonseries) ? summary.seasonseries : [])
        .find((entry) => entry?.type === 'head-to-head') || null;
    const headToHead = (Array.isArray(series?.events) ? series.events : [])
        .filter((event) => event?.status === 'post' || event?.statusType?.completed)
        .map((event) => {
            const home = (event.competitors || []).find((item) => item?.homeAway === 'home');
            const away = (event.competitors || []).find((item) => item?.homeAway === 'away');
            if (!home || !away) return null;
            const fenerbahceIsHome = String(home.team?.id) === FENERBAHCE_ESPN_ID;
            const homeScore = toScore(home.score);
            const awayScore = toScore(away.score);
            if (homeScore == null || awayScore == null) return null;
            const fbScore = fenerbahceIsHome ? homeScore : awayScore;
            const oppScore = fenerbahceIsHome ? awayScore : homeScore;
            return {
                date: event.date || null,
                homeName: toTeam(home.team).name,
                awayName: toTeam(away.team).name,
                homeScore,
                awayScore,
                fenerbahceResult: fbScore > oppScore ? 'W' : fbScore < oppScore ? 'L' : 'D',
                fenerbahceIsHome
            };
        })
        .filter(Boolean)
        .sort((left, right) => new Date(right.date || 0).getTime() - new Date(left.date || 0).getTime())
        .slice(0, MAX_H2H);

    const opponentStanding = findStandingsRow(summary?.standings, opponentId);
    const fenerbahceStanding = findStandingsRow(summary?.standings, FENERBAHCE_ESPN_ID);

    if (form.length === 0 && headToHead.length === 0 && !opponentStanding) return null;

    return {
        matchId: String(matchId),
        league,
        opponent: { ...toTeam(opponentCompetitor.team), standing: opponentStanding },
        fenerbahceStanding,
        form,
        headToHead,
        updatedAt: now
    };
};

/** Finds the ESPN event of a scheduled SofaScore match through Fenerbahçe's ESPN fixture list. */
const findEspnEventForMatch = async (match, { fetchImpl } = {}) => {
    const kickoffMs = Number(match?.startTimestamp) * 1000;
    if (!Number.isFinite(kickoffMs) || kickoffMs <= 0) return null;

    for (const league of getEspnLeaguesForMatch(match)) {
        try {
            const schedule = await fetchEspnJson(`${league}/teams/${FENERBAHCE_ESPN_ID}/schedule?fixture=true`, fetchImpl);
            const event = (schedule?.events || []).find((candidate) => {
                const competitors = candidate?.competitions?.[0]?.competitors || [];
                const home = competitors.find((team) => team?.homeAway === 'home');
                const away = competitors.find((team) => team?.homeAway === 'away');
                const startMs = new Date(candidate?.date).getTime();
                return Number.isFinite(startMs)
                    && Math.abs(startMs - kickoffMs) <= MATCH_WINDOW_MS
                    && (!home || !away || isSameMatch({
                        startTimestamp: startMs,
                        homeTeam: { name: home.team?.displayName },
                        awayTeam: { name: away.team?.displayName }
                    }, match));
            });
            if (event?.id) return { eventId: String(event.id), league };
        } catch (error) {
            console.warn(`Opponent analysis schedule lookup failed (${league}):`, error?.message || error);
        }
    }
    return null;
};

// "Istanbulspor" and "Istanbul Basaksehir" must stay apart, so names are compared as a whole.
const toTeamKey = (name) => normalizeTeamName(name).replace(/^istanbul /, '').replace(/ ?(spor|sfk|bb)$/, '');

/**
 * ESPN does not list the Turkish cups. When the cup opponent is also a Süper
 * Lig team, their coming league match has the same table, form and history.
 */
const findLeagueEventForCupMatch = async (match, { fetchImpl } = {}) => {
    if (getEspnLeaguesForMatch(match).length > 0) return null;
    const teamKeys = [match.homeTeam?.name, match.awayTeam?.name].map(toTeamKey).filter(Boolean);
    if (teamKeys.length < 2) return null;
    const schedule = await fetchEspnJson(`${LEAGUE}/teams/${FENERBAHCE_ESPN_ID}/schedule?fixture=true`, fetchImpl);
    const event = (schedule?.events || []).find((candidate) => {
        const competitors = candidate?.competitions?.[0]?.competitors || [];
        return competitors.length === 2
            && competitors.every((item) => teamKeys.includes(toTeamKey(item.team?.displayName)));
    });
    return event?.id ? { eventId: String(event.id), league: LEAGUE } : null;
};

/** What is already stored about this opponent, for the parts ESPN fails to answer today. */
const readKnownAnalysis = async (database, opponentId) => {
    try {
        const cached = (await database.ref(OPPONENT_ANALYSIS_PATH).once('value')).val();
        return cached?.opponent?.id === opponentId ? cached : null;
    } catch (error) {
        console.warn('Stored opponent analysis could not be read:', error?.message || error);
        return null;
    }
};

/** Past matches are an extra: when they cannot be read, the last known ones stay and the card still appears. */
const loadPastMeetings = async ({ analysis, known, summary, nextMatch, database, fetchImpl }) => {
    try {
        return await buildPastMeetings({
            opponentId: analysis.opponent.id,
            summary,
            kickoffMs: Number(nextMatch.startTimestamp) * 1000,
            knownMeetings: Object.values(known?.matches || {}),
            database,
            fetchJson: (path) => fetchEspnJson(path, fetchImpl)
        });
    } catch (error) {
        console.warn('Past meetings refresh failed:', error?.message || error);
        return known;
    }
};

/**
 * Caches the opponent analysis for the next match. A match or cup opponent
 * ESPN does not list leaves no analysis, and the card stays hidden.
 */
const refreshOpponentAnalysis = async ({ nextMatch, database = db, fetchImpl, now = Date.now() } = {}) => {
    const ref = database.ref(OPPONENT_ANALYSIS_PATH);
    if (!nextMatch?.id) {
        await ref.remove();
        return null;
    }

    const espnEvent = await findEspnEventForMatch(nextMatch, { fetchImpl })
        || await findLeagueEventForCupMatch(nextMatch, { fetchImpl });
    if (!espnEvent) {
        await ref.remove();
        return null;
    }

    const summary = await fetchEspnJson(`${espnEvent.league}/summary?event=${encodeURIComponent(espnEvent.eventId)}`, fetchImpl);
    const analysis = buildOpponentAnalysis(summary, { matchId: nextMatch.id, league: espnEvent.league, now });
    if (!analysis) {
        await ref.remove();
        return null;
    }
    const known = await readKnownAnalysis(database, analysis.opponent.id);
    const [pastMeetings, squad] = await Promise.all([
        loadPastMeetings({ analysis, known: known?.pastMeetings || null, summary, nextMatch, database, fetchImpl }),
        buildOpponentSquad({
            opponentId: analysis.opponent.id,
            known,
            fetchJson: (path) => fetchEspnJson(path, fetchImpl),
            now
        })
    ]);
    if (pastMeetings) analysis.pastMeetings = pastMeetings;
    if (squad.lastLineup) analysis.lastLineup = squad.lastLineup;
    if (squad.topScorers) analysis.topScorers = squad.topScorers;
    await ref.set({ ...analysis, espnEventId: espnEvent.eventId });
    return analysis;
};

module.exports = {
    OPPONENT_ANALYSIS_PATH,
    fetchEspnJson,
    toTeamKey,
    buildOpponentAnalysis,
    findEspnEventForMatch,
    refreshOpponentAnalysis
};
