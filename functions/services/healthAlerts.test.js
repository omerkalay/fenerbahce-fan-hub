import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { registerHealthAlertRecipient, runHealthCheck, runScheduledHealthCheck, saveRefreshParts } = await import('./healthAlerts.js');

const NOW = Date.UTC(2026, 11, 21, 9, 0);

const createDatabase = (initial = {}) => {
    const data = JSON.parse(JSON.stringify(initial));
    const getPath = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = JSON.parse(JSON.stringify(value));
    };
    const makeRef = (path = '') => ({
        once: async () => ({ val: () => getPath(path) ?? null }),
        set: async (value) => setPath(path, value),
        remove: async () => setPath(path, null),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => setPath(path ? `${path}/${key}` : key, value))
    });
    return { data, ref: makeRef };
};

const createMessaging = () => ({
    sendEach: vi.fn(async (messages) => ({ responses: messages.map(() => ({ success: true })) }))
});

const createAuth = (users) => ({
    getUser: vi.fn(async (uid) => {
        if (!users[uid]) throw new Error('not found');
        return users[uid];
    })
});

const brokenSofascore = {
    ops: { health: { sofascore: { lastSuccessAt: NOW - 5000, lastFailureAt: NOW - 1000, lastStatus: 404 } } }
};

describe('health alerts', () => {
    it('registers only valid admin uids', async () => {
        const database = createDatabase();
        expect(await registerHealthAlertRecipient('admin_1', database, NOW)).toBe(true);
        expect(await registerHealthAlertRecipient('../x', database, NOW)).toBe(false);
        expect(Object.keys(database.data.ops.healthAlerts.recipients)).toEqual(['admin_1']);
    });

    it('pushes a new problem only to admins and remembers it', async () => {
        const database = createDatabase({
            ...brokenSofascore,
            notifications: { admin1: { fcmToken: 'admin-token' }, former: { fcmToken: 'former-token' } }
        });
        database.data.ops.healthAlerts = { recipients: { admin1: { registeredAt: 1 }, former: { registeredAt: 1 } } };
        const messaging = createMessaging();
        const authService = createAuth({
            admin1: { uid: 'admin1', customClaims: { admin: true } },
            former: { uid: 'former', customClaims: {} }
        });

        const result = await runHealthCheck({ database, messaging, authService, now: NOW });

        expect(result.delivery.sent).toBe(1);
        const sent = messaging.sendEach.mock.calls[0][0];
        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({ token: 'admin-token', data: { type: 'healthAlert' } });
        expect(database.data.ops.healthAlerts.state.sofascore.active).toBe(true);
        expect(database.data.ops.healthAlerts.recipients.former).toBeUndefined();

        await runHealthCheck({ database, messaging, authService, now: NOW + 60_000 });
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
    });

    it('keeps an admin on the list while the sign-in service is down', async () => {
        const database = createDatabase({ ...brokenSofascore, notifications: { admin1: { fcmToken: 'admin-token' } } });
        database.data.ops.healthAlerts = { recipients: { admin1: { registeredAt: 1 }, gone: { registeredAt: 1 } } };
        const authService = { getUser: async (uid) => { throw Object.assign(new Error(), { code: uid === 'gone' ? 'auth/user-not-found' : 'app/network-timeout' }); } };
        const result = await runHealthCheck({ database, messaging: createMessaging(), authService, now: NOW });
        expect(result.delivery.sent).toBe(1);
        expect(Object.keys(database.data.ops.healthAlerts.recipients)).toEqual(['admin1']);
    });

    it('runs the scheduled check at most hourly', async () => {
        const database = createDatabase({ ops: { healthAlerts: { lastCheckAt: NOW - 10 * 60 * 1000 } } });
        const options = { database, messaging: createMessaging(), authService: createAuth({}) };
        expect(await runScheduledHealthCheck({ ...options, now: NOW })).toBeNull();
        expect(await runScheduledHealthCheck({ ...options, now: NOW + 60 * 60 * 1000 })).not.toBeNull();
        expect(database.data.ops.healthAlerts.lastCheckAt).toBe(NOW + 60 * 60 * 1000);
    });

    it('tells the admin about a part that stays broken, and when it works again', async () => {
        const database = createDatabase({
            notifications: { admin1: { fcmToken: 'admin-token' } },
            ops: { healthAlerts: { recipients: { admin1: { registeredAt: 1 } } } }
        });
        const messaging = createMessaging();
        const authService = createAuth({ admin1: { uid: 'admin1', customClaims: { admin: true } } });
        const runDay = async (day, failedParts) => {
            const now = NOW + day * 24 * 60 * 60 * 1000;
            await saveRefreshParts({ failedParts, isComplete: true, database, now });
            return (await runHealthCheck({ database, messaging, authService, now })).messages.map(({ title }) => title);
        };
        const failedParts = { transfers: new Error('ESPN responded 500') };
        expect(await runDay(0, failedParts)).toEqual([]);
        expect(await runDay(1, failedParts)).toEqual([]);
        expect(await runDay(2, failedParts)).toEqual(['Sitede yenilenmeyen yer var']);
        expect(await runDay(3, {})).toEqual(['Düzeldi: Yenilenmeyen yer']);
    });
});
