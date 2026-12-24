import { beforeEach, describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { addMatchReaction, cleanupMatchReactions, isReactionWindowOpen } = await import('./matchReactions.js');

const createDatabase = (data) => {
    let pushes = 0;
    const read = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data) ?? null;
    const write = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = value;
    };
    const ref = (path = '') => ({
        child: (key) => ref(`${path}/${key}`),
        once: async () => ({ val: () => read(path) }),
        push: async (value) => write(`${path}/item-${pushes += 1}`, value),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => write(key, value)),
        transaction: async (update) => {
            const next = update(read(path));
            if (next !== undefined) write(path, next);
            return { committed: next !== undefined };
        }
    });
    return { data, ref };
};

const KICKOFF = 1_800_000_000_000;
const MINUTE = 60_000;
const teams = { homeTeam: { name: 'Fenerbahçe' }, awayTeam: { name: 'Konyaspor' } };
let database;
const send = (overrides = {}) => addMatchReaction({
    uid: 'fan-1', name: 'Ali K.', matchId: '77', reaction: 'goal', database, now: KICKOFF + 30 * MINUTE, ...overrides
});

describe('match reactions', () => {
    beforeEach(() => {
        database = createDatabase({
            cache: {
                nextMatch: { id: 77, startTimestamp: KICKOFF / 1000, ...teams },
                liveMatch: { matchState: 'in', displayClock: "30'" }
            }
        });
    });

    it('stores the key, public name and match minute without the account id', async () => {
        expect((await send()).status).toBe(200);
        const items = Object.values(database.data.matchReactions['77'].items);
        expect(items).toEqual([{ reaction: 'goal', name: 'Ali K.', at: KICKOFF + 30 * MINUTE, minute: "30'" }]);
    });

    it('refuses free text and other matches', async () => {
        expect((await send({ reaction: 'any text' })).status).toBe(400);
        expect((await send({ reaction: undefined })).status).toBe(400);
        expect((await send({ matchId: '78' })).status).toBe(404);
        expect(database.data.matchReactions).toBeUndefined();
    });

    it('makes one fan wait between reactions but not the others', async () => {
        const now = KICKOFF + 30 * MINUTE;
        await send({ now });
        expect((await send({ now: now + 9_999 })).status).toBe(429);
        expect((await send({ now: now + 9_999, uid: 'fan-2' })).status).toBe(200);
        expect((await send({ now: now + 10_000 })).status).toBe(200);
    });

    it('caps how many reactions one fan sends per match', async () => {
        database.data.matchReactions = { 77: { senders: { 'fan-1': { count: 100, lastAt: 1 } } } };
        expect((await send()).status).toBe(429);
    });

    it('opens at kickoff and closes 15 minutes after the final whistle', async () => {
        expect((await send({ now: KICKOFF - 1 })).status).toBe(409);
        const finalizedAt = KICKOFF + 115 * MINUTE;
        database.data.cache.lastFinishedMatch = { startTimestamp: KICKOFF / 1000, finalizedAt, ...teams };
        expect((await send({ now: finalizedAt + 14 * MINUTE })).status).toBe(200);
        expect((await send({ now: finalizedAt + 15 * MINUTE })).status).toBe(409);
        expect(isReactionWindowOpen({ kickoffAt: KICKOFF, now: KICKOFF + 180 * MINUTE })).toBe(false);
    });

    it('is not closed by the previous match in the archive', async () => {
        database.data.cache.lastFinishedMatch = {
            startTimestamp: KICKOFF / 1000 - 7 * 86_400, finalizedAt: KICKOFF - 7 * 86_400_000,
            homeTeam: { name: 'Göztepe' }, awayTeam: { name: 'Fenerbahçe' }
        };
        expect((await send()).status).toBe(200);
    });

    it('keeps only the upcoming match during cleanup', async () => {
        database.data.matchReactions = { 76: { items: {} }, 77: { items: {} } };
        expect(await cleanupMatchReactions({ keepMatchIds: [77], database })).toBe(1);
        expect(Object.keys(database.data.matchReactions)).toEqual(['77']);
    });
});
