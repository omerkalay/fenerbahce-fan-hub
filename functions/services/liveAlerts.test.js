import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { publishLiveAlerts, cleanupLiveAlerts } = await import('./liveAlerts.js');

const createDatabase = (initial = {}) => {
    const data = JSON.parse(JSON.stringify(initial));
    const getPath = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = value;
    };
    const makeRef = (path = '') => ({
        once: async () => ({ val: () => getPath(path) ?? null }),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => setPath(path ? `${path}/${key}` : key, value)),
        transaction: async (update) => {
            const next = update(getPath(path) ?? null);
            if (next === undefined) return { committed: false, snapshot: { val: () => getPath(path) } };
            setPath(path, JSON.parse(JSON.stringify(next)));
            return { committed: true, snapshot: { val: () => getPath(path) } };
        }
    });
    return { data, ref: makeRef };
};

const snapshot = (overrides = {}) => ({
    matchState: 'in',
    statusName: 'STATUS_FIRST_HALF',
    period: 1,
    homeId: '436',
    awayId: '999',
    homeName: 'Fenerbahçe',
    awayName: 'Konyaspor',
    homeCrestId: 3052,
    awayCrestId: 3085,
    homeScore: '0',
    awayScore: '0',
    events: [],
    ...overrides
});

const notifications = {
    goals: { fcmToken: 'tok-goals', defaultOptions: { liveGoals: true } },
    events: { fcmToken: 'tok-events', defaultOptions: { liveMatchEvents: true } },
    gone: { fcmToken: 'tok-gone', defaultOptions: { liveGoals: true } },
    none: { fcmToken: 'tok-none', defaultOptions: { oneHour: true } },
    off: { fcmToken: 'tok-off', defaultOptions: { oneHour: true, liveGoals: false } },
    silent: { fcmToken: 'tok-silent', generalNotifications: false, defaultOptions: { oneHour: false } }
};

const createMessaging = () => ({
    sendEach: vi.fn(async (messages) => ({
        responses: messages.map((message) => (message.token === 'tok-gone'
            ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
            : { success: true }))
    }))
});

const logger = { log: () => {}, error: () => {} };

