// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import template from '../../public/firebase-messaging-sw-template.js?raw';
import { useNotificationLink } from '../hooks/useNotificationLink';
import { showAppBadge } from './appBadge';

/** Runs the worker's own code against fake browser objects. */
const loadWorker = (caches: unknown, navigator: object, clients: object = {}) => {
    const listeners = new Map<string, (event: unknown) => void>();
    let receive: (payload: unknown) => Promise<unknown> = async () => undefined;
    const showNotification = vi.fn(async () => undefined);
    const self = {
        location: { origin: 'https://omerkalay.com' }, clients,
        addEventListener: (type: string, listener: (event: unknown) => void) => { listeners.set(type, listener); },
        navigator, registration: { showNotification },
    };
    const firebase = {
        initializeApp: () => undefined,
        messaging: () => ({ onBackgroundMessage: (handler: typeof receive) => { receive = handler; } }),
    };
    new Function('self', 'caches', 'firebase', 'importScripts', 'console', template)(
        self, caches, firebase, () => undefined, { ...console, log: () => undefined },
    );
    const tap = async (url: string) => {
        let work: unknown;
        listeners.get('notificationclick')?.({
            notification: { close: () => undefined, data: { url } }, waitUntil: (value: unknown) => { work = value; },
        });
        await work;
    };
    return { tap, push: (data: object) => receive({ data }), showNotification };
};

const createCaches = () => {
    const store = new Map<string, string>();
    return {
        store,
        has: async () => true,
        open: async () => ({
            match: async (key: string) => (store.has(key) ? new Response(store.get(key)) : undefined),
            put: async (key: string, response: Response) => { store.set(key, await response.text()); },
            delete: async (key: string) => store.delete(key),
        }),
    };
};

describe('app icon number while the app is closed', () => {
    it('counts each listed push once, also two at the same moment', async () => {
        const setAppBadge = vi.fn(async () => undefined);
        const worker = loadWorker(createCaches(), { setAppBadge });
        await Promise.all([worker.push({ title: 'a', feedId: 'one' }), worker.push({ title: 'b', feedId: 'two' })]);
        await worker.push({ title: 'b', feedId: 'two' });
        expect(setAppBadge.mock.calls).toEqual([[1], [2], [2]]);
    });

    it('shows a push that is not in the list without counting it', async () => {
        const setAppBadge = vi.fn(async () => undefined);
        const worker = loadWorker(createCaches(), { setAppBadge });
        await worker.push({ title: '1 saat kaldı' });
        expect(worker.showNotification).toHaveBeenCalledTimes(1);
        expect(setAppBadge).not.toHaveBeenCalled();
    });

    it('still shows the notification where icons have no number, as on Android', async () => {
        const worker = loadWorker(createCaches(), {});
        await worker.push({ title: 'a', feedId: 'one' });
        expect(worker.showNotification).toHaveBeenCalledTimes(1);
    });

    it('continues from the unread rows the page stored', async () => {
        const caches = createCaches();
        const setAppBadge = vi.fn(async () => undefined);
        vi.stubGlobal('caches', caches);
        vi.stubGlobal('navigator', { setAppBadge, clearAppBadge: vi.fn(async () => undefined) });
        await showAppBadge(['one', 'two']);
        await loadWorker(caches, { setAppBadge }).push({ title: 'c', feedId: 'three' });
        expect(setAppBadge).toHaveBeenLastCalledWith(3);
        await showAppBadge([]);
        expect([...caches.store.values()]).toEqual(['[]']);
        vi.unstubAllGlobals();
    });
});

describe('tapping a notification', () => {
    const SHARE = 'https://omerkalay.com/fenerbahce-fan-hub/?paylasim=s1';
    const createClient = (url: string) => ({ url, postMessage: vi.fn(), focus: vi.fn(async () => undefined) });

    it('brings an open app to the front, and the page then opens that share', async () => {
        const caches = createCaches();
        const site = createClient('https://omerkalay.com/');
        const app = createClient('https://omerkalay.com/fenerbahce-fan-hub/');
        const openWindow = vi.fn();
        await loadWorker(caches, {}, { matchAll: async () => [site, app], openWindow }).tap(SHARE);
        expect(app.postMessage).toHaveBeenCalledTimes(1);
        expect(app.focus).toHaveBeenCalledTimes(1);
        expect(site.focus).not.toHaveBeenCalled();
        expect(openWindow).not.toHaveBeenCalled();

        vi.stubGlobal('caches', caches);
        const onGoHome = vi.fn();
        renderHook(() => useNotificationLink(onGoHome));
        await waitFor(() => expect(onGoHome).toHaveBeenCalledTimes(1));
        expect(window.location.search).toBe('?paylasim=s1');
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(onGoHome).toHaveBeenCalledTimes(1);
        window.history.replaceState(null, '', '/');
        vi.unstubAllGlobals();
    });

    it('starts a closed app with the link, and keeps it for a phone that drops the address', async () => {
        const caches = createCaches();
        const openWindow = vi.fn();
        await loadWorker(caches, {}, { matchAll: async () => [], openWindow }).tap(SHARE);
        expect(openWindow).toHaveBeenCalledWith(SHARE);
        expect([...caches.store.values()][0]).toContain('?paylasim=s1');
    });

    it('ignores a link that waited too long', async () => {
        const caches = createCaches();
        caches.store.set('/fenerbahce-fan-hub/__opened', JSON.stringify({ url: SHARE, at: Date.now() - 10 * 60_000 }));
        vi.stubGlobal('caches', caches);
        const onGoHome = vi.fn();
        renderHook(() => useNotificationLink(onGoHome));
        await waitFor(() => expect(caches.store.size).toBe(0));
        expect(onGoHome).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });
});
