/** Shared with public/firebase-messaging-sw-template.js, which adds to it while the app is closed. */
const BADGE_CACHE = 'fbhub-badge';
const BADGE_KEY = '/fenerbahce-fan-hub/__unread';

/**
 * Shows the number of unread rows on the installed app's icon: iPhone and iPad
 * home screen apps, and Chrome, Edge and Safari on a computer. Android has no
 * number of its own; it marks the icon itself while a notification is waiting.
 */
export const showAppBadge = async (unreadIds: string[]): Promise<void> => {
    if (!('setAppBadge' in navigator)) return;
    try {
        const cache = await caches.open(BADGE_CACHE);
        await cache.put(BADGE_KEY, new Response(JSON.stringify(unreadIds)));
        if (unreadIds.length > 0) await navigator.setAppBadge(unreadIds.length);
        else await navigator.clearAppBadge();
    } catch (error) {
        console.error('App icon count could not be updated:', error);
    }
};

/** Clears the phone's own notifications that the fan has now read in the list. */
export const closeListedNotifications = async (): Promise<void> => {
    try {
        const registration = await navigator.serviceWorker?.getRegistration();
        for (const notification of await registration?.getNotifications() ?? []) {
            if (notification.data?.feedId) notification.close();
        }
    } catch (error) {
        console.error('Read notifications could not be cleared:', error);
    }
};
