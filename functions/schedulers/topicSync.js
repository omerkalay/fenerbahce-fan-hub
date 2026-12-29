const { onSchedule } = require("firebase-functions/v2/scheduler");
const { admin, db } = require('../config');
const { PRIMARY_REGION } = require('../regions');
const { runScheduledHealthCheck } = require('../services/healthAlerts');
const { cleanupExpiredShares } = require('../services/shares');
const { announceRivalDrops } = require('../services/rivalDrops');
const { announceSquadNews } = require('../services/squadNews');
const { announceTransfers } = require('../services/transfers');
const { cleanupFanPolls } = require('../services/fanPolls');
const { buildGoneDeviceUpdates, syncAccountTopic, unsubscribeLeftDevice } = require('../services/topicSubscription');
const { listDeviceTokens } = require('../utils/deviceTokens');

const readTopicSyncWork = async (database) => {
    const notificationsRef = database.ref('notifications');
    const [pendingSnapshot, cleanupSnapshot] = await Promise.all([
        notificationsRef
            .orderByChild('topicSync/allFans/pending')
            .equalTo(true)
            .once('value'),
        notificationsRef
            .orderByChild('topicSync/allFans/oldTokenToCleanup')
            .startAt('')
            .once('value')
    ]);

    const workByUser = new Map();
    for (const snapshot of [pendingSnapshot, cleanupSnapshot]) {
        for (const [userId, data] of Object.entries(snapshot.val() || {})) {
            workByUser.set(userId, data);
        }
    }
    return Array.from(workByUser, ([userId, data]) => ({ userId, data }));
};

const createTopicSyncReconciler = ({
    database = db,
    messaging = admin.messaging(),
    now = () => Date.now()
} = {}) => async () => {
    try {
        const work = await readTopicSyncWork(database);
        if (work.length > 0) {
            console.log(`[topicSync] reconciling users=${work.length}`);
        }

        for (const { userId, data } of work) {
            const allFans = data.topicSync?.allFans;
            if (!allFans) continue;

            const syncPath = `notifications/${userId}/topicSync/allFans`;
            let primarySyncReady = !allFans.pending;

            if (allFans.pending) {
                const { desired, token } = allFans;
                const deviceTokens = listDeviceTokens(data);
                const tokens = deviceTokens.length > 0 || !token ? deviceTokens : [token];

                if (tokens.length === 0 && desired) {
                    await database.ref(syncPath).update({
                        lastAttemptAt: now(),
                        lastError: 'no token available'
                    });
                } else {
                    const { error, gone } = await syncAccountTopic({ messaging, tokens, desired });
                    if (gone.length > 0) {
                        await database.ref().update(buildGoneDeviceUpdates({ userId, record: data, gone, now: now() }));
                    }
                    if (error) {
                        await database.ref(syncPath).update({ lastAttemptAt: now(), lastError: error });
                        console.error(`Topic sync failed for ${userId.slice(0, 8)}...`, error);
                    } else {
                        await database.ref(syncPath).update({
                            pending: false,
                            lastAttemptAt: now(),
                            lastSyncedAt: now(),
                            lastError: null
                        });
                        primarySyncReady = true;
                    }
                }
            }

            if (primarySyncReady && allFans.oldTokenToCleanup) {
                const cleared = await unsubscribeLeftDevice({ messaging, token: allFans.oldTokenToCleanup, userId });
                if (cleared) await database.ref(`${syncPath}/oldTokenToCleanup`).set(null);
            }
        }
    } catch (error) {
        console.error('Topic sync reconcile failed:', error);
    }
};

const runTopicSyncReconciler = createTopicSyncReconciler();

// The admin health check, the cleanups and the squad and rival news ride on this scheduler, so they need no job of their own.
const reconcileTopicSyncEurope = onSchedule(
    { schedule: "every 5 minutes", maxInstances: 1, region: PRIMARY_REGION },
    async (event) => {
        await runTopicSyncReconciler(event);
        await runScheduledHealthCheck().catch((error) => {
            console.error('Health alert check failed:', error?.code || error?.message || 'unknown');
        });
        await cleanupExpiredShares().catch((error) => {
            console.error('Share cleanup failed:', error?.code || error?.message || 'unknown');
        });
        await cleanupFanPolls().catch((error) => {
            console.error('Fan poll cleanup failed:', error?.code || error?.message || 'unknown');
        });
        await announceSquadNews().catch((error) => {
            console.error('Squad news failed:', error?.code || error?.message || 'unknown');
        });
        await announceTransfers().catch((error) => {
            console.error('Transfer news failed:', error?.code || error?.message || 'unknown');
        });
        await announceRivalDrops().catch((error) => {
            console.error('Rival results failed:', error?.code || error?.message || 'unknown');
        });
    }
);

module.exports = {
    reconcileTopicSyncEurope,
    createTopicSyncReconciler,
    readTopicSyncWork
};
