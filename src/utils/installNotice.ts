/** Chrome's install event; TypeScript's DOM types don't include it. */
export interface InstallPromptEvent extends Event {
    prompt: () => Promise<unknown>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type IosBrowser = 'safari' | 'other';

export const INSTALL_NOTICE_STORAGE_KEY = 'fenerbahce-fan-hub.install-notice.v1';
const QUIET_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_DISMISSALS = 2;

export const isStandaloneDisplayMode = (): boolean => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
};

export const isAndroid = (): boolean => /Android/i.test(navigator.userAgent);

/** Null when the page is not on an iPhone or iPad, or is inside an app that cannot add it. */
export const getIosBrowser = (): IosBrowser | null => {
    const { userAgent, maxTouchPoints } = navigator;
    // An iPad introduces itself as a Mac, but no Mac has a touch screen.
    const isIos = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
    if (!isIos) return null;
    if (/CriOS|FxiOS|EdgiOS/.test(userAgent)) return 'other';
    // Browsers inside apps such as Instagram leave out "Version/… Safari/…".
    return /Version\/.*Safari\//.test(userAgent) && !/GSA\/|FBAN|FBAV|Instagram/.test(userAgent) ? 'safari' : null;
};

const loadDismissals = (): { count: number; at: number } => {
    try {
        const saved = JSON.parse(localStorage.getItem(INSTALL_NOTICE_STORAGE_KEY) || 'null');
        return { count: Number(saved?.count) || 0, at: Number(saved?.at) || 0 };
    } catch {
        return { count: 0, at: 0 };
    }
};

/** Closing hides the notice for 30 days; closing it a second time hides it for good. */
export const isInstallNoticeQuiet = (now = Date.now()): boolean => {
    const { count, at } = loadDismissals();
    return count >= MAX_DISMISSALS || (count > 0 && now - at < QUIET_MS);
};

const persist = (count: number, at: number): void => {
    try {
        localStorage.setItem(INSTALL_NOTICE_STORAGE_KEY, JSON.stringify({ count, at }));
    } catch {
        // Without storage the notice only stays closed until the page reloads.
    }
};

export const dismissInstallNotice = (now = Date.now()): void => persist(loadDismissals().count + 1, now);
export const finishInstallNotice = (now = Date.now()): void => persist(MAX_DISMISSALS, now);

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

const setInstallPrompt = (next: InstallPromptEvent | null) => {
    installPrompt = next;
    listeners.forEach((listener) => listener());
};

export const getInstallPrompt = (): InstallPromptEvent | null => installPrompt;
export const clearInstallPrompt = (): void => setInstallPrompt(null);
export const subscribeInstallPrompt = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

// Chrome fires this once, often before React has drawn anything, so it is caught here.
// It never fires when the app is already installed.
if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (event) => {
        // Computers keep the browser's own install button.
        if (!isAndroid()) return;
        event.preventDefault();
        setInstallPrompt(event as InstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => {
        finishInstallNotice();
        setInstallPrompt(null);
    });
}
