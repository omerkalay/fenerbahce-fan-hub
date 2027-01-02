const { onSchedule } = require("firebase-functions/v2/scheduler");
const { db, rapidApiKey, rapidApiHost, sleep, formatDateKey } = require('../config');
const { fetchNextMatches, fetchLastMatches, fetchSquad, flushSofascoreHealth, getLatestQuota } = require('../services/sofascore');
const { runHealthCheck, saveRefreshParts } = require('../services/healthAlerts');
const { refreshCachedImagesForCache } = require('../services/imageCache');
const {
    readRefreshCache,
    createRefreshCache,
    applyMatchFetchSuccess,
    applyMatchFetchFailure
} = require('../utils/cacheRefresh');
const {
    mergeCupFixturesIntoCache,
    shouldFetchCupResults
} = require('../utils/cupFixtures');
const { refreshUefaJourneyCache } = require('../services/uefaJourney');
const { refreshDataSnapshots } = require('../services/dataSnapshots');
const { canFetchOwnPhoto } = require('../utils/requestQuota');
const { PRIMARY_REGION } = require('../regions');
const { finalizeMotmBallots } = require('../services/motmAwards');
const { refreshOpponentAnalysis } = require('../services/opponentAnalysis');
const { refreshOpponentPlayers } = require('../services/opponentPlayers');
const { refreshSharedPlayers } = require('../services/sharedPlayers');
const { refreshBirthdays } = require('../services/birthdays');
const { refreshCountryPoints } = require('../services/countryPoints');
const { refreshEuropeanTrips } = require('../services/europeanTrips');
const { refreshStreaks } = require('../services/streaks');
const { refreshCoaches } = require('../services/coaches');
const { refreshOpponentRecords } = require('../services/opponentRecords');
const { refreshLeagueKeepers } = require('../services/leagueKeepers');
const { refreshEuropeanGoals } = require('../services/europeanGoals');
const { refreshLeagueMatches } = require('../services/leagueMatches');
const { refreshFormerPlayers } = require('../services/formerPlayers');
const { refreshRankingPhotos } = require('../services/rankingPhotos');
const { refreshLeaguePhotos } = require('../services/leaguePhotos');
const { refreshSquadValues, saveSquadValue } = require('../services/squadValues');
const { cleanupPredictions, scoreMissedCupPredictions } = require('../services/predictions');
const { scoreMissedEspnPredictions } = require('../services/missedResults');
const { resetMovedMatches } = require('../services/movedMatches');
const { cleanupLiveAlerts } = require('../services/liveAlerts');
const { archiveSquadPlayers } = require('../services/playerArchive');
const { refreshCardTracking } = require('../services/cardTracking');
const { cleanupMatchReactions } = require('../services/matchReactions');
const { syncPlayerMatches } = require('../services/playerMatches');
const { syncCupPlayerMatches } = require('../services/cupPlayerMatches');
const { refreshNationalMatches } = require('../services/nationalMatches');
const { refreshPlayerRoles } = require('../services/playerRoles');
const { refreshTransfers } = require('../services/transfers');
const { refreshTransferWindows } = require('../services/transferWindows');
const { refreshRankPredictions } = require('../services/rankPredictions');
const { cleanupXiPredictions, syncXiPicks } = require('../services/xiPredictions');

/** The photo steps stop here; what is left of the 540 seconds belongs to the cleanup. */
const PHOTO_LIMIT_MS = 440 * 1000;

const deletePaths = async (paths) => {
    if (paths.length > 0) await db.ref().update(Object.fromEntries(paths.map((path) => [path, null])));
    return paths.length;
};

/**
 * Drops the match polls of other matches; without a fresh fixture list nothing
 * is known to be old. A match that left the list before its kickoff keeps its
 * votes until the next morning, in case the list was wrong.
 */
