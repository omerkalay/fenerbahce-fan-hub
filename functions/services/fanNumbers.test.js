import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';
const { getFanNames, getPublicName, nameEntries, numberFans } = await import('./fanNumbers.js');

const tick = () => new Promise((resolve) => { setTimeout(resolve, 0); });

/** Behaves like the real database: a transaction starts from an empty guess and reruns when somebody else wrote first. */
const createDatabase = (initial = null) => {
    const state = { value: initial, reruns: 0 };
    const ref = () => ({
        once: async () => { await tick(); return { val: () => state.value }; },
        transaction: async (update) => {
            let seen = null;
            for (;;) {
                const next = update(seen);
                await tick();
                if (JSON.stringify(seen) === JSON.stringify(state.value)) {
                    state.value = next;
                    return { committed: true, snapshot: { val: () => next } };
                }
                state.reruns += 1;
                seen = state.value;
            }
        }
    });
    return { ref, state };
};

describe('fan numbers', () => {
    it('never gives two fans the same number, even when they arrive together', async () => {
        const database = createDatabase();
        // A bad draw on purpose: everybody first gets the same few numbers.
        let draw = 0;
        const random = (from) => from + Math.floor(draw++ / 3) % 60;
        const names = await Promise.all(Array.from({ length: 40 }, (_, index) => (
            getPublicName({ uid: `u${index}` }, { database, random })
        )));
        expect(new Set(names).size).toBe(40);
        expect(database.state.reruns).toBeGreaterThan(0);
        names.forEach((name) => expect(name).toMatch(/^Taraftar \d{4}$/));
    });

    it('keeps the number of a fan, also for two requests at once', async () => {
        const database = createDatabase();
        const [first, second] = await Promise.all([1, 2].map(() => getPublicName({ uid: 'a', name: '' }, { database })));
        expect(second).toBe(first);
        await numberFans(['b', 'c'], { database });
        expect((await getFanNames([{ uid: 'a' }, { uid: 'd', displayName: 'Deneme Bir' }], { database })))
            .toEqual({ a: first, d: 'Deneme Bir' });
    });

    it('goes on with longer numbers before the four digits run out', async () => {
        const database = createDatabase();
        const uids = Array.from({ length: 6000 }, (_, index) => `u${index}`);
        expect(new Set(Object.values(await numberFans(uids, { database }))).size).toBe(6000);
    });

    it('numbers saved predictions without a name and leaves the others alone', async () => {
        const database = createDatabase({ a: 3448 });
        expect(await nameEntries({ a: { name: 'Taraftar', points: 1 }, b: { name: 'Deneme B.' } }, { database }))
            .toEqual({ a: { name: 'Taraftar 3448', points: 1 }, b: { name: 'Deneme B.' } });
        expect(await nameEntries(null, { database })).toEqual({});
        expect(Object.keys(database.state.value)).toEqual(['a']);
    });

    it('writes nothing for a fan with a name', async () => {
        const database = createDatabase();
        expect(await getPublicName({ uid: 'a', name: 'Deneme Bir' }, { database })).toBe('Deneme B.');
        expect(database.state.value).toBeNull();
    });
});
