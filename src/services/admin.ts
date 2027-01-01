import { auth } from '../firebase';
import { BACKEND_URL } from './api/base';
import type {
    AdminLineupSettings,
    CachedSnapshot,
    DataSourceMode,
    DataSourceModes,
    DataSourceResource,
    FanPoll,
    FormationDraft,
    MatchData,
    PublishedMatchLineups,
    ShareItem,
    ShareLink,
    ShareReaction
} from '../types';

export interface AdminOverview {
    version: string;
    lastCacheUpdate: number | null;
    nextMatch: MatchData | null;
    uefaJourney: {
        seasonStartYear: number;
        lastUpdate: number;
        stale: boolean;
        participationState: string;
    } | null;
    health: Record<string, Record<string, unknown>>;
    healthAlerts?: AdminHealthAlerts;
    settings: AdminLineupSettings;
    dataSources: {
        modes: DataSourceModes;
        seasonStartYear: number | null;
        snapshots: Record<string, Partial<Record<DataSourceResource, CachedSnapshot<unknown>>>>;
    };
    topicSync: { pending: number; cleanupPending: number };
    startingLineupPush: {
        status: string | null;
        acceptedAt: number | null;
        failedAt: number | null;
        errorCode: string | null;
    } | null;
}

export interface AdminHealthAlert {
    key: string;
    title: string;
    body: string;
    since: number | null;
}

export interface AdminHealthAlerts {
    lastCheckAt: number | null;
    recipientRegistered: boolean;
    deviceReady: boolean;
    active: AdminHealthAlert[];
}

export type AdminUsageNotificationOption =
    | 'threeHours'
    | 'oneHour'
    | 'thirtyMinutes'
    | 'fifteenMinutes'
    | 'dailyCheck'
    | 'predictionReminder'
    | 'liveGoals'
    | 'liveMatchEvents'
    | 'redCards'
    | 'predictionResult'
    | 'squadNews'
    | 'transfers'
    | 'rivalDrops'
    | 'shares'
    | 'nationalGoals';

export interface AdminUsage {
    generatedAt: number;
    users: { total: number; active7d: number; active30d: number; new30d: number; truncated: boolean };
    notifications: {
        withDevice: number;
        generalOn: number;
        options: Record<AdminUsageNotificationOption, number>;
    };
    nextMatch: {
        id: string;
        homeTeam: string;
        awayTeam: string;
        scorePredictions: number;
        xiPredictions: number;
        pollVotes: number;
    } | null;
    motm: { matchId: string; votes: number } | null;
    predictionLeague: {
        seasonStartYear: number | null;
        monthKey: string | null;
        scorePlayersSeason: number;
        xiPlayersSeason: number;
        scorePlayersMonth: number;
        xiPlayersMonth: number;
    };
}

export type AdminFanNotification = AdminUsageNotificationOption | 'generalNotifications';

export interface AdminFan {
    id: string;
    name: string;
    /** The Google account has no name, so `name` is a numbered one. */
    unnamed?: boolean;
    photoURL: string | null;
    joinedAt: number | null;
    lastSeenAt: number | null;
    hasDevice: boolean;
    notifications: AdminFanNotification[];
    /** Finished predictions of older matches, newest first. */
    history: Array<{
        matchId: string;
        match: string;
        score: string | null;
        result: string | null;
        points: number | null;
        xiCorrect: number | null;
    }>;
}

export interface AdminFanQuestion {
    id: string;
    kind: 'poll' | 'winner' | 'score' | 'xi' | 'motm' | 'rank';
    title: string;
    /** The match, or the round of a season-end prediction. */
    match: string | null;
    /** Only while it still takes answers. */
    closesAt: number | null;
    total: number;
    groups: Array<{ label: string; people: Array<{ id: string; note?: string }> }>;
}

export interface AdminFanDirectory {
    fans: AdminFan[];
    truncated: boolean;
    questions: AdminFanQuestion[];
}

