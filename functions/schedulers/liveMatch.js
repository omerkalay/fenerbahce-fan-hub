const { onSchedule } = require("firebase-functions/v2/scheduler");
const { db, FENERBAHCE_ID, rapidApiKey, rapidApiHost } = require('../config');
const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const { publishMotmBallot } = require('../services/motmPublishing');
const {
    normalizeEventFlags,
    parseSummaryKeyEvent,
    extractLineupsFromSummary,
    extractShotsFromSummary,
    extractLeadersFromSummary,
    buildSummaryPayloadFromLiveData,
    getEspnEventClockValue,
    mergeEspnCardEvents,
    countAttributedCards
} = require('../services/espn');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { fetchEspnJson } = require('../services/opponentAnalysis');
const { isClaimConfirmed, readLiveClaim } = require('../utils/liveClaims');
const { keepKnownEvents } = require('../utils/liveEvents');
const { isSameMatch } = require('../utils/matchIdentity');
const { buildFinalMatchCachePlan, isOutdatedSummary, isUnfinishedSummary, shouldStopFinalPolling } = require('../utils/finalMatchCache');
const { LATE_MATCH_LIMIT_MS, describeEspnBreak, isLateMatchStillOpen, isScoreMissing, isUnplayedMatch } = require('../utils/matchPhase');
const { getRegulationScore, wentToExtraTime } = require('../utils/regulationScore');
const { readEspnShootout } = require('../utils/shootout');
const { shouldPollLineups } = require('../utils/lineupAutomation');
const { observeEspnLineups, mergePublishedWithLiveLineups } = require('../services/lineupPublishing');
const { PRIMARY_REGION } = require('../regions');
const { fetchFenerbahceRatings } = require('../services/sofascore');
const { describePenalties, publishPredictionDistribution, scoreMatchPredictions } = require('../services/predictions');
const { publishPredictionResults } = require('../services/predictionResults');
const { publishLiveAlerts } = require('../services/liveAlerts');
const { fenerbahceStartersFromLineups, scoreXiPredictions } = require('../services/xiPredictions');
const { publishMatchPredictor } = require('../services/matchPredictor');
const { savePlayerMatch } = require('../services/playerMatches');
const { updateNationalMatches } = require('../services/nationalMatches');
const { getSeasonStartYear } = require('../utils/seasonState');
const { refreshCardTracking } = require('../services/cardTracking');
const { updateCupLiveMatch } = require('../services/cupLiveMatch');
const { isDomesticCupMatch } = require('../utils/cupFixtures');
const { resolveFenerbahceSide } = require('../utils/manOfTheMatch');
const { applyLineupRatings, ratingsFromBallot } = require('../utils/lineupRatings');

const LIVE_CLAIM_PATH = 'ops/liveClaim';
/** The second host only steps in when the first one fails. */
const LIVE_HOSTS = ['site.api.espn.com', 'site.web.api.espn.com'];
/** A run has 60 seconds; the search for the match may not use them up when ESPN hangs. */
const SEARCH_LIMIT_MS = 30 * 1000;
const fetchLiveJson = (path) => fetchEspnJson(path, (url) => fetchWithTimeout(url, undefined, 6000), LIVE_HOSTS);

/** Prefers the SofaScore team name (Turkish spelling) for push text. */
const localizeAlertTeamName = (espnName, sofascoreName) => String(sofascoreName || espnName || '').trim() || 'Rakip';

/** Fenerbahçe's and the opponent's goals from a live or archived match payload. */
const finalScoreOf = (match, fenerbahceSide) => ({
    fenerbahce: match?.[`${fenerbahceSide}Team`]?.score,
    opponent: match?.[`${fenerbahceSide === 'home' ? 'away' : 'home'}Team`]?.score
});

/** Shows the match's best predictor on the home screen once points are in. */
const showMatchPredictor = async (options) => {
    try {
        await publishMatchPredictor(options);
    } catch (predictorError) {
        console.error('Match predictor card failed:', predictorError?.message || predictorError);
    }
};

