import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { FEED_PATH, FEED_TTL_MS, MAX_FEED_ITEMS, addFeedItem } = await import('./notificationFeed.js');

const NOW = Date.UTC(2026, 11, 24, 12, 0);
const createDatabase = (items = null) => {
    const state = { items };
    return {
        state,
        ref: (path) => ({
            transaction: async (update) => {
                expect(path).toBe(FEED_PATH);
                const next = update(state.items);
                if (next !== undefined) state.items = next;
            }
        })
    };
};
const row = (id, extra = {}) => ({ id, kind: 'goal', title: 'Gol', body: '', url: 'https://omerkalay.com/fenerbahce-fan-hub/', ...extra });

describe('notification list', () => {
    it('adds a row once and keeps its first time', async () => {
        const database = createDatabase();
        await addFeedItem(row('a'), { database, now: NOW });
        await addFeedItem(row('a'), { database, now: NOW + 60_000 });
        expect(database.state.items).toEqual({ a: { ...row('a'), at: NOW } });
    });

    it('drops old, expired and surplus rows by itself', async () => {
        const many = Object.fromEntries(Array.from({ length: MAX_FEED_ITEMS }, (_, index) => (
            [`m${index}`, row(`m${index}`, { at: NOW - 1000 - index })]
        )));
        const database = createDatabase({
            old: row('old', { at: NOW - FEED_TTL_MS }),
            over: row('over', { at: NOW - 1, expiresAt: NOW }),
            ...many
        });
        await addFeedItem(row('new'), { database, now: NOW });
        const ids = Object.keys(database.state.items);
        expect(ids).toHaveLength(MAX_FEED_ITEMS);
        expect(ids).toContain('new');
        expect(ids).not.toContain('old');
        expect(ids).not.toContain('over');
        expect(ids).not.toContain(`m${MAX_FEED_ITEMS - 1}`);
    });

    it('never throws, so a push still goes out when the list cannot be written', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const database = { ref: () => ({ transaction: async () => { throw new Error('offline'); } }) };
        await expect(addFeedItem(row('a'), { database, now: NOW })).resolves.toBeUndefined();
        expect(error).toHaveBeenCalled();
        error.mockRestore();
    });
});
