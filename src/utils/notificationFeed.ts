export type FeedKind = 'goal' | 'disallowed' | 'fulltime' | 'lineup' | 'motm' | 'poll' | 'share'
    | 'predictor' | 'prediction' | 'matchday' | 'announcement' | 'redcard' | 'rival' | 'squad' | 'transfer' | 'nationalGoal';

export interface FeedItem {
    id: string;
    kind: FeedKind;
    title: string;
    body: string;
    url: string;
    at: number;
    expiresAt?: number;
    matchId?: string;
    /** The team a goal or a dropped point belongs to. */
    teamId?: number;
}

const SEEN_AT_KEY = 'fb_feed_seen_at';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Matches the server, which drops a row this long after it was added. */
const FEED_TTL_MS = 14 * DAY_MS;
/** The home screen keeps a match for about a day; later its goals are found in Fikstür. */
const MATCH_ON_HOME_MS = DAY_MS;
const MATCH_KINDS = new Set<FeedKind>(['goal', 'disallowed', 'fulltime', 'lineup', 'redcard']);

/** Rows about shares, which only signed-in fans see. Matches MEMBER_KINDS on the server. */
export const isMemberFeedItem = (item: FeedItem): boolean => item.kind === 'share' || item.kind === 'predictor';

/** Rows that still lead somewhere, newest first. */
export const listFeedItems = (value: unknown, now: number): FeedItem[] => (
    Object.values((value && typeof value === 'object' ? value : {}) as Record<string, FeedItem>)
        .filter((item) => item?.id && item.title && item.at > now - FEED_TTL_MS && !(Number(item.expiresAt) <= now))
        .sort((left, right) => right.at - left.at)
);

/** When this device last read the list, in server time; null before the first visit. */
export const loadFeedSeenAt = (): number | null => {
    const stored = localStorage.getItem(SEEN_AT_KEY);
    return stored === null ? null : Number(stored) || 0;
};

export const persistFeedSeenAt = (seenAt: number): void => {
    try {
        localStorage.setItem(SEEN_AT_KEY, String(seenAt));
    } catch {
        // Without storage the rows only stay read until the page closes.
    }
};

export const formatFeedAge = (at: number, now: number): string => {
    const minutes = Math.max(0, Math.floor((now - at) / 60_000));
    if (minutes < 1) return 'şimdi';
    if (minutes < 60) return `${minutes} dk`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} sa`;
    return `${Math.floor(minutes / (24 * 60))} gün`;
};

/** Where a row leads: a link of this site, or an outside page such as a club post. */
export const resolveFeedTarget = (item: FeedItem, now: number): { url: string; external: boolean } => {
    const home = `${window.location.origin}${import.meta.env.BASE_URL}`;
    if (MATCH_KINDS.has(item.kind) && now - item.at > MATCH_ON_HOME_MS) {
        return { url: `${home}?sayfa=fikstur`, external: false };
    }
    try {
        const url = new URL(item.url);
        const isAppLink = url.pathname.startsWith(import.meta.env.BASE_URL)
            && (url.hostname === 'omerkalay.com' || url.origin === window.location.origin);
        if (!isAppLink && url.protocol === 'https:') return { url: url.href, external: true };
        return { url: `${home}${url.search}`, external: false };
    } catch {
        return { url: home, external: false };
    }
};
