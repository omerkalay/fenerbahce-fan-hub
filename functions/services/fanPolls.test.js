import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const config = await import('../config.js');
const { cleanupFanPolls, createFanPoll, normalizeFanPollRequest } = await import('./fanPolls.js');
const { handleFanPollVote } = await import('../handlers/fanPolls.js');
const { handleAdminRoute } = await import('../handlers/adminRouter.js');

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 24, 12, 0);
const request = (extra = {}) => ({
    question: ' Hangi mevkiye  transfer şart? ', options: ['Stoper', 'Sol bek'], duration: 'week', notify: false, ...extra
});

const createDatabase = (initial = {}) => {
    const data = structuredClone(initial);
    const keysOf = (path) => path.split('/').filter(Boolean);
    const read = (path) => keysOf(path).reduce((node, key) => node?.[key], data);
    const write = (path, value) => {
        const keys = keysOf(path);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = structuredClone(value);
    };
    const ref = (path = '') => ({
        once: async () => ({ val: () => read(path) ?? null }),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => write(`${path}/${key}`, value)),
        push: async (value) => write(`${path}/entry`, value),
        transaction: async (update) => {
            write(path, update(read(path) ?? null));
            return { committed: true, snapshot: { val: () => read(path) } };
        }
    });
    return { data, ref };
};

const createMessaging = () => ({
    sendEach: vi.fn(async (messages) => ({ responses: messages.map(() => ({ success: true })) }))
});

const makeRes = () => {
    const res = {
        statusCode: 200,
        body: null,
        headers: {},
        status(code) { res.statusCode = code; return res; },
        json(value) { res.body = value; return res; },
        send(value) { res.body = value; return res; },
        set(name, value) { res.headers[name] = value; return res; }
    };
    return res;
};

describe('fan poll requests', () => {
    it('cleans the text and rejects anything unexpected', () => {
        expect(normalizeFanPollRequest(request())).toEqual({
            question: 'Hangi mevkiye transfer şart?', options: ['Stoper', 'Sol bek'], duration: 'week', notify: false
        });
        for (const bad of [
            { question: ' ' }, { question: 'a'.repeat(101) }, { options: ['Tek'] }, { options: ['a', ' '] },
            { options: ['İyi', 'iyi'] }, { options: Array.from({ length: 7 }, (_, i) => `s${i}`) },
            { options: ['a', 'b'.repeat(41)] }, { duration: 'year' }, { duration: 'constructor' }, { notify: 1 }, { extra: 1 }
        ]) expect(normalizeFanPollRequest(request(bad))).toBeNull();
        expect(normalizeFanPollRequest(null)).toBeNull();
    });
});

describe('createFanPoll', () => {
    it.each([['day', 1], ['week', 7], ['month', 30]])('closes a %s poll after %i days', async (duration, days) => {
        const database = createDatabase();
        const messaging = createMessaging();
        const { poll, notification } = await createFanPoll({ body: request({ duration }), database, messaging, now: NOW });
        expect(poll.closesAt - NOW).toBe(days * DAY);
        expect(database.data.fanPolls.items[poll.id]).toEqual(poll);
        expect(notification).toBeNull();
        expect(database.data.notificationFeed).toBeUndefined();
        expect(messaging.sendEach).not.toHaveBeenCalled();
    });

    it('pushes to fans with share notifications on and lists it, only when asked', async () => {
        const database = createDatabase({ notifications: {
            on: { fcmToken: 'tok-on', generalNotifications: true },
            off: { fcmToken: 'tok-off', generalNotifications: true, defaultOptions: { shares: false } }
        } });
        const messaging = createMessaging();
        const { poll, notification } = await createFanPoll({ body: request({ notify: true }), database, messaging, now: NOW });
        expect(notification).toMatchObject({ sent: 1, failed: 0, reached: 1, missed: 0, off: 1 });
        const [message] = messaging.sendEach.mock.calls[0][0];
        expect(message.token).toBe('tok-on');
        expect(message.data).toMatchObject({ body: poll.question, type: 'fanPoll' });
        expect(message.data.url).toContain(`?anket=${poll.id}`);
        expect(Object.keys(database.data.notificationFeed.items)).toEqual([`poll-${poll.id}`]);
    });

    it('allows three open polls, and closed ones do not count', async () => {
        const items = { a: { closesAt: NOW + 1 }, b: { closesAt: NOW + 1 }, c: { closesAt: NOW } };
        const database = createDatabase({ fanPolls: { items } });
        const options = { body: request(), database, messaging: createMessaging(), now: NOW };
        expect((await createFanPoll(options)).poll).toBeTruthy();
        expect((await createFanPoll(options)).status).toBe(409);
    });
});

