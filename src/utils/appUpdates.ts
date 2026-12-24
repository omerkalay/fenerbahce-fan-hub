const UPDATE_CHECK_MS = 30 * 60_000;
const RELOAD_KEY = 'fb_chunk_reload';
/** Image caches used to carry the version in their name, so every release left one behind. */
const OLD_IMAGE_CACHE_PREFIX = 'fb-image-cache-';

/**
 * An installed app can stay open for days without a page load, and only a page
 * load makes the browser look for a new release. This looks on return instead.
 */
export const checkForUpdatesOnResume = (registration: ServiceWorkerRegistration | undefined) => {
    if (!registration) return;
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - lastCheck < UPDATE_CHECK_MS) return;
        lastCheck = Date.now();
        registration.update().catch(() => undefined);
    });
};

/** A page from an old release can ask for a file the new release no longer has. */
export const reloadOnMissingChunk = () => {
    window.addEventListener('vite:preloadError', () => {
        if (!navigator.onLine) return;
        try {
            const last = Number(sessionStorage.getItem(RELOAD_KEY));
            if (Date.now() - last < 60_000) return;
            sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        } catch {
            return;
        }
        window.location.reload();
    });
};

export const deleteOldImageCaches = async () => {
    if (!('caches' in window)) return;
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(OLD_IMAGE_CACHE_PREFIX)).map((name) => caches.delete(name)));
};
