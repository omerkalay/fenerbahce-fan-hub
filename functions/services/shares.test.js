import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const config = await import('../config.js');
const { buildShareNotification, cleanupExpiredShares, createShare, normalizeShareRequest, removeShare } = await import('./shares.js');
const { handleShareImage, handleShareReaction } = await import('../handlers/shares.js');
const { handleAdminRoute } = await import('../handlers/adminRouter.js');

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 12, 0);
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]).toString('base64')}`;
const photo = (extra = {}) => ({ kind: 'image', caption: ' Hepimiz  böyleyiz ', notify: false, image: JPEG, thumb: JPEG, ...extra });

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

describe('share requests', () => {
    it('accepts a real picture and rejects anything else', () => {
        expect(normalizeShareRequest(photo())).toMatchObject({ kind: 'image', caption: 'Hepimiz böyleyiz' });
        const html = `data:image/jpeg;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
        expect(normalizeShareRequest(photo({ image: html }))).toBeNull();
        expect(normalizeShareRequest(photo({ caption: 'a'.repeat(141) }))).toBeNull();
        expect(normalizeShareRequest(photo({ notify: 'yes' }))).toBeNull();
        expect(normalizeShareRequest(photo({ extra: 1 }))).toBeNull();
        expect(normalizeShareRequest({ kind: 'constructor', caption: '', notify: false })).toBeNull();
        expect(normalizeShareRequest(null)).toBeNull();
    });
});

describe('createShare', () => {
    const notifications = {
        follows: { fcmToken: 'tok-follows', generalNotifications: true },
        off: { fcmToken: 'tok-off', generalNotifications: true, defaultOptions: { shares: false } },
        silent: { fcmToken: 'tok-silent', generalNotifications: false, defaultOptions: { oneHour: true } }
    };

    it('stores a photo for 24 hours without a push or a list row unless asked', async () => {
        const database = createDatabase({ notifications });
        const messaging = createMessaging();
        const { share, notification } = await createShare({ body: photo(), database, messaging, now: NOW });
        expect(share.expiresAt - share.createdAt).toBe(24 * HOUR);
        expect(notification).toBeNull();
        expect(messaging.sendEach).not.toHaveBeenCalled();
        expect(database.data.notificationFeed).toBeUndefined();
        expect(database.data.shares.items[share.id]).toEqual(share);
        expect(database.data.shares.images[share.id].contentType).toBe('image/jpeg');
    });

    it('pushes only to fans whose share notifications are on', async () => {
        const messaging = createMessaging();
        const database = createDatabase({ notifications });
        const { share, notification } = await createShare({ body: photo({ notify: true }), database, messaging, now: NOW });
        expect(notification).toMatchObject({ sent: 1, failed: 0, reached: 1, missed: 0, off: 2 });
        expect(Object.keys(database.data.notificationFeed.memberItems)).toEqual([`share-${share.id}`]);
        const [message] = messaging.sendEach.mock.calls[0][0];
        expect(message.token).toBe('tok-follows');
        expect(message.data).toMatchObject({ body: 'Hepimiz böyleyiz', type: 'share' });
        expect(message.data.url).toContain(`?paylasim=${share.id}`);
        expect(buildShareNotification({ id: 'x', caption: '' })).toMatchObject({ title: 'Yeni paylaşım 📸', body: 'Görmek için dokun' });
    });

    it('keeps the share when the push fails', async () => {
        const messaging = { sendEach: vi.fn().mockRejectedValue(new Error('fcm down')) };
        const result = await createShare({
            body: photo({ notify: true }), database: createDatabase({ notifications }), messaging, now: NOW
        });
        expect(result.share.id).toBeTruthy();
        expect(result.notification).toEqual({ sent: 0, failed: 1 });
    });

    it('stores a link with its preview and refuses a bad link', async () => {
        const link = { url: 'https://example.com/a', site: 'web', siteName: 'example.com', title: 'Haber', text: '', author: '', handle: '' };
        const body = { kind: 'link', caption: '', notify: false, url: link.url };
        const messaging = createMessaging();
        const { share } = await createShare({
            body, database: createDatabase(), messaging, previewLink: async () => ({ link, image: null }), now: NOW
        });
        expect(share).toMatchObject({ kind: 'link', link, hasImage: false });
        expect(await createShare({ body, database: createDatabase(), messaging, previewLink: async () => null }))
            .toMatchObject({ status: 400 });
    });

    it('stops at ten live shares, not counting expired ones', async () => {
        const items = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [`s${index}`, { expiresAt: NOW + HOUR }]));
        const messaging = createMessaging();
        expect(await createShare({ body: photo(), database: createDatabase({ shares: { items } }), messaging, now: NOW }))
            .toMatchObject({ status: 409 });
        items.s0.expiresAt = NOW - 1;
        expect((await createShare({ body: photo(), database: createDatabase({ shares: { items } }), messaging, now: NOW })).share)
            .toBeTruthy();
    });
});