describe('cleanupFanPolls', () => {
    it('keeps results for three days and clears votes without a poll', async () => {
        const items = { open: { closesAt: NOW + 1 }, result: { closesAt: NOW - 2 * DAY }, old: { closesAt: NOW - 3 * DAY } };
        const ballots = { result: { votes: { o1: 1 } }, old: { votes: { o1: 1 } }, orphan: { votes: { o1: 1 } } };
        const database = createDatabase({ fanPolls: { items, ballots } });
        expect(await cleanupFanPolls({ database, now: NOW })).toBe(2);
        expect(Object.keys(database.data.fanPolls.items)).toEqual(['open', 'result']);
        expect(Object.keys(database.data.fanPolls.ballots)).toEqual(['result']);
    });
});

describe('fan poll endpoints', () => {
    const verifyIdToken = vi.fn();
    const vote = async (body) => {
        const res = makeRes();
        await handleFanPollVote({ method: 'POST', headers: { authorization: 'Bearer t' }, body }, res);
        return res;
    };

    beforeEach(() => {
        verifyIdToken.mockReset().mockResolvedValue({ uid: 'fan' });
        Object.defineProperty(config.admin, 'auth', { value: () => ({ verifyIdToken }), writable: true, configurable: true });
    });

    const startPoll = async (now) => {
        const database = createDatabase();
        config.db.ref = database.ref;
        const { poll } = await createFanPoll({ body: request({ duration: 'day' }), database, messaging: createMessaging(), now });
        return { database, poll };
    };

    it('counts one vote per fan and keeps the first', async () => {
        const { database, poll } = await startPoll(Date.now());
        expect((await vote({ pollId: poll.id, option: 'o2' })).body).toMatchObject({ userVote: 'o2', votes: { o2: 1 } });
        expect((await vote({ pollId: poll.id, option: 'o1' })).body).toMatchObject({ userVote: 'o2', votes: { o2: 1 } });
        verifyIdToken.mockResolvedValue({ uid: 'other' });
        await vote({ pollId: poll.id, option: 'o1' });
        expect(database.data.fanPolls.ballots[poll.id]).toEqual({ votes: { o2: 1, o1: 1 }, users: { fan: 'o2', other: 'o1' } });
    });

    it('refuses closed polls, unknown options and unknown polls', async () => {
        const { database, poll } = await startPoll(Date.now() - DAY);
        expect((await vote({ pollId: poll.id, option: 'o1' })).statusCode).toBe(409);
        const open = await startPoll(Date.now());
        expect((await vote({ pollId: open.poll.id, option: 'o9' })).statusCode).toBe(400);
        expect((await vote({ pollId: poll.id, option: 'o1' })).statusCode).toBe(404);
        expect((await vote({ pollId: '../x', option: 'o1' })).statusCode).toBe(400);
        expect(database.data.fanPolls.ballots).toBeUndefined();
    });

    it('lets only an admin start and remove a poll', async () => {
        const database = createDatabase();
        const call = async (method, segments, body, claims) => {
            const res = makeRes();
            await handleAdminRoute({ method, headers: {}, body }, res, segments, {
                database, messaging: createMessaging(), authService: {}, requireAdminClaims: async () => claims
            });
            return res;
        };
        await call('POST', ['fan-polls'], request(), null);
        expect(database.data.fanPolls).toBeUndefined();
        const started = await call('POST', ['fan-polls'], request(), { uid: 'admin' });
        expect(started.body.success).toBe(true);
        await call('DELETE', ['fan-polls', started.body.poll.id], undefined, { uid: 'admin' });
        expect(database.data.fanPolls.items).toEqual({});
        expect((await call('GET', ['fan-polls'], undefined, { uid: 'admin' })).statusCode).toBe(405);
    });
});
