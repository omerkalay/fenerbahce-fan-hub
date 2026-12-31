import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';
process.env.RAPIDAPI_KEY = 'test';
process.env.RAPIDAPI_HOST = 'sofascore.test';

const config = await import('../config.js');
config.default.sleep = async () => undefined;
const { runDailyDataRefresh } = await import('./dailyRefresh.js');

const HOUR = 3600;
const nowSeconds = Math.floor(Date.now() / 1000);
const team = (id) => ({ id, name: `T${id}` });
const match = (id, hours) => ({
    id, startTimestamp: nowSeconds + hours * HOUR, homeTeam: team(3052), awayTeam: team(1),
    status: { type: 'notstarted' }, tournament: { uniqueTournament: { id: 52, name: 'Süper Lig' } }
});

describe('daily refresh', () => {
    let tree;
    let reads;
    let failing;
    let nextMatches;
    const get = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], tree) ?? null;
    const put = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => { node[key] ??= {}; return node[key]; }, tree);
        if (value === null || value === undefined) delete parent[last];
        else parent[last] = structuredClone(value);
    };
    const refOf = (path = '') => ({
        once: async () => {
            reads.push(path);
            if (path === failing) throw new Error('read failed');
            return { val: () => structuredClone(get(path)), exists: () => get(path) !== null };
        },
        set: async (value) => put(path, value),
        update: async (value) => Object.entries(value).forEach(([key, entry]) => put(`${path}/${key}`, entry)),
        remove: async () => put(path, null),
        transaction: async (change) => {
            const value = change(structuredClone(get(path)));
            if (value !== undefined) put(path, value);
            return { committed: value !== undefined, snapshot: { val: () => get(path) } };
        },
        child: (key) => refOf(`${path}/${key}`)
    });

    beforeEach(() => {
        for (const level of ['log', 'warn', 'error']) vi.spyOn(console, level).mockImplementation(() => undefined);
        reads = [];
        failing = null;
        nextMatches = {};
        tree = {
            cache: { nextMatch: match(7, 30), next3Matches: [match(7, 30)] },
            match_polls: { 7: { votes: { home: 15 } }, 6: { votes: { home: 1 } } },
            notifications: { fan: { sentNotifications: { 7: { oneHour: true }, 6: { oneHour: true } } } }
        };
        config.default.db.ref = refOf;
        vi.stubGlobal('fetch', vi.fn(async (url) => (
            String(url).includes('get-next-matches') ? Response.json(nextMatches) : new Response('', { status: 500 })
        )));
    });

    it('keeps the fixtures and the votes when the answer has no matches in it', async () => {
        await runDailyDataRefresh();
        expect(tree.cache).toMatchObject({ nextMatch: { id: 7 }, next3Matches: [{ id: 7 }], matchFetchStatus: 'error' });
        expect(Object.keys(tree.match_polls)).toEqual(['6', '7']);
        expect(Object.keys(tree.notifications.fan.sentNotifications)).toEqual(['6', '7']);
    });

    it('keeps the fixtures and the votes when the next match came without its teams', async () => {
        nextMatches = { events: [{ ...match(7, 30), homeTeam: null }, match(8, 40)] };
        await runDailyDataRefresh();
        expect(tree.cache).toMatchObject({ nextMatch: { id: 7 }, matchFetchStatus: 'error' });
        expect(tree.match_polls[7]).toBeDefined();
    });

    it('keeps the votes of a match that left the list too early for one more morning', async () => {
        nextMatches = { events: [match(8, 40)] };
        await runDailyDataRefresh();
        expect(tree.cache.nextMatch.id).toBe(8);
        expect(Object.keys(tree.match_polls)).toEqual(['7']);
    });

    it('leaves the requests of a cup match alone in a manual refresh too', async () => {
        const cupMatch = { ...match(8, 40), tournament: { uniqueTournament: { id: 505, name: 'TFF Süper Kupa' } } };
        const headers = { 'x-ratelimit-requests-remaining': '120', 'x-ratelimit-requests-limit': '500', 'x-ratelimit-requests-reset': String(20 * 86400) };
        fetch.mockImplementation(async (url) => (
            String(url).includes('get-next-matches') ? Response.json({ events: [cupMatch] }, { headers }) : new Response('', { status: 500, headers })
        ));
        process.env.ADMIN_REFRESH_KEY = 'admin';
        const { handleRefresh } = await import('../handlers/admin.js');
        const res = { status: vi.fn(() => res), json: vi.fn(() => res) };
        await handleRefresh({ headers: { 'x-admin-key': 'admin' } }, res);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
        expect(fetch.mock.calls.filter(([url]) => /get-logo|get-image/.test(String(url)))).toEqual([]);
    });

    it('goes on with the other steps when one cleanup fails', async () => {
        nextMatches = { events: [match(8, 40)] };
        failing = 'match_polls';
        await runDailyDataRefresh();
        expect(tree.cache.nextMatch.id).toBe(8);
        expect(tree.notifications.fan.sentNotifications ?? {}).toEqual({});
        expect(tree.ops.health.dailyDataRefresh.status).toBe('ok');
        expect(tree.ops.health.refreshParts.cleanup).toMatchObject({ days: 1 });
    });

    it('never downloads the whole cache or all predictions', async () => {
        await runDailyDataRefresh();
        expect(reads).not.toContain('cache');
        expect(reads).not.toContain('predictions');
        expect(reads).toContain('predictions/matches');
    });
});