/** One push the admin sent. */
export interface AdminPush {
    id: string;
    kind: 'share' | 'poll' | 'everyone' | 'chosen';
    at: number;
    /** Null for shares and polls from before texts were kept. */
    title: string | null;
    body: string | null;
    failed: boolean;
    /** People; null when nobody counted them. */
    delivery: { reached: number; missed: number; off: number } | null;
    /** Account ids, matched with the fan list; null for sends from before they were kept. */
    people: { reached: string[]; missed: string[]; off: string[] } | null;
    /** Older shares and polls only counted devices. */
    devices: number | null;
}

export interface AdminLineupDetail {
    match: MatchData;
    detection: {
        status: 'observing' | 'ready' | 'idle';
        consecutiveSeen: number;
        initialSeenAt: number | null;
        initialReadyAt: number | null;
        firstSeenAt: number | null;
        readyAt: number | null;
        lastFingerprintChangedAt: number | null;
        lastSeenAt: number | null;
        payload: PublishedMatchLineups | null;
    } | null;
    published: PublishedMatchLineups | null;
    draft: FormationDraft | null;
    settings: AdminLineupSettings;
    manualLocked: boolean;
    notification: {
        status: string | null;
        acceptedAt: number | null;
        failedAt: number | null;
        errorCode: string | null;
    } | null;
}

export type AdminNotificationAudience =
    | { type: 'topic'; topic: 'all_fans' }
    | { type: 'users'; userUids: string[] }
    | { type: 'group'; groupId: string; revision: number };

export interface AdminNotificationPayload {
    title: string;
    body: string;
    url: string;
    audience: AdminNotificationAudience;
}

export type AdminNotificationUserStatus = 'eligible' | 'no_device' | 'opted_out' | 'disabled' | 'unsupported';

export interface AdminNotificationUser {
    id: string;
    displayName: string;
    maskedEmail: string | null;
    photoURL: string | null;
    disabled: boolean;
    notificationStatus: AdminNotificationUserStatus;
    eligible: boolean;
}

export interface AdminNotificationUserPage {
    users: AdminNotificationUser[];
    nextPageToken: string | null;
}

export interface AdminNotificationGroup {
    id: string;
    name: string;
    userUids: string[];
    revision: number;
    createdAt: number;
    updatedAt: number;
}

export interface AdminNotificationDelivery {
    requested: number;
    eligible: number;
    accepted: number;
    failed: number;
    skipped: number;
}

export type AdminPlayerStatus = 'injured' | 'suspended' | 'doubtful' | 'card-risk';

export interface AdminPlayerStatusEntry {
    playerId: string;
    source: 'squad' | 'manual';
    name: string;
    status: AdminPlayerStatus;
    detail: string;
    returnDate: string;
    updatedAt?: number;
    /** Written by the card count, not by the admin. */
    auto?: boolean;
}

export interface AdminCardSummary {
    checkedAt: number | null;
    matchCount: number;
    incompleteMatches: string[];
    players: Array<{
        playerKey: string;
        name: string;
        inSquad: boolean;
        yellows: number;
        reds: number;
        adjustment: number;
    }>;
}

export interface AdminPlayerStatusDraft {
    baseRevision: number;
    entries: AdminPlayerStatusEntry[];
    /** Players whose automatic entry the admin removed. */
    hiddenAuto?: string[];
    updatedAt?: number;
}

export interface AdminPlayerStatusState {
    published: AdminPlayerStatusEntry[];
    draft: AdminPlayerStatusDraft | null;
    revision: number;
    lastPublishedAt: number | null;
    cards?: AdminCardSummary;
}

const ADMIN_ERROR_MESSAGES: Record<number, string> = {
    400: 'Gönderilen bilgiler geçersiz.',
    401: 'Oturumun kapanmış. Tekrar giriş yap.',
    403: 'Bu hesap yönetici değil.',
    404: 'Aranan kayıt bulunamadı.',
    405: 'Bu işlem desteklenmiyor.',
    409: 'Bu arada bir şey değişmiş. Sayfayı kapatıp aç ve tekrar dene.',
    429: 'Çok hızlı oldu. Biraz bekleyip tekrar dene.',
    502: 'Bildirim gönderilemedi. Tekrar dene.'
};

