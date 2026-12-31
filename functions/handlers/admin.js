const { db, adminRefreshKey, sleep } = require('../config');
const { fetchNextMatches, fetchLastMatches, fetchSquad, flushSofascoreHealth, getLatestQuota } = require('../services/sofascore');
const { refreshCachedImagesForCache } = require('../services/imageCache');
const { archiveSquadPlayers } = require('../services/playerArchive');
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
const { canFetchOwnPhoto } = require('../utils/requestQuota');
const { refreshUefaJourneyCache } = require('../services/uefaJourney');
const { refreshDataSnapshots } = require('../services/dataSnapshots');

async function handleHealth(req, res) {
    const cacheSnapshot = await db.ref('cache/lastUpdate').once('value');
    const lastUpdate = cacheSnapshot.val();

    const imageCacheSnapshot = await db.ref('imageCache/meta').once('value');
    const imageCache = imageCacheSnapshot.val() || null;

    return res.json({
        status: 'ok',
        platform: 'Firebase Cloud Functions',
        lastCacheUpdate: lastUpdate ? new Date(lastUpdate).toISOString() : null,
        imageCache
    });
}

async function handleRefresh(req, res) {
    const adminKey = req.headers['x-admin-key'];
    if (!adminKey || adminKey !== adminRefreshKey.value()) {
        return res.status(403).json({ error: 'Forbidden' });
    }
    console.log('Manual refresh triggered');

    try {
        const now = Date.now();
        const referenceDate = new Date(now);
        const existingCache = await readRefreshCache(db);
        let cache = createRefreshCache({ existingCache, now, referenceDate });

        // Fetch matches
        let events = [];
        try {
            const answer = await fetchNextMatches();
            events = answer.events;
            cache = applyMatchFetchSuccess(cache, events, { brokenCount: answer.brokenCount, now, referenceDate });
            cache = mergeCupFixturesIntoCache(cache, events, {
                seasonStartYear: cache.season.startYear,
                now
            });
        } catch (error) {
            cache = applyMatchFetchFailure(cache);
            console.error('Match fetch failed:', error.message);
        }

        await sleep(1000);

        const currentCupPayload = cache.cupFixtures?.[cache.season.startYear];
        if (shouldFetchCupResults(currentCupPayload?.matches, now)) {
            try {
                const lastEvents = await fetchLastMatches();
                cache = mergeCupFixturesIntoCache(cache, lastEvents, {
                    seasonStartYear: cache.season.startYear,
                    now
                });
            } catch (error) {
                console.error(`Türkiye Kupası result refresh failed: ${error.message}`);
            }
            await sleep(1000);
        }

        // Fetch squad
        try {
            cache.squad = await fetchSquad();
            await archiveSquadPlayers({ squad: cache.squad }).catch((archiveError) => {
                console.error('Player archive update failed:', archiveError.message);
            });
        } catch (error) {
            console.error('Squad fetch failed:', error.message);
        }

        const cacheUpdates = { ...cache };
        delete cacheUpdates.uefaJourney;
        await db.ref('cache').update(cacheUpdates);
        let dataSnapshots = null;
        try {
            dataSnapshots = await refreshDataSnapshots({
                resources: 'all',
                seasonStartYear: cache.season.startYear,
                now
            });
        } catch (error) {
            console.error(`Core data snapshot refresh failed: ${error.message}`);
        }
        // The live score of the coming cup matches stays paid for, as in the morning refresh.
        const cupMatches = [...events, ...(cache.cupFixtures?.[cache.season.startYear]?.matches || [])];
        let uefaJourney = null;
        try {
            uefaJourney = await refreshUefaJourneyCache(cache.season.startYear, { now });
        } catch (error) {
            console.error(`UEFA journey refresh failed: ${error.message}`);
        }
        const imageStats = await refreshCachedImagesForCache(cache, {
            canFetch: () => canFetchOwnPhoto(getLatestQuota(), now, cupMatches)
        });

        return res.json({
            success: true,
            message: 'Cache refreshed',
            lastUpdate: cache.lastUpdate ? new Date(cache.lastUpdate).toISOString() : null,
            stats: {
                matches: cache.next3Matches.length,
                squad: cache.squad.length,
                uefaJourney: uefaJourney?.participation?.state || null,
                dataSnapshots,
                images: imageStats
            }
        });

    } catch (error) {
        console.error('Refresh error:', error);
        return res.status(500).json({ error: 'Refresh failed', details: error.message });
    } finally {
        await flushSofascoreHealth(db).catch(() => {});
    }
}

module.exports = { handleHealth, handleRefresh };
