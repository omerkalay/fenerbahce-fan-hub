import type { Analytics } from 'firebase/analytics';
import { app, firebaseConfig } from '../firebase';

// Google Analytics (GA4) through Firebase. It loads lazily so the main bundle
// stays the same size, and stays off in local development and without a
// measurement ID.
let analyticsRequest: Promise<Analytics | null> | null = null;

const loadAnalytics = (): Promise<Analytics | null> => {
    if (!analyticsRequest) {
        analyticsRequest = (import.meta.env.DEV || !firebaseConfig.measurementId)
            ? Promise.resolve(null)
            : import('firebase/analytics')
                .then(async ({ getAnalytics, isSupported }) => (await isSupported()) ? getAnalytics(app) : null)
                .catch(() => null);
    }
    return analyticsRequest;
};

/** Records which tab a visitor looks at; tabs do not change the URL. */
export const trackScreen = (screenName: string) => {
    void loadAnalytics().then(async (analytics) => {
        if (!analytics) return;
        const { logEvent } = await import('firebase/analytics');
        logEvent(analytics, 'screen_view', { firebase_screen: screenName, firebase_screen_class: 'tab' });
    });
};