/** Updates suspensions once a league match is over. */
const updateCardsAfterMatch = async ({ matchId, league, kickoffMs, now }) => {
    if (league !== 'tur.1') return;
    try {
        await refreshCardTracking({ finishedMatch: { id: String(matchId), date: kickoffMs }, now });
    } catch (cardError) {
        console.error('Card tracking failed:', cardError?.message || cardError);
    }
};

/**
 * Runs every minute. Lineup discovery starts 90 minutes before kickoff,
 * while full live-match polling continues in the final 30 minutes.
 */
const runUpdateLiveMatch = async (_event) => {
    try {
        const nextMatchSnapshot = await db.ref('cache/nextMatch').once('value');
        const nextMatch = nextMatchSnapshot.val();

        if (!nextMatch) {
            return;
        }

        const matchTime = nextMatch.startTimestamp * 1000;
        const now = Date.now();

        const ninetyMinBefore = matchTime - (90 * 60 * 1000);
        const thirtyMinBefore = matchTime - (30 * 60 * 1000);
        const lineupOnly = now < thirtyMinBefore;
        // Keep polling through a possible extra-time window.
        const threeHoursAfter = matchTime + (3 * 60 * 60 * 1000);

        if (now < ninetyMinBefore || now > threeHoursAfter) {
            // Remove only the transient live payload outside the match window.
            const liveSnapshot = await db.ref('cache/liveMatch').once('value');
            const liveMatch = liveSnapshot.val();
            // After an outage the result can still come in.
            const isResultMissing = now > threeHoursAfter && now < matchTime + LATE_MATCH_LIMIT_MS
                && getEspnLeaguesForMatch(nextMatch).length > 0
                && !isSameMatch((await db.ref('cache/lastFinishedMatch').once('value')).val(), nextMatch);
            if (!isResultMissing && !isLateMatchStillOpen({ liveMatch, scheduledMatch: nextMatch, matchTime, now })) {
                if (liveMatch) {
                    await db.ref('cache/liveMatch').remove();
                    console.log('🗑️ Live match cache cleaned (outside match window)');
                }
                return;
            }
        }

        if (lineupOnly && !shouldPollLineups({ matchTime, now })) {
            return;
        }

        let existingFinalMatch = null;
        if (now >= matchTime) {
            try {
                await publishPredictionDistribution({ matchId: nextMatch.id, now });
            } catch (distributionError) {
                console.error('Prediction distribution failed:', distributionError?.code || distributionError?.message || distributionError);
            }

            const finalSnapshot = await db.ref('cache/lastFinishedMatch').once('value');
            existingFinalMatch = finalSnapshot.val();

            if (shouldStopFinalPolling({
                finalData: existingFinalMatch,
                scheduledMatch: nextMatch,
                now,
                matches: isSameMatch
            })) {
                if (!existingFinalMatch.liveCacheClearedAt) {
                    await Promise.all([
                        db.ref('cache/liveMatch').remove(),
                        db.ref('cache/lastFinishedMatch/liveCacheClearedAt').set(now)
                    ]);
                    console.log('🗑️ Transient live cache cleaned; final match archive preserved');
                    // ESPN has settled its late card corrections by now.
                    await updateCardsAfterMatch({
                        matchId: existingFinalMatch.matchId,
                        league: existingFinalMatch.league,
                        kickoffMs: matchTime,
                        now
                    });
                    const finalSide = resolveFenerbahceSide(existingFinalMatch);
                    await showMatchPredictor({
                        matchId: nextMatch.id,
                        finalScore: finalSide ? finalScoreOf(existingFinalMatch, finalSide) : null,
                        force: true,
                        now
                    });
                }
                return;
            }
        }

        console.log('⚽ Checking ESPN match and lineup data...');
        await db.ref('ops/health/liveMatchScheduler').update({
            lastRunAt: now,
            status: 'running',
            matchId: String(nextMatch.id || '')
        });

        // Find the corresponding Fenerbahçe event across supported ESPN competitions.
        const formatEspnDate = (date) => date.toISOString().split('T')[0].replace(/-/g, '');
        const dateCandidates = Array.from(new Set([0, -1, 1].map((dayOffset) => (
            formatEspnDate(new Date(matchTime + dayOffset * 24 * 60 * 60 * 1000))
        ))));
        const leagues = getEspnLeaguesForMatch(nextMatch);
        if (leagues.length === 0 && isDomesticCupMatch(nextMatch)) {
            const status = await updateCupLiveMatch({ match: nextMatch, existingFinal: existingFinalMatch, now });
            await db.ref('ops/health/liveMatchScheduler').update({
                lastRunAt: now,
                completedAt: Date.now(),
                status,
                matchId: String(nextMatch.id || ''),
                lineupsAvailable: false
            });
            return;
        }
        if (leagues.length === 0) {
            const liveSnapshot = await db.ref('cache/liveMatch').once('value');
            if (liveSnapshot.val()) {
                await db.ref('cache/liveMatch').remove();
            }
            await db.ref('ops/health/liveMatchScheduler').update({
                lastRunAt: now,
                completedAt: Date.now(),
                status: 'manual-fallback',
                matchId: String(nextMatch.id || ''),
                lineupsAvailable: false
            });
            console.log('ℹ️ ESPN live lookup skipped for unsupported competition');
            return;
        }
        let fenerbahceMatch = null;
        let matchLeague = null;

        const searchStartedAt = Date.now();
        outer:
        for (const dateStr of dateCandidates) {
            for (const league of leagues) {
                if (Date.now() - searchStartedAt > SEARCH_LIMIT_MS) break outer;
                try {
                    const data = await fetchLiveJson(`${league}/scoreboard?dates=${dateStr}`);
                    const match = data.events?.find(event => {
                        const competitors = event.competitions?.[0]?.competitors || [];
                        const candidateHome = competitors.find((team) => team.homeAway === 'home');
                        const candidateAway = competitors.find((team) => team.homeAway === 'away');
                        const candidateStartTime = new Date(event.date || event.competitions?.[0]?.date).getTime();
                        const candidate = {
                            startTimestamp: candidateStartTime,
                            homeTeam: { name: candidateHome?.team?.displayName },
                            awayTeam: { name: candidateAway?.team?.displayName }
                        };
                        return Number.isFinite(candidateStartTime)
                            && Math.abs(candidateStartTime - matchTime) <= 3 * 60 * 60 * 1000
                            && isSameMatch(candidate, nextMatch);
                    });

                    if (match) {
                        fenerbahceMatch = match;
                        matchLeague = league;
                        break outer;
                    }
                } catch (err) {
                    console.error(`ESPN ${league} (${dateStr}) error:`, err.message);
                }
            }
        }

        if (!fenerbahceMatch) {
            const liveMatch = (await db.ref('cache/liveMatch').once('value')).val();
            if (isLateMatchStillOpen({ liveMatch, scheduledMatch: nextMatch, matchTime, now })) {
                // ESPN skipped a minute of a running match. Dropping the record would hide the match,
                // and a late one would never be finalised.
                await db.ref('ops/health/liveMatchScheduler').update({
                    lastRunAt: now,
                    completedAt: Date.now(),
                    status: 'espn-gap',
                    matchId: String(nextMatch.id || '')
                });
                console.warn('⚠️ ESPN did not list the running match; the last live record stays');
                return;
            }
            // Clear only transient live data when the scheduled SofaScore match cannot be verified on ESPN.
            // The durable final-match archive remains available to the client.
            await db.ref('cache/liveMatch').remove();
            await db.ref('ops/health/liveMatchScheduler').update({
                lastRunAt: now,
                completedAt: Date.now(),
                status: 'not-found',
                matchId: String(nextMatch.id || ''),
                lineupsAvailable: false
            });
            console.log('ℹ️ The scheduled match was not verified on ESPN; transient live cache cleared');
            return;
        }

        // Resolve the event state and teams.
        const matchState = fenerbahceMatch.status?.type?.state; // 'pre' | 'in' | 'post'
        if (isUnplayedMatch(fenerbahceMatch.status?.type)) {
            // A postponed or abandoned match also reads "post"; nothing may be scored from it.
            await db.ref('cache/liveMatch').remove();
            await db.ref('ops/health/liveMatchScheduler').update({
                lastRunAt: now,
                completedAt: Date.now(),
                status: 'not-played',
                matchId: String(nextMatch.id || ''),
                espnEventId: String(fenerbahceMatch.id || ''),
                lineupsAvailable: false
            });
            console.log(`ℹ️ ESPN lists the match as ${fenerbahceMatch.status?.type?.name || 'not played'}`);
            return;
        }
        const competition = fenerbahceMatch.competitions?.[0];
        const homeTeam = competition?.competitors?.find(c => c.homeAway === 'home');
        const awayTeam = competition?.competitors?.find(c => c.homeAway === 'away');
        if (isScoreMissing({ matchState, homeScore: homeTeam?.score, awayScore: awayTeam?.score })) {
            // Reading it as 0 would push a cancelled goal, or score the predictions with a wrong result.
            await db.ref('ops/health/liveMatchScheduler').update({
                lastRunAt: now,
                completedAt: Date.now(),
                status: 'score-missing',
                matchId: String(nextMatch.id || ''),
                espnEventId: String(fenerbahceMatch.id || '')
            });
            console.warn('⚠️ ESPN sent no score; the last live record stays until the next minute');
            return;
        }
        const storedLive = (await db.ref('cache/liveMatch').once('value')).val();
        const previousLive = String(storedLive?.matchId || '') === String(fenerbahceMatch.id) ? storedLive : null;
        const score = { home: homeTeam?.score, away: awayTeam?.score };
        const isFinal = String(existingFinalMatch?.matchId || '') === String(fenerbahceMatch.id)
            && Number(existingFinalMatch.finalizedAt) > 0;
        const claim = readLiveClaim({
            matchState,
            knownState: previousLive?.matchState,
            score,
            knownScore: previousLive && { home: previousLive.homeTeam?.score, away: previousLive.awayTeam?.score },
            isFinal
        });
        const claimKey = claim && `${fenerbahceMatch.id} ${claim}`;
        const savedClaim = (await db.ref(LIVE_CLAIM_PATH).once('value')).val();
        if (savedClaim !== claimKey) await db.ref(LIVE_CLAIM_PATH).set(claimKey);
        if (claimKey && !isClaimConfirmed({ claim: claimKey, savedClaim, matchState, kickoffMs: matchTime, now })) {
            await db.ref('ops/health/liveMatchScheduler').update({
                lastRunAt: now,
                completedAt: Date.now(),
                status: 'confirming',
                matchId: String(nextMatch.id || ''),
                espnEventId: String(fenerbahceMatch.id || '')
            });
            console.warn(`⚠️ ESPN says "${claim}"; the last live record stays until a second answer agrees`);
            return;
        }
        if (matchState === 'in' && isFinal) {
            // The match was not over after all, so it gets a new full time later.
            await db.ref().update({
                'cache/lastFinishedMatch/finalizedAt': null,
                [`liveAlerts/${nextMatch.id}/phases/fulltime`]: false
            });
        }
        const homeTeamId = String(homeTeam?.team?.id || '');
        const awayTeamId = String(awayTeam?.team?.id || '');
        const parsedStartTimestamp = Math.floor(new Date(fenerbahceMatch.date || competition?.date).getTime() / 1000);
        const startTimestamp = Number.isFinite(parsedStartTimestamp)
            ? parsedStartTimestamp
            : nextMatch.startTimestamp;
        const rawDetails = competition?.details || [];
        let summaryGoalAssistLookup = new Map();

        const buildScoreboardEvent = (detail, index) => {
            const clock = detail.clock?.displayValue || '';
            const playerName = detail.athletesInvolved?.[0]?.displayName || '';
            const assistKey = `${clock}|${String(playerName).toLowerCase()}`;
            const fallbackAssist = summaryGoalAssistLookup.get(assistKey) || '';
            const assistCandidate = detail.athletesInvolved?.[1]?.displayName || fallbackAssist;
            const isOwnGoal = Boolean(detail.ownGoal);

            return normalizeEventFlags({
                type: detail.type?.text || '',
                clock,
                clockValue: Number.isFinite(Number(detail.clock?.value)) ? Number(detail.clock.value) : null,
                sourceOrder: index,
                team: detail.team?.id || '',
                isGoal: Boolean(detail.scoringPlay),
                isYellowCard: Boolean(detail.yellowCard),
                isRedCard: Boolean(detail.redCard),
                isPenalty: Boolean(detail.penaltyKick),
                isOwnGoal,
                isSubstitution: false,
                player: playerName,
                playerOut: '',
                assist: !isOwnGoal && assistCandidate && assistCandidate !== playerName ? assistCandidate : ''
            });
        };

        const buildSummarySubstitutionEvent = (item, index) => {
            const participants = Array.isArray(item.participants) ? item.participants : [];
            const playerIn = participants[0]?.athlete?.displayName || '';
            const playerOut = participants[1]?.athlete?.displayName || '';

            return normalizeEventFlags({
                type: item.type?.text || 'Substitution',
                clock: item.clock?.displayValue || '',
                clockValue: Number.isFinite(Number(item.clock?.value)) ? Number(item.clock.value) : null,
                sourceOrder: rawDetails.length + index,
                team: item.team?.id || '',
                isGoal: false,
                isYellowCard: false,
                isRedCard: false,
                isPenalty: false,
                isOwnGoal: false,
                isSubstitution: true,
                player: playerIn || item.shortText?.replace(/\s*Substitution\s*$/i, '') || '',
                playerOut,
                assist: ''
            });
        };

        let summaryKeyEvents = [];
        let summaryLineups = null;
        let summaryCompetitors = null;
        let shots;
        let shootout = readEspnShootout({ home: homeTeam, away: awayTeam });
        let leaders = null;
        try {
            const summaryJson = await fetchLiveJson(`${matchLeague}/summary?event=${fenerbahceMatch.id}`);
            summaryKeyEvents = Array.isArray(summaryJson?.keyEvents) ? summaryJson.keyEvents : [];
            summaryGoalAssistLookup = new Map(
                summaryKeyEvents
                    .map(parseSummaryKeyEvent)
                    .filter((event) => event?.isGoal && event.player && event.assist)
                    .map((event) => [
                        `${String(event.clock || '')}|${String(event.player || '').toLowerCase()}`,
                        event.assist
                    ])
            );
            summaryCompetitors = summaryJson?.header?.competitions?.[0]?.competitors;
            summaryLineups = extractLineupsFromSummary(summaryJson, homeTeamId, awayTeamId, summaryKeyEvents);
            shots = extractShotsFromSummary(summaryJson);
            shootout = readEspnShootout({ summaryJson, home: homeTeam, away: awayTeam });
            // Only shown after the whistle; nobody has seen these numbers move during a match.
            if (matchState === 'post') leaders = extractLeadersFromSummary(summaryJson, homeTeamId, awayTeamId);
        } catch (summaryError) {
            console.warn(`⚠️ ESPN summary keyEvents unavailable for ${fenerbahceMatch.id}:`, summaryError.message);
        }

        let lineupObservation = null;
        try {
            lineupObservation = await observeEspnLineups({
                scheduledMatch: nextMatch,
                espnEventId: fenerbahceMatch.id,
                league: matchLeague,
                matchState,
                lineups: summaryLineups,
                homeTeam: {
                    id: homeTeam?.team?.id,
                    name: homeTeam?.team?.displayName,
                    logo: homeTeam?.team?.logo
                },
                awayTeam: {
                    id: awayTeam?.team?.id,
                    name: awayTeam?.team?.displayName,
                    logo: awayTeam?.team?.logo
                },
                now
            });
        } catch (lineupError) {
            console.error('ESPN lineup observation failed:', lineupError?.code || lineupError?.message || 'unknown');
        }

        if (lineupOnly) {
            await db.ref('ops/health/liveMatchScheduler').update({
                lastRunAt: now,
                completedAt: Date.now(),
                status: 'ok',
                mode: 'lineup-discovery',
                matchId: String(nextMatch.id || ''),
                espnEventId: String(fenerbahceMatch.id || ''),
                lineupsAvailable: Boolean(summaryLineups),
                detectionStatus: lineupObservation?.status || 'incomplete'
            });
            return;
        }

        const hasSummary = shots !== undefined;
        if (!hasSummary) {
            // The summary didn't load this minute; the match keeps what it already shows.
            shots = previousLive?.shots || null;
            leaders = previousLive?.leaders || null;
            if (shootout && previousLive) shootout = { ...previousLive.shootout, ...shootout };
        }

        const publishedLineupSnapshot = await db.ref(`cache/matchLineups/${String(nextMatch.id)}`).once('value');
        const publishedLineup = publishedLineupSnapshot.val();
        const effectiveLineups = mergePublishedWithLiveLineups(
            publishedLineup?.lineups,
            summaryLineups || previousLive?.lineups
        );

        // Kicks of a shootout come as goals in the 120th minute; they have a list of their own.
        const scoreboardEvents = rawDetails.filter((detail) => !detail?.shootout).map(buildScoreboardEvent);
        const summaryCardEvents = summaryKeyEvents
            .map((item, index) => {
                const event = parseSummaryKeyEvent(item);
                if (!event?.isYellowCard && !event?.isRedCard) return null;
                return {
                    ...event,
                    sourceOrder: rawDetails.length + index
                };
            })
            .filter(Boolean);
        const mergedCardEvents = mergeEspnCardEvents(
            scoreboardEvents.filter((event) => event.isYellowCard || event.isRedCard),
            summaryCardEvents
        );
        const scoreboardNonCardEvents = scoreboardEvents
            .filter((event) => !event.isYellowCard && !event.isRedCard);
        const summarySubstitutionEvents = summaryKeyEvents
            .filter((item) => item?.type?.type === 'substitution')
            .map(buildSummarySubstitutionEvent)
            .filter((event) => event.clock || event.player);

        const buildEventDedupKey = (event) => ([
            String(event.clock || ''),
            String(event.team || ''),
            String(event.type || '').toLowerCase(),
            String(event.player || '').toLowerCase(),
            String(event.playerOut || '').toLowerCase(),
            String(event.assist || '').toLowerCase(),
            event.isGoal ? 'goal' : '',
            event.isYellowCard ? 'yellow' : '',
            event.isRedCard ? 'red' : '',
            event.isPenalty ? 'penalty' : '',
            event.isSubstitution ? 'sub' : ''
        ].join('|'));

        const readEvents = [...scoreboardNonCardEvents, ...mergedCardEvents, ...summarySubstitutionEvents]
            .map((event) => normalizeEventFlags(event))
            .sort((a, b) => {
                const aClock = getEspnEventClockValue(a);
                const bClock = getEspnEventClockValue(b);
                if (aClock !== bClock) return aClock - bClock;
                return (a.sourceOrder || 0) - (b.sourceOrder || 0);
            })
            .filter((event, idx, arr) => {
                const key = buildEventDedupKey(event);
                return idx === arr.findIndex((candidate) => buildEventDedupKey(candidate) === key);
            });

        const events = keepKnownEvents({ events: readEvents, previous: previousLive, score, hasSummary });

        const homeStatistics = homeTeam?.statistics || [];
        const awayStatistics = awayTeam?.statistics || [];
        const homeStatMap = new Map(homeStatistics.map(stat => [stat.name, stat.displayValue]));
        const awayStatMap = new Map(awayStatistics.map(stat => [stat.name, stat.displayValue]));
        const statNames = Array.from(new Set([
            ...homeStatistics.map(stat => stat.name),
            ...awayStatistics.map(stat => stat.name)
        ]));

        const stats = statNames.map((name) => ({
            name,
            homeValue: homeStatMap.get(name) || '0',
            awayValue: awayStatMap.get(name) || '0'
        }));

        const upsertStat = (name, homeValue, awayValue) => {
            const existingIndex = stats.findIndex((stat) => stat.name === name);
            const payload = {
                name,
                homeValue: String(homeValue),
                awayValue: String(awayValue)
            };

            if (existingIndex >= 0) {
                stats[existingIndex] = payload;
            } else {
                stats.push(payload);
            }
        };

        upsertStat(
            'yellowCards',
            countAttributedCards(events, homeTeamId, 'yellow'),
            countAttributedCards(events, awayTeamId, 'yellow')
        );
        upsertStat(
            'redCards',
            countAttributedCards(events, homeTeamId, 'red'),
            countAttributedCards(events, awayTeamId, 'red')
        );

        // Build the shared live payload.
        const liveData = {
            matchState: matchState,
            matchId: fenerbahceMatch.id,
            league: matchLeague,
            startTimestamp,
            displayClock: fenerbahceMatch.status?.displayClock || '',
            period: fenerbahceMatch.status?.period || 0,
            statusDetail: fenerbahceMatch.status?.type?.detail || '',
            ...describeEspnBreak(fenerbahceMatch.status),
            homeTeam: {
                id: homeTeam?.team?.id,
                name: homeTeam?.team?.displayName,
                logo: homeTeam?.team?.logo,
                score: homeTeam?.score || '0'
            },
            awayTeam: {
                id: awayTeam?.team?.id,
                name: awayTeam?.team?.displayName,
                logo: awayTeam?.team?.logo,
                score: awayTeam?.score || '0'
            },
            events,
            stats,
            lineups: effectiveLineups,
            shots,
            leaders,
            shootout,
            lastUpdated: now
        };

        // Predictions are about 90 minutes plus stoppage time, so extra time does not count.
        const regulation = matchState === 'post' ? getRegulationScore({
            status: fenerbahceMatch.status,
            home: homeTeam,
            away: awayTeam,
            summaryCompetitors,
            details: rawDetails
        }) : null;

        try {
            await publishLiveAlerts({
                matchId: nextMatch.id,
                snapshot: {
                    matchState,
                    statusName: fenerbahceMatch.status?.type?.name || '',
                    period: liveData.period,
                    homeId: liveData.homeTeam.id,
                    awayId: liveData.awayTeam.id,
                    homeCrestId: nextMatch.homeTeam?.id,
                    awayCrestId: nextMatch.awayTeam?.id,
                    homeName: localizeAlertTeamName(liveData.homeTeam.name, nextMatch.homeTeam?.name),
                    awayName: localizeAlertTeamName(liveData.awayTeam.name, nextMatch.awayTeam?.name),
                    homeScore: liveData.homeTeam.score,
                    awayScore: liveData.awayTeam.score,
                    shootout,
                    // Then the fans who predicted get the full-time push like everybody else.
                    isPredictionPending: matchState === 'post' && !regulation,
                    events
                },
                now
            });
        } catch (liveAlertError) {
            console.error('Live alerts failed:', liveAlertError?.code || liveAlertError?.message || liveAlertError);
        }

        // Persist transient live data and durable final-match data.
        if (matchState === 'post') {
            const finalPlan = buildFinalMatchCachePlan({
                liveData,
                existingFinal: existingFinalMatch,
                now
            });
            const fenerbahceSide = Number(nextMatch.homeTeam?.id) === FENERBAHCE_ID ? 'home'
                : Number(nextMatch.awayTeam?.id) === FENERBAHCE_ID ? 'away' : null;
            const lineupSide = resolveFenerbahceSide(finalPlan.finalPayload) || fenerbahceSide;

            let ratings = new Map();
            try {
                const ballot = await publishMotmBallot({
                    finalMatch: finalPlan.finalPayload,
                    opponentName: nextMatch[fenerbahceSide === 'home' ? 'awayTeam' : 'homeTeam']?.name,
                    fetchRatings: () => fetchFenerbahceRatings(nextMatch.id, fenerbahceSide),
                    now
                });
                ratings = ratingsFromBallot(ballot);
            } catch (motmError) {
                console.error('Man of the match ballot failed:', motmError);
            }

            const ratedLineups = applyLineupRatings(liveData.lineups, lineupSide, ratings);
            const finalPayload = { ...finalPlan.finalPayload, lineups: ratedLineups };
            const livePayload = { ...finalPlan.livePayload, lineups: ratedLineups };
            await db.ref('cache/lastFinishedMatch').set(finalPayload);

            if (lineupSide) {
                const finalScore = finalScoreOf(liveData, lineupSide);
                if (!regulation) console.error('90-minute score is not known yet; predictions wait for the next minute');
                try {
                    await scoreMatchPredictions({
                        matchId: nextMatch.id,
                        regulationScore: regulation && {
                            fenerbahce: regulation[lineupSide],
                            opponent: regulation[lineupSide === 'home' ? 'away' : 'home']
                        },
                        extraTimeScore: wentToExtraTime(fenerbahceMatch.status) ? finalScore : null,
                        penalties: describePenalties({
                            shootout: shootout && {
                                fenerbahce: shootout[lineupSide],
                                opponent: shootout[lineupSide === 'home' ? 'away' : 'home']
                            }
                        }),
                        now
                    });
                } catch (predictionError) {
                    console.error('Score prediction scoring failed:', predictionError);
                }

                const starters = fenerbahceStartersFromLineups(liveData.lineups, lineupSide);
                if (starters) {
                    try {
                        await scoreXiPredictions({ matchId: nextMatch.id, starters, now });
                    } catch (xiError) {
                        console.error('Starting XI prediction scoring failed:', xiError);
                    }
                }
                try {
                    await publishPredictionResults({ matchId: nextMatch.id, now });
                } catch (resultPushError) {
                    console.error('Prediction result push failed:', resultPushError?.code || resultPushError?.message || resultPushError);
                }
                await showMatchPredictor({ matchId: nextMatch.id, finalScore, now });
            }

            if (finalPlan.finalizedAt === now) {
                await updateCardsAfterMatch({ matchId: liveData.matchId, league: matchLeague, kickoffMs: matchTime, now });
            }

            if (finalPlan.expired) {
                await db.ref('cache/liveMatch').remove();
            } else {
                await db.ref('cache/liveMatch').set(livePayload);
            }

            const summaryRef = db.ref(`cache/matchSummaries/${String(liveData.matchId)}`);
            const storedSummary = (await summaryRef.once('value')).val();
            if (!storedSummary || isUnfinishedSummary(storedSummary) || isOutdatedSummary(storedSummary, liveData)) {
                const summaryPayload = buildSummaryPayloadFromLiveData({ ...liveData, lineups: ratedLineups }, now, 'live-post-final');
                await summaryRef.set(summaryPayload);
                console.log(`🧾 Match summary stored for fixture: ${liveData.matchId}`);
            } else {
                if (ratings.size > 0 && ratedLineups) await summaryRef.child('lineups').set(ratedLineups);
                // ESPN still corrects its numbers in the first minutes after the whistle.
                if (shots) await summaryRef.child('shots').set(shots);
                if (leaders) await summaryRef.child('leaders').set(leaders);
                if (shootout) await summaryRef.child('shootout').set(shootout);
            }

            try {
                await savePlayerMatch({
                    match: { ...liveData, lineups: ratedLineups },
                    matchId: String(liveData.matchId),
                    dateMs: matchTime,
                    seasonStartYear: getSeasonStartYear(new Date(matchTime))
                });
            } catch (playerMatchError) {
                console.error('Player match rows failed:', playerMatchError?.message || playerMatchError);
            }
        } else {
            await db.ref('cache/liveMatch').set(liveData);
        }
        await db.ref('ops/health/liveMatchScheduler').update({
            lastRunAt: now,
            completedAt: Date.now(),
            status: 'ok',
            matchId: String(nextMatch.id || ''),
            espnEventId: String(fenerbahceMatch.id || ''),
            lineupsAvailable: Boolean(effectiveLineups)
        });
        console.log(`✅ Live match updated: ${liveData.homeTeam.name} ${liveData.homeTeam.score} - ${liveData.awayTeam.score} ${liveData.awayTeam.name} [${matchState}]`);

    } catch (error) {
        console.error('❌ Live match update failed:', error);
        await db.ref('ops/health/liveMatchScheduler').update({
            lastRunAt: Date.now(),
            status: 'error',
            errorCode: error?.code || 'live-match/unknown'
        }).catch(() => {});
    }
};

// National matches ride on this scheduler, so they need no job of their own.
const updateLiveMatchEurope = onSchedule({
    schedule: "every 1 minutes",
    region: PRIMARY_REGION,
    secrets: [rapidApiKey, rapidApiHost]
}, async (event) => {
    await runUpdateLiveMatch(event);
    await updateNationalMatches().catch((error) => {
        console.error('National match update failed:', error?.code || error?.message || 'unknown');
    });
});

module.exports = {
    updateLiveMatchEurope,
    runUpdateLiveMatch
};
