const { ESPN_LEAGUES, SUMMARY_STAT_GROUPS } = require('../config');
const {
    normalizeEventFlags,
    normalizeSummaryEvents,
    getEspnEventClockValue,
    mergeEspnCardEvents,
    countAttributedCards,
    pickOrderedSummaryStats: _pickOrderedSummaryStats,
    parseSummaryKeyEvent,
} = require('./espn-helpers');
const { extractLeadersFromSummary } = require('./espn-leaders');
const { extractShotsFromSummary } = require('./espn-shots');
const { readEspnShootout } = require('../utils/shootout');

const MATCH_SUMMARY_SCHEMA_VERSION = 6;

// Bind config into the parameterized helper
const pickOrderedSummaryStats = (homeStatMap, awayStatMap) =>
    _pickOrderedSummaryStats(homeStatMap, awayStatMap, SUMMARY_STAT_GROUPS);

const buildSummaryPayloadFromLiveData = (liveData, now, source = 'live-post') => {
    const homeStatMap = new Map((liveData.stats || []).map((stat) => [stat.name, stat.homeValue]));
    const awayStatMap = new Map((liveData.stats || []).map((stat) => [stat.name, stat.awayValue]));

    const events = normalizeSummaryEvents(liveData.events || []);
    const homeYellowCards = countAttributedCards(events, liveData.homeTeam?.id, 'yellow');
    const awayYellowCards = countAttributedCards(events, liveData.awayTeam?.id, 'yellow');
    const homeRedCards = countAttributedCards(events, liveData.homeTeam?.id, 'red');
    const awayRedCards = countAttributedCards(events, liveData.awayTeam?.id, 'red');

    if (!homeStatMap.has('yellowCards')) homeStatMap.set('yellowCards', String(homeYellowCards));
    if (!awayStatMap.has('yellowCards')) awayStatMap.set('yellowCards', String(awayYellowCards));
    if (!homeStatMap.has('redCards')) homeStatMap.set('redCards', String(homeRedCards));
    if (!awayStatMap.has('redCards')) awayStatMap.set('redCards', String(awayRedCards));

    return {
        schemaVersion: MATCH_SUMMARY_SCHEMA_VERSION,
        matchId: String(liveData.matchId),
        league: liveData.league || null,
        matchState: liveData.matchState || 'post',
        statusDetail: liveData.statusDetail || 'FT',
        displayClock: liveData.displayClock || '',
        homeTeam: {
            id: liveData.homeTeam?.id || null,
            name: liveData.homeTeam?.name || 'Home',
            logo: liveData.homeTeam?.logo || null,
            score: String(liveData.homeTeam?.score ?? '0')
        },
        awayTeam: {
            id: liveData.awayTeam?.id || null,
            name: liveData.awayTeam?.name || 'Away',
            logo: liveData.awayTeam?.logo || null,
            score: String(liveData.awayTeam?.score ?? '0')
        },
        stats: pickOrderedSummaryStats(homeStatMap, awayStatMap),
        events,
        lineups: liveData.lineups || null,
        shots: liveData.shots || null,
        leaders: liveData.leaders || null,
        shootout: liveData.shootout || null,
        source,
        updatedAt: now
    };
};

const parseSubstitutionEvents = (keyEvents = []) =>
    keyEvents
        .filter((item) => {
            const rawType = String(item?.type?.type || '').toLowerCase();
            const rawText = String(item?.type?.text || item?.text || item?.shortText || '');
            return rawType === 'substitution' || /substitution/i.test(rawText);
        })
        .map((item) => {
            const participants = Array.isArray(item?.participants) ? item.participants : [];
            const playerIn = participants[0]?.athlete?.displayName || '';
            const playerOut = participants[1]?.athlete?.displayName || '';
            const teamId = String(item?.team?.id || participants[0]?.team?.id || '');
            return {
                minute: item?.clock?.displayValue || '',
                playerIn,
                playerOut,
                team: teamId
            };
        })
        .filter((sub) => sub.playerIn || sub.playerOut);

// Late in a match nothing may happen for a while, but an hour in there has always been something.
const FOLLOWED_UNTIL = 60;

/** ESPN sometimes stops following a friendly at half-time, so later goals and substitutions are missing. */
const hasEventsToTheEnd = (keyEvents) => (Array.isArray(keyEvents) ? keyEvents : [])
    .some((item) => Number.parseInt(item?.clock?.displayValue, 10) >= FOLLOWED_UNTIL);

