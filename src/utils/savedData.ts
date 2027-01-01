import type { FixtureData } from '../types';

/**
 * Last good copies of the data fans want without a connection, plus which of
 * them are on screen because the latest refresh failed.
 */
export type SavedResource = 'match' | 'fixtures' | 'standings' | 'squad';

interface SavedEntry<T> {
    savedAt: number;
    /** Set for data that belongs to one season, so an old table never shows in a new one. */
    season?: number;
    data: T;
}

const KEY_PREFIX = 'fb_saved_';
/** On a weak connection, say that the data is old before the request gives up. */
const SLOW_REFRESH_MS = 5_000;
const RETRY_MS = 30_000;

const readEntry = <T>(resource: SavedResource): SavedEntry<T> | null => {
    if (typeof window === 'undefined') return null;
    try {
        const entry = JSON.parse(localStorage.getItem(KEY_PREFIX + resource) ?? 'null') as SavedEntry<T> | null;
        return entry && Number.isFinite(entry.savedAt) && entry.data ? entry : null;
    } catch {
        return null;
    }
};

export const readSaved = <T>(resource: SavedResource, season?: number): T | null => {
    const entry = readEntry<T>(resource);
    return entry && entry.season === season ? entry.data : null;
};

export const getSavedAt = (resource: SavedResource): number | null => readEntry(resource)?.savedAt ?? null;

/** Some loaders hand back the answer they already have; that must not make it look newer. */
const arrivedAt = new WeakMap<object, number>();

const writeSaved = <T extends object>(resource: SavedResource, data: T, season?: number) => {
    const savedAt = arrivedAt.get(data) ?? Date.now();
    arrivedAt.set(data, savedAt);
    try {
        localStorage.setItem(KEY_PREFIX + resource, JSON.stringify({ savedAt, season, data }));
    } catch {
        // Full or blocked storage only costs the offline copy.
    }
};

const listeners = new Set<() => void>();
let staleResources: ReadonlySet<SavedResource> = new Set();
let retryCount = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

const notify = () => listeners.forEach((listener) => listener());

const requestRetry = () => {
    retryCount += 1;
    notify();
};

const scheduleRetry = () => {
    // With no connection at all, the browser's "online" event asks for the retry.
    if (retryTimer !== undefined || staleResources.size === 0 || !navigator.onLine) return;
    retryTimer = setTimeout(() => {
        retryTimer = undefined;
        if (staleResources.size === 0) return;
        if (document.visibilityState === 'visible') requestRetry();
        scheduleRetry();
    }, RETRY_MS);
};

const setStale = (resource: SavedResource, stale: boolean) => {
    if (staleResources.has(resource) === stale) return;
    const next = new Set(staleResources);
    if (stale) next.add(resource);
    else next.delete(resource);
    staleResources = next;
    scheduleRetry();
    notify();
};

if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
        requestRetry();
        scheduleRetry();
    });
    window.addEventListener('offline', notify);
}

export const subscribeSavedData = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};
export const getStaleResources = () => staleResources;
/** Grows each time the connection may be back; use it to load again. */
export const getRetryCount = () => retryCount;

let standingsRound = 0;
/** A match has just ended, so the table read earlier is out of date. */
export const announceNewStandings = () => {
    standingsRound += 1;
    notify();
};
/** Grows with each ended match; use it to read the table again. */
export const getStandingsRound = () => standingsRound;

interface RefreshResult<T> {
    /** What the request gave, or null when it failed. */
    data: T | null;
    /** False when the saved copy, if there is one, is the better thing to show. */
    fresh: boolean;
}

/** Loads fresh data and keeps it when it is good. */
export const refreshSaved = async <T extends object>(
    resource: SavedResource,
    load: () => Promise<T | null>,
    { season, isGood = Boolean }: { season?: number; isGood?: (data: T) => boolean } = {}
): Promise<RefreshResult<T>> => {
    const hasSaved = readSaved(resource, season) !== null;
    const slowTimer = hasSaved ? setTimeout(() => setStale(resource, true), SLOW_REFRESH_MS) : undefined;
    let data: T | null = null;
    try {
        data = await load();
    } catch (error) {
        console.error(`Refreshing ${resource} failed:`, error);
    }
    clearTimeout(slowTimer);
    if (data !== null && isGood(data)) {
        writeSaved(resource, data, season);
        setStale(resource, false);
        return { data, fresh: true };
    }
    if (hasSaved) setStale(resource, true);
    return { data, fresh: false };
};

/** A list with a competition missing must not replace a full one. */
export const isCompleteFixtureList = (data: FixtureData): boolean => !data.error && !data.warning && data.matches.length > 0;
