import type { ShareItem, ShareSite } from '../types';

export const SHARE_QUERY_PARAM = 'paylasim';
const SEEN_STORAGE_KEY = 'fb_seen_shares';

/** Turns the stored map into a list of live shares, oldest first. */
export const listActiveShares = (value: unknown, now: number): ShareItem[] => (
    Object.values((value && typeof value === 'object' ? value : {}) as Record<string, ShareItem>)
        .filter((item) => item?.id && item.expiresAt > now)
        .sort((left, right) => left.createdAt - right.createdAt)
);

export const formatShareAge = (createdAt: number, now: number): string => {
    const minutes = Math.max(0, Math.floor((now - createdAt) / 60_000));
    if (minutes < 1) return 'şimdi';
    if (minutes < 60) return `${minutes} dk önce`;
    return `${Math.floor(minutes / 60)} sa önce`;
};

export const formatShareTimeLeft = (expiresAt: number, now: number): string => {
    const minutes = Math.max(1, Math.ceil((expiresAt - now) / 60_000));
    return minutes < 60 ? `${minutes} dk kaldı` : `${Math.floor(minutes / 60)} sa kaldı`;
};

/** Reads a link typed or pasted by the admin; only https pages are accepted. */
export const parseShareUrl = (value: string): string | null => {
    const match = value.trim().match(/https?:\/\/\S+/i);
    const raw = match ? match[0] : value.trim();
    if (!raw || /\s/.test(raw)) return null;
    try {
        const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        url.protocol = 'https:';
        return url.hostname.includes('.') && !url.username && !url.password ? url.toString() : null;
    } catch {
        return null;
    }
};

export const SHARE_OPEN_LABELS: Record<ShareSite, string> = {
    x: 'X’te aç',
    instagram: 'Instagram’da aç',
    youtube: 'YouTube’da aç',
    web: 'Siteyi aç'
};

/** What the link's button says on screen; the label above is read out. */
export const SHARE_OPEN_SHORT_LABELS: Record<ShareSite, string> = {
    x: 'X', instagram: 'Instagram', youtube: 'YouTube', web: 'Siteyi aç'
};

export const loadSeenShares = (): Set<string> => {
    try {
        const value = JSON.parse(localStorage.getItem(SEEN_STORAGE_KEY) || '[]');
        return new Set(Array.isArray(value) ? value.map(String) : []);
    } catch {
        return new Set();
    }
};

export const persistSeenShares = (ids: Iterable<string>): void => {
    try {
        localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...ids].slice(-30)));
    } catch { /* private mode: the ring simply stays lit */ }
};
