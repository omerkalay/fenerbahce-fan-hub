import type { User } from 'firebase/auth';
import { BACKEND_URL } from '../services/api';
import { fetchWithTimeout } from './fetchWithTimeout';
import { discardFcmToken } from './notificationHelpers';
import { clearFcmToken, loadFcmToken } from './notificationStorage';

const SIGN_OUT_TIMEOUT_MS = 4000;

const removeFromAccount = async (user: User, fcmToken: string): Promise<void> => {
    const idToken = await user.getIdToken();
    const response = await fetchWithTimeout(`${BACKEND_URL}/reminder`, {
        method: 'DELETE',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ fcmToken })
    }, SIGN_OUT_TIMEOUT_MS);
    if (!response.ok) throw new Error(`Backend error: ${response.status}`);
};

const withinTime = (work: Promise<void>): Promise<unknown> => (
    Promise.race([work, new Promise((resolve) => setTimeout(resolve, SIGN_OUT_TIMEOUT_MS))])
);

/** Cuts this browser off from its push service, which needs no answer from our server or Firebase. */
const dropPushSubscription = async (): Promise<void> => {
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
};

/**
 * Stops the account's notifications on this device before signing out. Needs the
 * still signed-in user; never throws and never holds the sign-out for long.
 */
export const stopDeviceNotifications = async (user: User | null): Promise<void> => {
    const fcmToken = loadFcmToken();
    const hasPushPermission = 'Notification' in window && Notification.permission === 'granted';
    if (!user || (!fcmToken && !hasPushPermission)) return;

    // Discarding the token stops the pushes even when the server call fails.
    let isStopped = false;
    const stop = async (work: Promise<void>) => {
        await work;
        isStopped = true;
    };
    const work = Promise.allSettled([
        fcmToken ? stop(removeFromAccount(user, fcmToken)) : undefined,
        hasPushPermission ? stop(discardFcmToken()) : undefined
    ]).then((results) => {
        for (const result of results) {
            if (result.status === 'rejected') console.error('Device notification cleanup failed:', result.reason);
        }
    });
    await withinTime(work);
    // Without a connection the server still counts this device to the account, and
    // the next fan on it would see those pushes.
    if (!isStopped) await withinTime(dropPushSubscription().catch((error) => console.error('Push subscription stays:', error)));
    clearFcmToken();
};
