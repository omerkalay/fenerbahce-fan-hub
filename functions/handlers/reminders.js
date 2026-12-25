const { admin, db } = require('../config');
const { requireAuthenticatedUid } = require('./middleware');
const {
    buildNotificationOptions,
    countActiveOptions,
    isDisablingAll,
    isValidTokenFormat,
    resolveTrustedOldToken,
    canCleanupOldTokenNow,
    buildSavedOptions
} = require('./notificationLogic');
const { buildGoneDeviceUpdates, syncAccountTopic, unsubscribeLeftDevice } = require('../services/topicSubscription');
const { getDeviceKey, listDeviceTokens, planDeviceRegistration } = require('../utils/deviceTokens');
const { DEFAULT_ON_OPTIONS, isNotificationOptionOn } = require('../utils/notificationDefaults');

/** Options that are on by default, plus shares; the rest are off unless the fan picks them. */
const KEPT_OPTION_KEYS = [...DEFAULT_ON_OPTIONS, 'shares'];

async function handleReminder(req, res) {
    const authenticatedUid = await requireAuthenticatedUid(req, res);
    if (!authenticatedUid) {
        return;
    }

    const { uid, fcmToken, oldFcmToken, multiDevice, options } = req.body || {};

    if (uid && uid !== authenticatedUid) {
        return res.status(403).json({ error: 'UID mismatch' });
    }

    if (!options || typeof options !== 'object') {
        return res.status(400).json({ error: 'Missing options' });
    }

    if (!fcmToken && !isDisablingAll(options)) {
        return res.status(400).json({ error: 'Missing fcmToken' });
    }

    if (!isValidTokenFormat(fcmToken) || !isValidTokenFormat(oldFcmToken)) {
        return res.status(400).json({ error: 'Invalid token format' });
    }

    try {
        const currentSnapshot = await db.ref(`notifications/${authenticatedUid}`).once('value');
        const currentData = currentSnapshot.val() || {};

        const basePath = `notifications/${authenticatedUid}`;
        const rootUpdates = {};
        const now = Date.now();

        const storedTokens = listDeviceTokens(currentData);
        const trustedOldFcmToken = resolveTrustedOldToken({ oldFcmToken, fcmToken, storedTokens, multiDevice });
        const registration = fcmToken
            ? planDeviceRegistration({ record: currentData, token: fcmToken, replacedToken: trustedOldFcmToken, now })
            : { tokens: storedTokens, dropped: [] };
        const leftTokens = [...registration.dropped, ...(trustedOldFcmToken ? [trustedOldFcmToken] : [])];

        if (fcmToken) {
            for (const [deviceKey, device] of Object.entries(registration.devices)) {
                rootUpdates[`${basePath}/devices/${deviceKey}`] = device;
            }
            for (const token of leftTokens) {
                rootUpdates[`${basePath}/devices/${getDeviceKey(token)}`] = null;
            }
            // This device is back, so a leftover cleanup must not take it off the topic.
            if (currentData.topicSync?.allFans?.oldTokenToCleanup === fcmToken) {
                rootUpdates[`${basePath}/topicSync/allFans/oldTokenToCleanup`] = null;
            }
            rootUpdates[`${basePath}/fcmToken`] = fcmToken;
            rootUpdates[`${basePath}/tokenInvalidAt`] = null;
            rootUpdates[`${basePath}/tokenInvalidCode`] = null;
        }

        rootUpdates[`${basePath}/dailyCheck`] = !!options.dailyCheck;
        rootUpdates[`${basePath}/defaultOptions/threeHours`] = !!options.threeHours;
        rootUpdates[`${basePath}/defaultOptions/oneHour`] = !!options.oneHour;
        rootUpdates[`${basePath}/defaultOptions/thirtyMinutes`] = !!options.thirtyMinutes;
        rootUpdates[`${basePath}/defaultOptions/fifteenMinutes`] = !!options.fifteenMinutes;
        // An older app version that doesn't know these options leaves them out;
        // keep what is stored instead of switching them off.
        for (const key of KEPT_OPTION_KEYS) {
            rootUpdates[`${basePath}/defaultOptions/${key}`] = typeof options[key] === 'boolean'
                ? options[key]
                : isNotificationOptionOn(currentData, key) && !isDisablingAll(options);
        }
        rootUpdates[`${basePath}/defaultOptions/liveMatchEvents`] = !!options.liveMatchEvents;
        rootUpdates[`${basePath}/defaultOptions/updatedAt`] = now;
        rootUpdates[`${basePath}/generalNotifications`] = !!options.generalNotifications;

        if (currentData.matches) {
            rootUpdates[`${basePath}/matches`] = null;
        }

        // DB-first: include topic sync pending state in the atomic write
        const topicToken = registration.tokens[0];
        const desiredTopicState = !!options.generalNotifications;
        rootUpdates[`${basePath}/topicSync/allFans/pending`] = true;
        rootUpdates[`${basePath}/topicSync/allFans/desired`] = desiredTopicState;
        rootUpdates[`${basePath}/topicSync/allFans/token`] = topicToken || null;
        rootUpdates[`${basePath}/topicSync/allFans/lastAttemptAt`] = null;
        rootUpdates[`${basePath}/topicSync/allFans/lastError`] = null;

        await db.ref().update(rootUpdates);

        // Attempt topic sync after DB commit. Without any device, only "unsubscribed" counts as synced.
        let topicSyncPending = true;
        if (topicToken || !desiredTopicState) {
            const { error, gone } = await syncAccountTopic({
                messaging: admin.messaging(),
                tokens: registration.tokens,
                desired: desiredTopicState
            });
            // The device in use has just been saved; if FCM refuses it, the reconciler decides later.
            const deviceRefused = gone.find(({ token }) => token === fcmToken);
            const goneElsewhere = gone.filter(({ token }) => token !== fcmToken);
            if (goneElsewhere.length > 0) {
                await db.ref().update(buildGoneDeviceUpdates({
                    userId: authenticatedUid,
                    record: fcmToken ? { fcmToken, devices: registration.devices } : currentData,
                    gone: goneElsewhere,
                    now
                }));
            }
            const lastError = error || deviceRefused?.code || null;
            topicSyncPending = Boolean(lastError);
            await db.ref(`${basePath}/topicSync/allFans`).update({
                ...(lastError ? {} : { pending: false, lastSyncedAt: Date.now() }),
                lastAttemptAt: Date.now(),
                lastError
            });
        }

        // Take devices that left the account off the topic. While the current
        // subscribe is pending this waits for the reconciler, so no push is missed.
        const canCleanupNow = canCleanupOldTokenNow({ topicSyncPending, desiredTopicState });
        for (const token of leftTokens) {
            const cleared = canCleanupNow
                && await unsubscribeLeftDevice({ messaging: admin.messaging(), token, userId: authenticatedUid });
            if (!cleared) await db.ref(`${basePath}/topicSync/allFans/oldTokenToCleanup`).set(token);
        }

        const savedOptions = buildSavedOptions({
            ...options,
            ...Object.fromEntries(KEPT_OPTION_KEYS.map((key) => [key, rootUpdates[`${basePath}/defaultOptions/${key}`]]))
        }, rootUpdates[`${basePath}/defaultOptions/updatedAt`]);
        const activeCount = countActiveOptions(savedOptions);

        return res.json({
            success: true,
            message: topicSyncPending ? 'Preferences saved, topic sync pending' : 'Preferences saved',
            topicSyncPending,
            dailyCheckActive: savedOptions.dailyCheck,
            activeNotifications: activeCount,
            options: savedOptions
        });

    } catch (error) {
        console.error('Reminder save error:', error);
        return res.status(500).json({ error: 'Failed to save preferences' });
    }
}

