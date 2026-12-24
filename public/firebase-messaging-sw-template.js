const DEFAULT_NOTIFICATION_URL = '/fenerbahce-fan-hub/';
const TRUSTED_X_HOSTS = new Set(['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com']);
const TRUSTED_INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com']);

const resolveNotificationTarget = (rawUrl) => {
    const fallback = new URL(DEFAULT_NOTIFICATION_URL, self.location.origin);
    let url;
    try {
        url = new URL(rawUrl || fallback.href, self.location.origin);
    } catch {
        return { url: fallback.href, external: false };
    }
    if ((url.protocol !== 'https:' && url.origin !== self.location.origin) || url.username || url.password) {
        return { url: fallback.href, external: false };
    }

    const hostname = url.hostname.toLowerCase();
    const segments = url.pathname.split('/').filter(Boolean);
    if ((url.origin === self.location.origin || hostname === 'omerkalay.com') && url.pathname.startsWith(DEFAULT_NOTIFICATION_URL)) {
        return { url: url.href, external: false };
    }
    if (TRUSTED_X_HOSTS.has(hostname)) {
        const officialProfile = segments[0]?.toLowerCase() === 'fenerbahce';
        const officialStatus = segments.length === 3
            && segments[1]?.toLowerCase() === 'status'
            && /^\d+$/.test(segments[2] || '');
        if (officialProfile && (segments.length === 1 || officialStatus)) {
            return { url: url.href, external: true };
        }
    }
    if (TRUSTED_INSTAGRAM_HOSTS.has(hostname)) {
        const first = segments[0]?.toLowerCase();
        const trustedPath = (first === 'fenerbahce' && segments.length === 1)
            || (segments.length === 2 && new Set(['p', 'reel', 'tv']).has(first) && /^[A-Za-z0-9_-]+$/.test(segments[1] || ''));
        if (trustedPath) return { url: url.href, external: true };
    }
    return { url: fallback.href, external: false };
};

// The number on the installed app's icon. The page (src/utils/appBadge.ts) stores the ids of
// the unread rows of its "Bildirimler" list here; a push adds its own row while the app is closed.
const BADGE_CACHE = 'fbhub-badge';
const BADGE_KEY = `${DEFAULT_NOTIFICATION_URL}__unread`;
let badgeQueue = Promise.resolve();

const countOnAppIcon = (feedId) => {
    if (!feedId || !('setAppBadge' in self.navigator)) return Promise.resolve();
    // One after the other, so that two pushes at once are both counted.
    badgeQueue = badgeQueue.then(async () => {
        const cache = await caches.open(BADGE_CACHE);
        const stored = await cache.match(BADGE_KEY);
        const unread = new Set(stored ? await stored.json() : []);
        unread.add(feedId);
        await cache.put(BADGE_KEY, new Response(JSON.stringify([...unread])));
        await self.navigator.setAppBadge(unread.size);
    }).catch((error) => console.error('App icon count failed:', error));
    return badgeQueue;
};

// Phones do not always open the address asked for: an open app is only brought to the front, and
// some iPhones start a closed one on its home page. So the link also waits here until the page
// (src/hooks/useNotificationLink.ts) takes it.
const LINK_CACHE = 'fbhub-link';
const LINK_KEY = `${DEFAULT_NOTIFICATION_URL}__opened`;

const openInApp = async (url) => {
    try {
        const cache = await caches.open(LINK_CACHE);
        await cache.put(LINK_KEY, new Response(JSON.stringify({ url, at: Date.now() })));
    } catch (error) {
        console.error('Notification link could not be stored:', error);
        return self.clients.openWindow(url);
    }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = windows.find((client) => new URL(client.url).pathname.startsWith(DEFAULT_NOTIFICATION_URL));
    if (!app) return self.clients.openWindow(url);
    app.postMessage({ type: 'fbhub:notification-link' });
    return app.focus().catch(() => self.clients.openWindow(url));
};

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = resolveNotificationTarget(event.notification?.data?.url);
    event.waitUntil(target.external ? self.clients.openWindow(target.url) : openInApp(target.url));
});

importScripts('https://www.gstatic.com/firebasejs/12.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.6.0/firebase-messaging-compat.js');

// Initialize the Firebase app in the service worker by passing in the messagingSenderId.
firebase.initializeApp({
    apiKey: "{{VITE_FIREBASE_API_KEY}}",
    authDomain: "{{VITE_FIREBASE_AUTH_DOMAIN}}",
    projectId: "{{VITE_FIREBASE_PROJECT_ID}}",
    storageBucket: "{{VITE_FIREBASE_STORAGE_BUCKET}}",
    messagingSenderId: "{{VITE_FIREBASE_MESSAGING_SENDER_ID}}",
    appId: "{{VITE_FIREBASE_APP_ID}}",
});

// Retrieve an instance of Firebase Messaging so that it can handle background messages.
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
    console.log('[firebase-messaging-sw.js] Received background message ', payload);

    // Skip if notification payload exists — browser auto-displays those
    if (payload.notification) return;

    const d = payload.data || {};
    const notificationTitle = d.title || 'Fenerbahçe Fan Hub';
    const notificationOptions = {
        body: d.body || '',
        data: {
            url: d.url || DEFAULT_NOTIFICATION_URL,
            feedId: d.feedId || null,
        },
    };

    return Promise.all([
        self.registration.showNotification(notificationTitle, notificationOptions),
        countOnAppIcon(d.feedId),
    ]);
});
