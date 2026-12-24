import { useEffect } from 'react';
import { openAppLink } from '../utils/appLinks';

/** Shared with public/firebase-messaging-sw-template.js, which stores the link of a tapped notification. */
const LINK_CACHE = 'fbhub-link';
const LINK_KEY = '/fenerbahce-fan-hub/__opened';
/** A link that was never taken must not open something days later. */
const LINK_MAX_AGE_MS = 2 * 60 * 1000;

const takeTappedLink = async (): Promise<string | null> => {
    if (!('caches' in window) || !await caches.has(LINK_CACHE)) return null;
    const cache = await caches.open(LINK_CACHE);
    const stored = await cache.match(LINK_KEY);
    // Only one of several checks at the same time gets to delete it.
    if (!stored || !await cache.delete(LINK_KEY)) return null;
    const { url, at } = await stored.json() as { url: string; at: number };
    return Date.now() - at < LINK_MAX_AGE_MS ? url : null;
};

/**
 * Opens what a tapped phone notification is about: that share, that poll. Looks
 * when the app starts, when it comes back to the front and when the service
 * worker calls.
 */
export const useNotificationLink = (onGoHome: () => void, enabled = true): void => {
    useEffect(() => {
        if (!enabled) return;
        const check = async () => {
            if (document.visibilityState !== 'visible') return;
            try {
                const link = await takeTappedLink();
                if (!link) return;
                onGoHome();
                openAppLink(link);
            } catch (error) {
                console.error('Notification link could not be opened:', error);
            }
        };
        const run = () => void check();
        run();
        document.addEventListener('visibilitychange', run);
        navigator.serviceWorker?.addEventListener('message', run);
        return () => {
            document.removeEventListener('visibilitychange', run);
            navigator.serviceWorker?.removeEventListener('message', run);
        };
    }, [enabled, onGoHome]);
};