const cleanupPolls = async ({ nextMatch, matchFetchStatus }, previousMatch = null) => {
    if (matchFetchStatus !== 'ok') return 0;
    const kept = [nextMatch, Number(previousMatch?.startTimestamp) * 1000 > Date.now() ? previousMatch : null]
        .filter(Boolean).map(({ id }) => String(id));
    const polls = (await db.ref('match_polls').once('value')).val() || {};
    return deletePaths(Object.keys(polls)
        .filter((matchId) => !kept.includes(matchId))
        .map((matchId) => `match_polls/${matchId}`));
};

/** Drops the records of reminders already sent for matches that are over or have a new kickoff. */
const cleanupSentNotifications = async ({ next3Matches, matchFetchStatus }, previousMatches) => {
    const oldKickoffs = new Map(Object.values(previousMatches || {}).map((match) => [String(match?.id), match?.startTimestamp]));
    const activeMatchIds = new Set(next3Matches
        .filter(({ id, startTimestamp }) => (oldKickoffs.get(String(id)) ?? startTimestamp) === startTimestamp)
        .map((match) => String(match.id)));
    const today = formatDateKey(Date.now());
    const accounts = (await db.ref('notifications').once('value')).val() || {};
    return deletePaths(Object.entries(accounts).flatMap(([accountId, account]) => [
        ...(matchFetchStatus === 'ok' ? Object.keys(account.sentNotifications || {}) : [])
            .filter((matchId) => !activeMatchIds.has(matchId))
            .map((matchId) => `notifications/${accountId}/sentNotifications/${matchId}`),
        ...(account.lastDailyNotification && account.lastDailyNotification !== today
            ? [`notifications/${accountId}/lastDailyNotification`] : [])
    ]));
};

/**
 * Runs once per day, fetching SofaScore and ESPN data into the Firebase cache.
 * The 03:00 UTC schedule is 06:00 in Istanbul.
 */