const adminRequest = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const user = auth.currentUser;
    if (!user) throw new Error('Yönetici hesabıyla giriş yapmalısın.');
    const idToken = await user.getIdToken();
    const response = await fetch(`${BACKEND_URL}/admin/${path.replace(/^\/+/, '')}`, {
        ...init,
        headers: {
            Authorization: `Bearer ${idToken}`,
            ...(init.body ? { 'Content-Type': 'application/json' } : {}),
            ...(init.headers || {})
        }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.message || ADMIN_ERROR_MESSAGES[response.status] || 'Bu işlem yapılamadı. Tekrar dene.');
    }
    return data as T;
};

export const fetchAdminSession = () => adminRequest<{ authenticated: true; admin: true; uid: string }>('session');
export const fetchAdminOverview = () => adminRequest<AdminOverview>('overview');
export const fetchAdminUsage = () => adminRequest<AdminUsage>('usage');
export const fetchAdminFans = () => adminRequest<AdminFanDirectory>('fans');
export const fetchAdminPushHistory = () => adminRequest<{ pushes: AdminPush[] }>('notifications/history');
/** Firebase drops empty lists, so a draft saved without players comes back without the list. */
export const fetchAdminLineup = async (matchId: number | string): Promise<AdminLineupDetail> => {
    const detail = await adminRequest<AdminLineupDetail>(`lineups/${matchId}`);
    return detail.draft ? { ...detail, draft: { ...detail.draft, players: detail.draft.players || [] } } : detail;
};
export const fetchAdminPlayerStatus = () => adminRequest<AdminPlayerStatusState>('player-status');

export const saveAdminPlayerStatusDraft = (baseRevision: number, entries: AdminPlayerStatusEntry[], hiddenAuto: string[] = []) => (
    adminRequest<{ success: true; draft: AdminPlayerStatusDraft }>('player-status/draft', {
        method: 'PUT',
        body: JSON.stringify({
            baseRevision,
            entries: entries.map(({ updatedAt: _updatedAt, auto: _auto, ...entry }) => entry),
            hiddenAuto
        })
    })
);

export const publishAdminPlayerStatus = (baseRevision: number) => (
    adminRequest<{ success: true; published: AdminPlayerStatusEntry[]; revision: number; lastPublishedAt: number }>('player-status/publish', {
        method: 'POST',
        body: JSON.stringify({ baseRevision })
    })
);

export const refreshAdminCards = () => (
    adminRequest<AdminPlayerStatusState>('player-status/cards', { method: 'POST' })
);

export const adjustAdminCards = (playerKey: string, delta: number) => (
    adminRequest<AdminPlayerStatusState>('player-status/cards', {
        method: 'PUT',
        body: JSON.stringify({ playerKey, delta })
    })
);

export const saveAdminLineupDraft = (matchId: number | string, draft: FormationDraft) => (
    adminRequest<{ success: true; draft: FormationDraft }>(`lineups/${matchId}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ formation: draft.formation, players: draft.players })
    })
);

export const publishAdminLineup = (matchId: number | string, mode: 'detected' | 'manual') => (
    adminRequest<{ success: true; published: PublishedMatchLineups }>(`lineups/${matchId}/publish`, {
        method: 'POST',
        body: JSON.stringify({ mode })
    })
);

export const releaseAdminLineup = (matchId: number | string) => (
    adminRequest<{ success: true; manualLocked: false }>(`lineups/${matchId}/release`, {
        method: 'POST',
        body: JSON.stringify({})
    })
);

export const unpublishAdminLineup = (matchId: number | string) => (
    adminRequest<{ success: true; published: null; manualLocked: true }>(`lineups/${matchId}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({})
    })
);

export const updateAdminSettings = (settings: AdminLineupSettings) => (
    adminRequest<{ success: true; settings: AdminLineupSettings }>('settings', {
        method: 'PUT',
        body: JSON.stringify(settings)
    })
);

export const updateAdminDataSource = (resource: DataSourceResource, mode: DataSourceMode) => (
    adminRequest<{ success: true; modes: DataSourceModes }>('data-source', {
        method: 'PUT',
        body: JSON.stringify({ resource, mode })
    })
);