describe('share lifetime', () => {
    it('removes a share with its picture and reactions', async () => {
        const database = createDatabase();
        const { share } = await createShare({ body: photo(), database, messaging: createMessaging(), now: NOW });
        database.data.shares.reactions = { [share.id]: { counts: { laugh: 1 } } };
        expect(await removeShare('../notifications', database)).toBe(false);
        expect(await removeShare(share.id, database)).toBe(true);
        expect(database.data.shares).toEqual({ items: {}, images: {}, reactions: {} });
    });

    it('cleans up expired shares and orphaned reactions only', async () => {
        const database = createDatabase({
            shares: {
                items: { old: { expiresAt: NOW - 1 }, live: { expiresAt: NOW + HOUR } },
                images: { old: {}, live: {} },
                reactions: { live: {}, gone: {} }
            }
        });
        expect(await cleanupExpiredShares({ database, now: NOW })).toBe(2);
        expect(database.data.shares).toEqual({
            items: { live: { expiresAt: NOW + HOUR } }, images: { live: {} }, reactions: { live: {} }
        });
    });
});

describe('admin share routes', () => {
    const call = async (method, segments, body, claims = { uid: 'admin-1' }, { initial = {}, authService = {} } = {}) => {
        const res = makeRes();
        const database = createDatabase(initial);
        await handleAdminRoute({ method, body, headers: {}, query: {} }, res, segments, {
            database,
            messaging: createMessaging(),
            authService,
            requireAdminClaims: async (_req, response) => {
                if (!claims) response.status(403).json({ error: 'no' });
                return claims;
            }
        });
        return { res, database };
    };

    it('publishes for an admin and nobody else', async () => {
        const allowed = await call('POST', ['shares'], photo());
        expect(allowed.res.body).toMatchObject({ success: true, notification: null });
        expect(Object.keys(allowed.database.data.shares.items)).toHaveLength(1);

        const refused = await call('POST', ['shares'], photo(), null);
        expect(refused.res.statusCode).toBe(403);
        expect(refused.database.data.shares).toBeUndefined();
    });

    it('tells only an admin who gave which reaction, and forgets it with the share', async () => {
        const id = '11111111-2222-4333-8444-555555555555';
        const initial = { shares: { reactions: { [id]: { users: { a: 'fire', b: '🐤', c: 'fire', gone: 'laugh' }, counts: {} } } } };
        const authService = {
            getUsers: vi.fn(async () => ({
                users: [
                    { uid: 'a', displayName: 'Zeki', email: 'zeki@example.com', photoURL: 'https://img.example/z.png' },
                    { uid: 'b', displayName: '', photoURL: 'javascript:alert(1)' },
                    { uid: 'c', displayName: 'Çınar' }
                ]
            }))
        };
        const { res, database } = await call('GET', ['shares', id, 'reactions'], undefined, { uid: 'admin-1' }, { initial, authService });
        expect(res.body.people).toHaveLength(4);
        expect(res.body.people.slice(0, 2)).toEqual([
            { id: 'c', displayName: 'Çınar', photoURL: null, reaction: 'fire' },
            { id: 'a', displayName: 'Zeki', photoURL: 'https://img.example/z.png', reaction: 'fire' }
        ]);
        expect(res.body.people).toContainEqual({ id: 'b', displayName: expect.stringMatching(/^Taraftar \d{4}$/), photoURL: null, reaction: '🐤' });
        expect(res.body.people).toContainEqual({ id: 'gone', displayName: 'Silinmiş hesap', photoURL: null, reaction: 'laugh' });

        authService.getUsers.mockClear();
        const refused = await call('GET', ['shares', id, 'reactions'], undefined, null, { initial, authService });
        expect(refused.res.statusCode).toBe(403);
        expect(authService.getUsers).not.toHaveBeenCalled();
        expect((await call('GET', ['shares', 'nope', 'reactions'])).res.statusCode).toBe(400);

        await removeShare(id, database);
        expect(database.data.shares.reactions).toEqual({});
    });

    it('rejects bad ids and links to private addresses', async () => {
        expect((await call('DELETE', ['shares', 'nope'])).res.statusCode).toBe(400);
        expect((await call('POST', ['shares', 'preview'], { url: 'https://169.254.169.254/' })).res.statusCode).toBe(400);
    });
});