const runDailyDataRefresh = async (_event) => {
    const runStartedAt = Date.now();
    let runStatus = 'ok';
    let errorCode = null;
    /** What could not be refreshed today, by its key in REFRESH_PARTS. */
    const failedParts = {};
    console.log('⏰ Daily data refresh started (03:00 UTC = 06:00 TR)');

    try {
        const now = Date.now();
        const referenceDate = new Date(now);
        const existingCache = await readRefreshCache(db);
        let cache = createRefreshCache({ existingCache, now, referenceDate });

        // 1. Fetch matches from SofaScore
        console.log('1️⃣ Fetching matches from SofaScore...');
        let events = [];
        try {
            const answer = await fetchNextMatches();
            events = answer.events;
            cache = applyMatchFetchSuccess(cache, events, { brokenCount: answer.brokenCount, now, referenceDate });
            cache = mergeCupFixturesIntoCache(cache, events, {
                seasonStartYear: cache.season.startYear,
                now
            });
            if (events.length > 0) {
                console.log(`✅ Fetched ${events.length} matches`);
            } else {
                console.log('No upcoming matches returned');
            }
        } catch (error) {
            cache = applyMatchFetchFailure(cache);
            console.error(`❌ Match fetch failed: ${error.message}`);
        }

        await sleep(2000); // Rate limit protection

        const currentCupPayload = cache.cupFixtures?.[cache.season.startYear];
        if (shouldFetchCupResults(currentCupPayload?.matches, now)) {
            console.log('1️⃣ Updating completed Türkiye Kupası fixtures from SofaScore...');
            try {
                const lastEvents = await fetchLastMatches();
                cache = mergeCupFixturesIntoCache(cache, lastEvents, {
                    seasonStartYear: cache.season.startYear,
                    now
                });
                console.log('✅ Türkiye Kupası fixture results updated');
            } catch (error) {
                console.error(`❌ Türkiye Kupası result refresh failed: ${error.message}`);
            }
            await sleep(1000);
        }

        // 2. Fetch squad from SofaScore
        console.log('2️⃣ Fetching squad from SofaScore...');
        try {
            cache.squad = await fetchSquad();
            console.log(`✅ Fetched ${cache.squad.length} players`);
            try {
                await archiveSquadPlayers({ squad: cache.squad, now });
            } catch (archiveError) {
                failedParts.playerArchive = archiveError;
                console.error(`❌ Player archive update failed: ${archiveError.message}`);
            }
        } catch (error) {
            console.error(`❌ Squad fetch failed: ${error.message}`);
        }

        // 3. Save to Firebase
        console.log('3️⃣ Saving to Firebase cache...');
        const cacheUpdates = { ...cache };
        delete cacheUpdates.uefaJourney;
        await db.ref('cache').update(cacheUpdates);
        try {
            const moved = await resetMovedMatches({ matches: cache.next3Matches, now });
            if (moved > 0) console.log(`📆 Matches with a new kickoff: ${moved} started over`);
        } catch (moveError) {
            failedParts.cleanup = moveError;
            console.error('Reset of moved matches failed:', moveError);
        }
        try {
            const snapshotResults = await refreshDataSnapshots({
                resources: 'all',
                seasonStartYear: cache.season.startYear,
                now
            });
            const failedSnapshot = snapshotResults.find((result) => result.status === 'error');
            if (failedSnapshot) {
                failedParts.dataSnapshots = new Error(`${failedSnapshot.resource}: ${failedSnapshot.errorCode}`);
                console.warn('Core data snapshots completed with preserved fallback data:', snapshotResults);
            } else {
                console.log('Core data snapshots refreshed successfully');
            }
        } catch (error) {
            failedParts.dataSnapshots = error;
            console.error(`❌ Core data snapshot refresh failed: ${error.message}`);
        }
        let europeSlug = null;
        try {
            const journey = await refreshUefaJourneyCache(cache.season.startYear, { now });
            europeSlug = journey?.participation?.competition?.mainSlug || null;
            console.log('✅ UEFA journey cache updated');
        } catch (error) {
            failedParts.uefaJourney = error;
            console.error(`❌ UEFA journey refresh failed: ${error.message}`);
        }
        try {
            const points = await refreshCountryPoints({ seasonStartYear: cache.season.startYear, now });
            console.log(points ? '✅ UEFA country points updated' : 'ℹ️ No UEFA country points for this season yet');
        } catch (error) {
            failedParts.countryPoints = error;
            console.error(`❌ UEFA country points refresh failed: ${error.message}`);
        }
        try {
            const former = await refreshFormerPlayers({ seasonStartYear: cache.season.startYear, now });
            console.log(`👋 Former players: ${former.length} listed`);
        } catch (error) {
            failedParts.formerPlayers = error;
            console.error(`❌ Former player refresh failed: ${error.message}`);
        }
        let opponentEspnId = null;
        let opponentStarters = [];
        try {
            const analysis = await refreshOpponentAnalysis({ nextMatch: cache.nextMatch, now });
            console.log(analysis ? '✅ Opponent analysis cached' : 'ℹ️ No opponent analysis for the next match');
            opponentEspnId = analysis?.opponent?.id || null;
            opponentStarters = (analysis?.lastLineup?.starters || []).map(({ name }) => name);
            const shared = await refreshSharedPlayers({ analysis, squad: cache.squad, now });
            console.log(`👕 Players of both clubs: ${shared}`);
        } catch (error) {
            failedParts.opponentAnalysis = error;
            console.error(`❌ Opponent analysis refresh failed: ${error.message}`);
        }
        try {
            const streaks = await refreshStreaks({ seasonStartYear: cache.season.startYear, now });
            console.log(`🔥 Streaks: ${streaks.length} running`);
        } catch (error) {
            failedParts.streaks = error;
            console.error(`❌ Streak refresh failed: ${error.message}`);
        }
        try {
            const coaches = await refreshCoaches({ seasonStartYear: cache.season.startYear, now });
            console.log(`🧑‍🏫 Coaches: ${coaches.length} listed`);
        } catch (error) {
            failedParts.coaches = error;
            console.error(`❌ Coach refresh failed: ${error.message}`);
        }
        try {
            const records = await refreshOpponentRecords({ seasonStartYear: cache.season.startYear, now });
            console.log(`🆚 Opponents: ${records.clubs} clubs, ${records.withoutScorers} matches still without scorers`);
        } catch (error) {
            failedParts.opponentRecords = error;
            console.error(`❌ Opponent record refresh failed: ${error.message}`);
        }
        try {
            const keepers = await refreshLeagueKeepers({ seasonStartYear: cache.season.startYear, now });
            console.log(`🧤 League keepers: ${keepers.length} listed`);
        } catch (error) {
            failedParts.leagueKeepers = error;
            console.error(`❌ League keeper refresh failed: ${error.message}`);
        }
        try {
            const matches = await refreshEuropeanGoals({ seasonStartYear: cache.season.startYear, now });
            console.log(`🥅 European goals: ${matches.length} matches`);
        } catch (error) {
            failedParts.europeanGoals = error;
            console.error(`❌ European goal refresh failed: ${error.message}`);
        }
        try {
            const cities = await refreshEuropeanTrips({ seasonStartYear: cache.season.startYear, now });
            console.log(`🗺️ European trips: ${cities.length} cities`);
        } catch (error) {
            failedParts.europeanTrips = error;
            console.error(`❌ European trip refresh failed: ${error.message}`);
        }
        try {
            const { matchIds } = await refreshLeagueMatches({ seasonStartYear: cache.season.startYear, now });
            console.log(`📊 League matches: ${matchIds.length} read`);
        } catch (error) {
            failedParts.leagueMatches = error;
            console.error(`❌ League match refresh failed: ${error.message}`);
        }
        try {
            const cards = await refreshCardTracking({ seasonStartYear: cache.season.startYear, now });
            console.log(`🟨 Card tracking: ${cards.matchCount} league matches counted, ${cards.statusCount} players listed`);
        } catch (error) {
            failedParts.cardTracking = error;
            console.error(`❌ Card tracking refresh failed: ${error.message}`);
        }
        try {
            const saved = await syncPlayerMatches({ seasonStartYear: cache.season.startYear, now });
            console.log(`👤 Player match rows: ${saved} matches saved`);
        } catch (error) {
            failedParts.playerMatches = error;
            console.error(`❌ Player match sync failed: ${error.message}`);
        }
        try {
            const saved = await syncCupPlayerMatches({
                matches: cache.cupFixtures?.[cache.season.startYear]?.matches,
                seasonStartYear: cache.season.startYear,
                now
            });
            console.log(`🏆 Türkiye Kupası player rows: ${saved} matches saved`);
        } catch (error) {
            failedParts.cupPlayerMatches = error;
            console.error(`❌ Türkiye Kupası player sync failed: ${error.message}`);
        }
        try {
            const checked = await refreshPlayerRoles({ squad: cache.squad, seasonStartYear: cache.season.startYear, now });
            console.log(`🧭 Player roles: ${checked} players checked`);
        } catch (error) {
            failedParts.playerRoles = error;
            console.error(`❌ Player role refresh failed: ${error.message}`);
        }
        try {
            const listed = await refreshBirthdays({ squad: cache.squad });
            console.log(`🎂 Birthdays: ${listed} listed`);
        } catch (error) {
            failedParts.birthdays = error;
            console.error(`❌ Birthday refresh failed: ${error.message}`);
        }
        try {
            const moves = await refreshTransfers({ squad: cache.squad, seasonStartYear: cache.season.startYear, now });
            console.log(`🔁 Transfers: ${moves?.length ?? 0} listed`);
        } catch (error) {
            failedParts.transfers = error;
            console.error(`❌ Transfer refresh failed: ${error.message}`);
        }
        try {
            const countries = await refreshTransferWindows({ now });
            console.log(`🗓️ Transfer windows: ${Object.keys(countries).length} countries`);
        } catch (error) {
            failedParts.transferWindows = error;
            console.error(`❌ Transfer window refresh failed: ${error.message}`);
        }
        try {
            const listed = await refreshNationalMatches({ squad: cache.squad });
            console.log(`🌍 National matches: ${listed} listed`);
        } catch (error) {
            failedParts.nationalMatches = error;
            console.error(`❌ National match refresh failed: ${error.message}`);
        }
        // Points and awards come before the photos, which take the longest and can wait a day.
        // Record closed man-of-the-match ballots, then drop old ones.
        try {
            const motmSummary = await finalizeMotmBallots();
            console.log(`🏅 Man of the match: recorded ${motmSummary.recorded}, removed ${motmSummary.removed}`);
        } catch (motmError) {
            failedParts.motm = motmError;
            console.error('Man of the match finalization failed:', motmError);
        }

        try {
            const scored = await scoreMissedCupPredictions({ matches: cache.cupFixtures?.[cache.season.startYear]?.matches });
            if (scored > 0) console.log(`🎯 Score predictions: scored ${scored} cup matches from the fixture list`);
            const missed = await scoreMissedEspnPredictions({ now });
            if (missed > 0) console.log(`🎯 Predictions: scored ${missed} matches whose end was missed live`);
            const removed = await cleanupPredictions({ keepMatchIds: [cache.nextMatch?.id] });
            console.log(`🎯 Score predictions: removed ${removed} old match records`);
        } catch (predictionError) {
            failedParts.cleanup = predictionError;
            console.error('Score prediction cleanup failed:', predictionError);
        }

        try {
            await syncXiPicks();
            const removed = await cleanupXiPredictions({ keepMatchIds: [cache.nextMatch?.id].filter((id) => id != null) });
            console.log(`🧩 Starting XI predictions: removed ${removed} old match records`);
        } catch (xiError) {
            failedParts.xiPredictions = xiError;
            console.error('Starting XI prediction cleanup failed:', xiError);
        }

        try {
            const rankSummary = await refreshRankPredictions();
            console.log(`🏁 Final place predictions: published ${rankSummary.published}, scored ${rankSummary.scored}`);
        } catch (rankError) {
            failedParts.rankPredictions = rankError;
            console.error('Final place prediction refresh failed:', rankError);
        }

        // Every photo step leaves the same requests for cup matches and ends in time for the cleanup.
        const matches = [...events, ...(cache.cupFixtures?.[cache.season.startYear]?.matches || [])];
        const deadline = runStartedAt + PHOTO_LIMIT_MS;
        try {
            const imageStats = await refreshCachedImagesForCache(cache, {
                canFetch: () => Date.now() < deadline && canFetchOwnPhoto(getLatestQuota(), now, matches)
            });
            console.log('Image cache refresh complete:', imageStats);
        } catch (error) {
            failedParts.images = error;
            console.error(`Image cache refresh failed: ${error.message}`);
        }
        // Last, so the fixture, the squad and our own pictures come before opponent photos.
        try {
            const photos = await refreshOpponentPlayers({
                nextMatch: cache.nextMatch,
                espnTeamId: opponentEspnId,
                starterNames: opponentStarters,
                onSquad: (club) => saveSquadValue({ ...club, now }),
                matches,
                deadline,
                now
            });
            if (photos) console.log(`📸 Opponent photos: ${photos.stored} of ${photos.players} players`);
        } catch (error) {
            failedParts.opponentPhotos = error;
            console.error(`❌ Opponent photo refresh failed: ${error.message}`);
        }
        // Before the ranking photos, which use the squads read here.
        try {
            const values = await refreshSquadValues({ squad: cache.squad, events, matches, deadline, now });
            console.log(`💶 Squad values: ${values.known} of ${values.clubs} league clubs`);
        } catch (error) {
            failedParts.squadValues = error;
            console.error(`❌ Squad value refresh failed: ${error.message}`);
        }
        try {
            const photos = await refreshRankingPhotos({ seasonStartYear: cache.season.startYear, europeSlug, events, matches, deadline, now });
            if (photos) console.log(`📸 Ranking photos: ${photos.listed} of ${photos.players} players, ${photos.stored} stored, ${photos.quotaLeft} requests left`);
        } catch (error) {
            failedParts.rankingPhotos = error;
            console.error(`❌ Ranking photo refresh failed: ${error.message}`);
        }
        // Last of all RapidAPI calls: only what is left over fills the rest of the league.
        try {
            const photos = await refreshLeaguePhotos({ matches, deadline, now });
            if (photos) console.log(`📸 League photos: ${photos.stored} of ${photos.players} players, ${photos.missing} without one, ${photos.quotaLeft} requests left`);
        } catch (error) {
            failedParts.leaguePhotos = error;
            console.error(`❌ League photo refresh failed: ${error.message}`);
        }
        console.log(`✨ Cache updated at ${new Date().toISOString()}`);

        // 5. Remove poll data that no longer belongs to the current match.
        console.log('5️⃣ Cleaning up old poll data...');
        try {
            const removed = await cleanupPolls(cache, existingCache.nextMatch);
            console.log(`🗑️ Match polls: removed ${removed} old records`);
        } catch (pollError) {
            failedParts.cleanup = pollError;
            console.error('Match poll cleanup failed:', pollError);
        }

        try {
            const removed = await cleanupLiveAlerts({ keepMatchIds: [cache.nextMatch?.id].filter((id) => id != null) });
            console.log(`🔔 Live alerts: removed ${removed} old match states`);
        } catch (liveAlertError) {
            failedParts.cleanup = liveAlertError;
            console.error('Live alert cleanup failed:', liveAlertError);
        }

        try {
            const removed = await cleanupMatchReactions({ keepMatchIds: [cache.nextMatch?.id].filter((id) => id != null) });
            console.log(`💬 Match reactions: removed ${removed} old match streams`);
        } catch (reactionError) {
            failedParts.cleanup = reactionError;
            console.error('Match reaction cleanup failed:', reactionError);
        }

        // 6. Remove sent-notification records for matches outside the active window.
        console.log('6️⃣ Cleaning up old notification records...');
        try {
            const removed = await cleanupSentNotifications(cache, existingCache.next3Matches);
            console.log(`🗑️ Sent notifications: removed ${removed} old records`);
        } catch (notificationError) {
            failedParts.cleanup = notificationError;
            console.error('Sent notification cleanup failed:', notificationError);
        }
    } catch (error) {
        runStatus = 'error';
        errorCode = error?.code || 'daily-refresh/unknown';
        console.error('❌ Daily refresh failed:', error);
    } finally {
        await db.ref('ops/health/dailyDataRefresh').set({
            lastRunAt: runStartedAt,
            completedAt: Date.now(),
            durationMs: Date.now() - runStartedAt,
            status: runStatus,
            errorCode
        }).catch((healthError) => {
            console.error('Daily refresh health update failed:', healthError?.code || 'unknown');
        });
        await saveRefreshParts({ failedParts, isComplete: runStatus === 'ok', now: runStartedAt }).catch((healthError) => {
            console.error('Refresh part health update failed:', healthError?.code || 'unknown');
        });
        await flushSofascoreHealth(db).catch((healthError) => {
            console.error('SofaScore health update failed:', healthError?.code || 'unknown');
        });
        // Tell the admin right away instead of waiting for the hourly check.
        await runHealthCheck().catch((alertError) => {
            console.error('Health alert check failed:', alertError?.code || alertError?.message || 'unknown');
        });
    }
};

const dailyDataRefreshOptions = {
    schedule: "0 3 * * *",
    // Photos, ESPN data and the cleanup steps can outlast the default minute.
    timeoutSeconds: 540,
    // The day's data and the picture tool together no longer fit in the default 256 MiB.
    memory: '512MiB',
    secrets: [rapidApiKey, rapidApiHost]
};

const dailyDataRefreshEurope = onSchedule({
    ...dailyDataRefreshOptions,
    region: PRIMARY_REGION
}, runDailyDataRefresh);

module.exports = {
    dailyDataRefreshEurope,
    runDailyDataRefresh
};