const classifyPosition = (positionStr = '') => {
    const p = positionStr.toLowerCase();
    if (p.includes('goalkeeper') || p.includes('kaleci') || p === 'gk') return 'GK';
    if (p.includes('defender') || p.includes('back') || p === 'def' || p === 'd') return 'DEF';
    if (p.includes('midfielder') || p.includes('midfield') || p === 'mid' || p === 'm') return 'MID';
    if (p.includes('forward') || p.includes('striker') || p.includes('wing') || p === 'fwd' || p === 'f') return 'FWD';
    return 'MID'; // safe fallback
};

const normalizeFormation = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'string') return raw.trim() || null;
    // ESPN sometimes returns formation as an object with a text/formation field
    if (typeof raw === 'object') {
        const candidate = raw.formation || raw.formationName || raw.text || raw.displayName || raw.name || '';
        return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
    }
    return null;
};

const parseTeamRosterEntry = (rosterEntry, teamId, formation, substitutionEvents) => {
    const roster = Array.isArray(rosterEntry?.roster) ? rosterEntry.roster : [];
    if (roster.length === 0) return null;

    const teamName = rosterEntry?.team?.displayName || '';

    const starters = roster
        .filter((entry) => entry?.starter)
        .map((entry, idx) => ({
            name: String(entry?.athlete?.displayName || '').trim(),
            jersey: String(entry?.athlete?.jersey || entry?.jersey || '').trim(),
            position: entry?.position?.displayName || entry?.position?.name || '',
            positionCode: String(entry?.position?.abbreviation || entry?.athlete?.position?.abbreviation || '').trim(),
            formationPlace: Number.isFinite(Number(entry?.formationPlace)) ? Number(entry.formationPlace) : undefined,
            positionGroup: classifyPosition(entry?.position?.displayName || entry?.position?.name || entry?.position?.abbreviation || ''),
            order: idx
        }))
        .filter((p) => p.name);

    const bench = roster
        .filter((entry) => !entry?.starter)
        .map((entry) => ({
            name: String(entry?.athlete?.displayName || '').trim(),
            jersey: String(entry?.athlete?.jersey || entry?.jersey || '').trim(),
            position: entry?.position?.displayName || entry?.position?.name || '',
            positionCode: String(entry?.position?.abbreviation || entry?.athlete?.position?.abbreviation || '').trim()
        }))
        .filter((p) => p.name);

    const teamSubs = substitutionEvents.filter((sub) => sub.team === teamId);

    if (starters.length === 0) return null;

    return { teamId, teamName, formation: normalizeFormation(rosterEntry?.formation || formation), starters, bench, substitutions: teamSubs };
};

// Fallback: build roster-like entries from boxscore.players arrays
const buildRosterFromBoxscorePlayers = (summaryJson, _homeTeamId, _awayTeamId) => {
    const bsPlayers = Array.isArray(summaryJson?.boxscore?.players) ? summaryJson.boxscore.players : [];
    if (bsPlayers.length === 0) return [];

    return bsPlayers.map((teamBlock) => {
        const teamId = String(teamBlock?.team?.id || '');
        const teamName = teamBlock?.team?.displayName || '';
        const statistics = Array.isArray(teamBlock?.statistics) ? teamBlock.statistics : [];
        // Flatten all athlete entries across stat categories
        const athleteSet = new Map();
        for (const statGroup of statistics) {
            const athletes = Array.isArray(statGroup?.athletes) ? statGroup.athletes : [];
            for (const entry of athletes) {
                const id = entry?.athlete?.id;
                if (id && !athleteSet.has(id)) {
                    athleteSet.set(id, {
                        athlete: entry.athlete,
                        starter: Boolean(entry.starter),
                        position: entry.position || entry.athlete?.position || null
                    });
                }
            }
        }
        return {
            team: { id: teamId, displayName: teamName },
            roster: Array.from(athleteSet.values())
        };
    });
};

const extractLineupsFromSummary = (summaryJson, homeTeamId, awayTeamId, keyEvents = []) => {
    const substitutionEvents = parseSubstitutionEvents(keyEvents);

    // ── Source 1: summaryJson.rosters (primary, most complete) ──
    let rosters = Array.isArray(summaryJson?.rosters) ? summaryJson.rosters : [];

    // ── Source 2: boxscore.players fallback ──
    if (rosters.length === 0) {
        rosters = buildRosterFromBoxscorePlayers(summaryJson, homeTeamId, awayTeamId);
    }

    if (rosters.length === 0) return null;

    const findRoster = (targetId, fallbackIdx) =>
        rosters.find((r) => String(r?.team?.id || '') === String(targetId)) || rosters[fallbackIdx] || null;

    const homeRoster = findRoster(homeTeamId, 0);
    const awayRoster = findRoster(awayTeamId, 1);

    // Formation comes from rosterEntry.formation (normalizeFormation handles it inside parseTeamRosterEntry).
    // boxscore.form is NOT tactical formation — it contains recent match results.
    const home = homeRoster
        ? parseTeamRosterEntry(homeRoster, String(homeTeamId), null, substitutionEvents)
        : null;
    const away = awayRoster
        ? parseTeamRosterEntry(awayRoster, String(awayTeamId), null, substitutionEvents)
        : null;

    if (!home && !away) return null;

    return { home, away };
};