describe('publishLiveAlerts', () => {
    it('sends goals to every active fan who did not turn them off and clears dead tokens', async () => {
        const database = createDatabase({ notifications });
        const messaging = createMessaging();
        await publishLiveAlerts({ matchId: 7, snapshot: snapshot(), database, messaging, now: 1, logger });
        expect(messaging.sendEach).not.toHaveBeenCalled();

        const alerts = await publishLiveAlerts({ matchId: 7, snapshot: snapshot({ homeScore: '1' }), database, messaging, now: 2, logger });
        expect(alerts.map((alert) => alert.kind)).toEqual(['goal']);
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
        const sent = messaging.sendEach.mock.calls[0][0];
        // Goal alerts are on by default: a fan who never chose gets them, a fan
        // who turned them off or turned everything off does not.
        expect(sent.map((message) => message.token).sort()).toEqual(['tok-events', 'tok-goals', 'tok-gone', 'tok-none']);
        expect(sent[0].data).toMatchObject({ type: 'live-goal', matchId: '7' });
        const [row, ...others] = Object.values(database.data.notificationFeed.items);
        expect(others).toEqual([]);
        expect(row).toMatchObject({ kind: 'goal', title: 'GOOOL! Fenerbahçe', teamId: 3052, at: 2 });
        expect(sent[0].data.feedId).toBe(row.id);
        expect(database.data.notifications.gone.fcmToken).toBeUndefined();
        expect(database.data.notifications.gone.tokenInvalidCode).toBe('messaging/registration-token-not-registered');

        const repeat = await publishLiveAlerts({ matchId: 7, snapshot: snapshot({ homeScore: '1' }), database, messaging, now: 3, logger });
        expect(repeat).toEqual([]);
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
    });

    it('sends match events to their own subscribers', async () => {
        const database = createDatabase({ notifications, liveAlerts: { 7: { score: { home: 0, away: 0 }, phases: { kickoff: true }, updatedAt: 1 } } });
        const messaging = createMessaging();
        await publishLiveAlerts({ matchId: 7, snapshot: snapshot({ statusName: 'STATUS_HALFTIME' }), database, messaging, now: 2, logger });
        expect(messaging.sendEach.mock.calls[0][0].map((message) => message.token)).toEqual(['tok-events']);
        expect(messaging.sendEach.mock.calls[0][0][0].data).not.toHaveProperty('feedId');
        expect(database.data.notificationFeed).toBeUndefined();
    });

    it('sends a red card once, even when it drops out of the feed for a minute', async () => {
        const database = createDatabase({ notifications });
        const messaging = createMessaging();
        const red = [{ isRedCard: true, team: '999', player: 'Adil Demirbağ', clock: "63'" }];
        for (const [index, events] of [[], red, [], red].entries()) {
            await publishLiveAlerts({ matchId: 7, snapshot: snapshot({ homeScore: '1', events }), database, messaging, now: index + 1, logger });
        }
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
        const sent = messaging.sendEach.mock.calls[0][0];
        expect(sent[0].data).toMatchObject({
            type: 'live-redcard', title: 'Kırmızı kart: Konyaspor', body: "Adil Demirbağ atıldı, 63'. Fenerbahçe 1-0 Konyaspor"
        });
        // Fans who turned goals off before this option existed do not get red cards either.
        expect(sent.map((message) => message.token)).not.toContain('tok-off');
        expect(Object.values(database.data.notificationFeed.items)).toMatchObject([{ kind: 'redcard', title: 'Kırmızı kart: Konyaspor' }]);
    });

    it('leaves fans who predicted the match out of the full-time push', async () => {
        const database = createDatabase({
            notifications: {
                predicted: { fcmToken: 'tok-predicted', defaultOptions: { liveMatchEvents: true } },
                other: { fcmToken: 'tok-other', defaultOptions: { liveMatchEvents: true } }
            },
            predictions: { matches: { 7: { meta: { matchId: '7' }, entries: { predicted: { fenerbahce: 1, opponent: 0 } } } } },
            liveAlerts: { 7: { score: { home: 1, away: 0 }, phases: { kickoff: true, halftime: true }, updatedAt: 1 } }
        });
        const messaging = createMessaging();
        await publishLiveAlerts({ matchId: 7, snapshot: snapshot({ matchState: 'post', homeScore: '1' }), database, messaging, now: 2, logger });
        expect(messaging.sendEach.mock.calls.flatMap(([messages]) => messages).map((message) => message.token)).toEqual(['tok-other']);
    });

    it('tells everyone the final score while the points have to wait', async () => {
        const database = createDatabase({
            notifications: { predicted: { fcmToken: 'tok-predicted', defaultOptions: { liveMatchEvents: true } } },
            predictions: { matches: { 7: { meta: { matchId: '7' }, entries: { predicted: { fenerbahce: 1, opponent: 0 } } } } },
            liveAlerts: { 7: { score: { home: 1, away: 0 }, phases: { kickoff: true, halftime: true }, updatedAt: 1 } }
        });
        const messaging = createMessaging();
        const final = { ...snapshot({ matchState: 'post', homeScore: '1' }), isPredictionPending: true };
        await publishLiveAlerts({ matchId: 7, snapshot: final, database, messaging, now: 2, logger });
        expect(messaging.sendEach.mock.calls.flatMap(([messages]) => messages).map((message) => message.token)).toEqual(['tok-predicted']);
    });

    it('drops old match states', async () => {
        const now = 10 * 24 * 60 * 60 * 1000;
        const database = createDatabase({ liveAlerts: { old: { updatedAt: 1 }, keep: { updatedAt: 1 }, fresh: { updatedAt: now } } });
        expect(await cleanupLiveAlerts({ keepMatchIds: ['keep'], database, now })).toBe(1);
        expect(Object.keys(database.data.liveAlerts).sort()).toEqual(['fresh', 'keep']);
    });
});