async function handleReminderPreferences(req, res) {
    const authenticatedUid = await requireAuthenticatedUid(req, res);
    if (!authenticatedUid) {
        return;
    }

    try {
        const snapshot = await db.ref(`notifications/${authenticatedUid}`).once('value');
        const data = snapshot.val();
        if (!data) {
            return res.status(404).json({ error: 'Preferences not found' });
        }

        const options = buildNotificationOptions(data);
        const fcmTokens = listDeviceTokens(data);
        return res.json({
            uid: authenticatedUid,
            fcmToken: fcmTokens[0] || null,
            fcmTokens,
            activeNotifications: countActiveOptions(options),
            topicSyncPending: !!data.topicSync?.allFans?.pending,
            options
        });
    } catch (error) {
        console.error('Reminder fetch error:', error);
        return res.status(500).json({ error: 'Failed to fetch preferences' });
    }
}

/** Signs one device out of the account's notifications; the saved choices stay. */
async function handleReminderDeviceRemoval(req, res) {
    const authenticatedUid = await requireAuthenticatedUid(req, res);
    if (!authenticatedUid) {
        return;
    }

    const { fcmToken } = req.body || {};
    if (!fcmToken || !isValidTokenFormat(fcmToken)) {
        return res.status(400).json({ error: 'Invalid token format' });
    }

    try {
        const basePath = `notifications/${authenticatedUid}`;
        const record = (await db.ref(basePath).once('value')).val() || {};
        const tokens = listDeviceTokens(record);
        if (!tokens.includes(fcmToken)) {
            return res.json({ success: true, removed: false });
        }

        const nextToken = tokens.find((token) => token !== fcmToken) || null;
        await db.ref().update({
            [`${basePath}/devices/${getDeviceKey(fcmToken)}`]: null,
            [`${basePath}/fcmToken`]: nextToken,
            [`${basePath}/topicSync/allFans/token`]: nextToken
        });
        if (!await unsubscribeLeftDevice({ messaging: admin.messaging(), token: fcmToken, userId: authenticatedUid })) {
            await db.ref(`${basePath}/topicSync/allFans/oldTokenToCleanup`).set(fcmToken);
        }
        return res.json({ success: true, removed: true });
    } catch (error) {
        console.error('Reminder device removal error:', error);
        return res.status(500).json({ error: 'Failed to remove device' });
    }
}

module.exports = { handleReminder, handleReminderPreferences, handleReminderDeviceRemoval };