export const refreshAdminDataCache = (
    resource: DataSourceResource | 'all',
    seasonStartYear: number
) => (
    adminRequest<{ success: true; results: Array<Record<string, unknown>> }>('data-refresh', {
        method: 'POST',
        body: JSON.stringify({ resource, seasonStartYear })
    })
);

export const fetchAdminNotificationUsers = (pageToken?: string) => {
    const params = new URLSearchParams({ limit: '100' });
    if (pageToken) params.set('pageToken', pageToken);
    return adminRequest<AdminNotificationUserPage>(`users?${params.toString()}`);
};

export const fetchAdminNotificationGroups = () => (
    adminRequest<{ groups: AdminNotificationGroup[] }>('notification-groups')
);

export const createAdminNotificationGroup = (name: string, userUids: string[]) => (
    adminRequest<{ success: true; group: AdminNotificationGroup }>('notification-groups', {
        method: 'POST',
        body: JSON.stringify({ name, userUids })
    })
);

export const updateAdminNotificationGroup = (group: AdminNotificationGroup, name: string, userUids: string[]) => (
    adminRequest<{ success: true; group: AdminNotificationGroup }>(`notification-groups/${group.id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, userUids, baseRevision: group.revision })
    })
);

export const deleteAdminNotificationGroup = (group: AdminNotificationGroup) => (
    adminRequest<{ success: true }>(`notification-groups/${group.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ baseRevision: group.revision })
    })
);

export const sendAdminNotificationTest = (payload: AdminNotificationPayload) => (
    adminRequest<{ success: true; status: 'accepted'; testId: string; expiresAt: number }>('notifications/test', {
        method: 'POST',
        body: JSON.stringify(payload)
    })
);

export const sendAdminNotificationBroadcast = (payload: AdminNotificationPayload, testId: string) => (
    adminRequest<{
        success: true;
        status: 'accepted';
        audience: { type: AdminNotificationAudience['type'] };
        delivery?: AdminNotificationDelivery;
    }>('notifications/send', {
        method: 'POST',
        body: JSON.stringify({ ...payload, testId })
    })
);

export interface AdminShareLinkPreview extends ShareLink {
    /** Data URL of the preview picture, when the page has one. */
    image: string | null;
}

export type AdminSharePayload = {
    caption: string;
    notify: boolean;
} & (
    | { kind: 'image'; image: string; thumb: string }
    | { kind: 'link'; url: string }
);

export interface AdminShareResult {
    success: true;
    share: ShareItem;
    notification: { sent: number; failed: number } | null;
}

export const previewAdminShareLink = (url: string) => (
    adminRequest<{ link: AdminShareLinkPreview }>('shares/preview', {
        method: 'POST',
        body: JSON.stringify({ url })
    })
);

export const createAdminShare = (payload: AdminSharePayload) => (
    adminRequest<AdminShareResult>('shares', {
        method: 'POST',
        body: JSON.stringify(payload)
    })
);

export const deleteAdminShare = (shareId: string) => (
    adminRequest<{ success: true }>(`shares/${shareId}`, { method: 'DELETE' })
);

export interface AdminShareReactor {
    id: string;
    displayName: string;
    photoURL: string | null;
    reaction: ShareReaction;
}

export const fetchAdminShareReactions = (shareId: string) => (
    adminRequest<{ people: AdminShareReactor[] }>(`shares/${shareId}/reactions`)
);

export type AdminFanPollDuration = 'day' | 'week' | 'month';

export interface AdminFanPollPayload {
    question: string;
    options: string[];
    duration: AdminFanPollDuration;
    notify: boolean;
}

export interface AdminFanPollResult {
    success: true;
    poll: FanPoll;
    notification: { sent: number; failed: number } | null;
}

export const createAdminFanPoll = (payload: AdminFanPollPayload) => (
    adminRequest<AdminFanPollResult>('fan-polls', {
        method: 'POST',
        body: JSON.stringify(payload)
    })
);

export const deleteAdminFanPoll = (pollId: string) => (
    adminRequest<{ success: true }>(`fan-polls/${pollId}`, { method: 'DELETE' })
);