const extractTeamStatMap = (summaryJson, teamId, fallbackStats = []) => {
    const boxscoreTeams = Array.isArray(summaryJson?.boxscore?.teams) ? summaryJson.boxscore.teams : [];
    const matchedTeam = boxscoreTeams.find((teamItem) => String(teamItem?.team?.id || '') === String(teamId));
    const statsArray = Array.isArray(matchedTeam?.statistics) ? matchedTeam.statistics : fallbackStats;
    return new Map(statsArray.map((stat) => [stat.name, stat.displayValue ?? stat.value ?? '0']));
};

const buildSummaryPayloadFromEspnSummary = (
    summaryJson,
    league,
    now,
    source = 'espn-summary',
    scoreboardEvent = null
) => {
    const competition = summaryJson?.header?.competitions?.[0];
    if (!competition) return null;

    const homeCompetitor = (competition.competitors || []).find((item) => item.homeAway === 'home');
    const awayCompetitor = (competition.competitors || []).find((item) => item.homeAway === 'away');

    if (!homeCompetitor || !awayCompetitor) {
        return null;
    }

    const homeTeamId = String(homeCompetitor?.team?.id || '');
    const awayTeamId = String(awayCompetitor?.team?.id || '');

    const homeStatMap = extractTeamStatMap(summaryJson, homeTeamId, homeCompetitor?.statistics || []);
    const awayStatMap = extractTeamStatMap(summaryJson, awayTeamId, awayCompetitor?.statistics || []);

    const summaryEvents = (summaryJson?.keyEvents || [])
        .map(parseSummaryKeyEvent)
        .filter(Boolean);
    const scoreboardDetails = scoreboardEvent?.competitions?.[0]?.details;
    const detailEvents = (Array.isArray(scoreboardDetails)
        ? scoreboardDetails
        : (Array.isArray(competition.details) ? competition.details : []))
        .filter((detail) => !detail?.shootout)
        .map((detail, index) => {
            const playerName = detail?.athletesInvolved?.[0]?.displayName
                || detail?.participants?.[0]?.athlete?.displayName
                || '';
            const assistCandidate = detail?.athletesInvolved?.[1]?.displayName
                || detail?.participants?.[1]?.athlete?.displayName
                || '';
            const isOwnGoal = Boolean(detail?.ownGoal);
            return normalizeEventFlags({
                clock: detail?.clock?.displayValue || '',
                clockValue: Number.isFinite(Number(detail?.clock?.value)) ? Number(detail.clock.value) : null,
                sourceOrder: index,
                team: String(detail?.team?.id || ''),
                type: detail?.type?.text || '',
                player: playerName,
                assist: !isOwnGoal && assistCandidate && assistCandidate !== playerName ? assistCandidate : '',
                isGoal: Boolean(detail?.scoringPlay),
                isPenalty: Boolean(detail?.penaltyKick),
                isOwnGoal,
                isYellowCard: Boolean(detail?.yellowCard),
                isRedCard: Boolean(detail?.redCard)
            });
        })
        .filter((event) => event.isGoal || event.isYellowCard || event.isRedCard);

    const summaryGoals = summaryEvents.filter((event) => event.isGoal);
    const detailGoals = detailEvents.filter((event) => event.isGoal);
    const mergedCards = mergeEspnCardEvents(
        detailEvents.filter((event) => event.isYellowCard || event.isRedCard),
        summaryEvents.filter((event) => event.isYellowCard || event.isRedCard)
    );
    const events = [
        ...(summaryGoals.length > 0 ? summaryGoals : detailGoals),
        ...mergedCards
    ].sort((a, b) => getEspnEventClockValue(a) - getEspnEventClockValue(b));

    const homeYellowCards = countAttributedCards(events, homeTeamId, 'yellow');
    const awayYellowCards = countAttributedCards(events, awayTeamId, 'yellow');
    const homeRedCards = countAttributedCards(events, homeTeamId, 'red');
    const awayRedCards = countAttributedCards(events, awayTeamId, 'red');

    if (!homeStatMap.has('yellowCards')) homeStatMap.set('yellowCards', String(homeYellowCards));
    if (!awayStatMap.has('yellowCards')) awayStatMap.set('yellowCards', String(awayYellowCards));
    if (!homeStatMap.has('redCards')) homeStatMap.set('redCards', String(homeRedCards));
    if (!awayStatMap.has('redCards')) awayStatMap.set('redCards', String(awayRedCards));

    const lineups = extractLineupsFromSummary(
        summaryJson,
        homeTeamId,
        awayTeamId,
        summaryJson?.keyEvents || []
    );

    return {
        schemaVersion: MATCH_SUMMARY_SCHEMA_VERSION,
        matchId: String(competition?.id || summaryJson?.header?.id || ''),
        league: league || null,
        matchState: competition?.status?.type?.state || 'post',
        statusDetail: competition?.status?.type?.detail || competition?.status?.type?.shortDetail || '',
        displayClock: competition?.status?.displayClock || '',
        homeTeam: {
            id: homeCompetitor?.team?.id || null,
            name: homeCompetitor?.team?.displayName || 'Home',
            logo: homeCompetitor?.team?.logos?.[0]?.href || null,
            score: String(homeCompetitor?.score ?? '0')
        },
        awayTeam: {
            id: awayCompetitor?.team?.id || null,
            name: awayCompetitor?.team?.displayName || 'Away',
            logo: awayCompetitor?.team?.logos?.[0]?.href || null,
            score: String(awayCompetitor?.score ?? '0')
        },
        stats: pickOrderedSummaryStats(homeStatMap, awayStatMap),
        events: normalizeSummaryEvents(events),
        lineups: lineups || null,
        ...(hasEventsToTheEnd(summaryJson?.keyEvents) ? {} : { eventsIncomplete: true }),
        shots: extractShotsFromSummary(summaryJson),
        leaders: extractLeadersFromSummary(summaryJson, homeTeamId, awayTeamId),
        shootout: readEspnShootout({ summaryJson, home: homeCompetitor, away: awayCompetitor }),
        source,
        updatedAt: now
    };
};