describe('share endpoints', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    let database;

    beforeEach(() => {
        database = createDatabase({
            shares: {
                items: { [id]: { id, hasImage: true, expiresAt: Date.now() + HOUR } },
                images: { [id]: { contentType: 'image/jpeg', body: 'AAAA' } }
            }
        });
        config.db.ref = database.ref;
        Object.defineProperty(config.admin, 'auth', {
            value: () => ({ verifyIdToken: async () => ({ uid: 'fan-1' }) }),
            writable: true,
            configurable: true
        });
    });

    const react = async (reaction, shareId = id) => {
        const res = makeRes();
        await handleShareReaction({ headers: { authorization: 'Bearer t' }, body: { shareId, reaction } }, res);
        return res;
    };

    it('counts one reaction per fan and lets them change or take it back', async () => {
        expect((await react('laugh')).body).toMatchObject({ reaction: 'laugh', counts: { laugh: 1 } });
        expect((await react('fire')).body.counts).toEqual({ fire: 1 });
        expect((await react(null)).body).toMatchObject({ reaction: null, counts: {} });
        expect((await react('angry')).statusCode).toBe(400);
        expect((await react('laugh', 'x/y')).statusCode).toBe(404);
    });

    it('takes any single emoji, and only an emoji', async () => {
        expect((await react('🦁')).body).toMatchObject({ reaction: '🦁', counts: { '🦁': 1 } });
        expect((await react('😂')).body.counts).toEqual({ laugh: 1 });
        expect((await react('❤')).body.counts).toEqual({ '❤️': 1 });
        expect((await react('👨‍👩‍👧')).statusCode).toBe(200);
        for (const bad of ['🖕', '🖕🏽', '💩', '🦁🦁', 'a', '1', '#️⃣', '⚽/x', '', 'constructor', 7, {}]) {
            expect((await react(bad)).statusCode).toBe(400);
        }
    });

    it('serves the picture until the share expires', async () => {
        const signedIn = { headers: { authorization: 'Bearer t' } };
        const res = makeRes();
        await handleShareImage(signedIn, res, id);
        expect(res.headers).toMatchObject({ 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' });
        database.data.shares.items[id].expiresAt = Date.now() - 1;
        const expired = makeRes();
        await handleShareImage(signedIn, expired, id);
        expect(expired.statusCode).toBe(404);
    });

    it('gives a signed-out visitor no picture', async () => {
        const res = makeRes();
        await handleShareImage({ headers: {} }, res, id);
        expect(res.statusCode).toBe(401);
        expect(res.body).toEqual({ error: 'Missing bearer token' });
    });
});