const fetchEspnSummaryForMatch = async (matchId) => {
    for (const league of ESPN_LEAGUES) {
        try {
            const summaryUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league}/summary?event=${matchId}`;
            const response = await fetch(summaryUrl);
            if (!response.ok) continue;
            const summaryJson = await response.json();
            // ESPN answers for any match under any league, so the match itself says which one it belongs to.
            const matchLeague = summaryJson?.header?.league?.slug || league;
            const competition = summaryJson?.header?.competitions?.[0];
            const eventDate = new Date(competition?.date || summaryJson?.header?.date || '');
            let scoreboardEvent = null;

            if (Number.isFinite(eventDate.getTime())) {
                try {
                    const dateParam = eventDate.toISOString().slice(0, 10).replace(/-/g, '');
                    const scoreboardUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${matchLeague}/scoreboard?dates=${dateParam}`;
                    const scoreboardResponse = await fetch(scoreboardUrl);
                    if (scoreboardResponse.ok) {
                        const scoreboardJson = await scoreboardResponse.json();
                        scoreboardEvent = (scoreboardJson?.events || [])
                            .find((event) => String(event?.id || '') === String(matchId)) || null;
                    }
                } catch (scoreboardError) {
                    console.warn(`⚠️ ESPN scoreboard enrichment failed for ${matchId} (${matchLeague}):`, scoreboardError.message);
                }
            }

            const payload = buildSummaryPayloadFromEspnSummary(
                summaryJson,
                matchLeague,
                Date.now(),
                'espn-summary-on-demand',
                scoreboardEvent
            );
            if (payload && payload.matchId) {
                return payload;
            }
        } catch (error) {
            console.warn(`⚠️ ESPN summary fetch failed for ${matchId} (${league}):`, error.message);
        }
    }
    return null;
};

module.exports = {
    MATCH_SUMMARY_SCHEMA_VERSION,
    normalizeEventFlags,
    normalizeSummaryEvents,
    getEspnEventClockValue,
    mergeEspnCardEvents,
    countAttributedCards,
    pickOrderedSummaryStats,
    buildSummaryPayloadFromLiveData,
    buildSummaryPayloadFromEspnSummary,
    extractLineupsFromSummary,
    extractShotsFromSummary,
    extractLeadersFromSummary,
    parseSummaryKeyEvent,
    fetchEspnSummaryForMatch
};
