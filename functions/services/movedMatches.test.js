import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { resetMovedMatches } = await import('./movedMatches.js');
const { scoreMissedEspnPredictions } = await import('./missedResults.js');

const HOUR = 60 * 60 * 1000;
const OLD = Date.UTC(2027, 0, 16, 16);
const NEW = OLD + 48 * HOUR;

const createDatabase = (data) => {
    const keysOf = (path) => path.split('/').filter(Boolean);
    const get = (path) => keysOf(path).reduce((node, key) => node?.[key], data) ?? null;
    const set = (path, value) => {
        const keys = keysOf(path);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = value;
    };
    const ref = (path = '') => ({
        child: (key) => ref(`${path}/${key}`),
        once: async () => ({ val: () => structuredClone(get(path)) }),
        set: async (value) => set(path, value),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => set(`${path}/${key}`, value)),
        transaction: async (change) => {
            const value = change(structuredClone(get(path)));
            if (value !== undefined) set(path, value);
            return { committed: value !== undefined, snapshot: { val: () => get(path) } };
        }
    });
    return { data, ref };
};
const meta = { matchId: '7', kickoffAt: OLD, opponentName: 'Amedspor', fenerbahceIsHome: true, seasonStartYear: 2026 };
const storedMatch = () => ({
    predictions: {
        matches: { 7: { meta, distribution: { total: 1 }, entries: { fan: { fenerbahce: 2, opponent: 1, name: 'Fan' } } } },
        xi: { matches: { 7: { meta: { ...meta, lockAt: 1 } } } }
    },
    cache: { matchLineups: { 7: { publishedAt: OLD - HOUR } } },
    ops: { lineups: { 7: { notification: { status: 'accepted' } } } },
    liveAlerts: { 7: { updatedAt: OLD, score: { home: 1, away: 1 } } }
});

describe('a match with a new kickoff', () => {
    it('starts over but keeps the predictions', async () => {
        const database = createDatabase(storedMatch());
        expect(await resetMovedMatches({ matches: [{ id: 7, startTimestamp: NEW / 1000 }], database, now: OLD + 11 * HOUR })).toBe(1);
        const { predictions, cache, ops, liveAlerts } = database.data;
        expect(predictions.matches[7]).toMatchObject({ meta: { kickoffAt: NEW }, entries: { fan: { fenerbahce: 2 } } });
        expect(predictions.matches[7].distribution).toBeUndefined();
        expect(predictions.xi.matches[7].meta).toMatchObject({ kickoffAt: NEW, lockAt: NEW - 75 * 60 * 1000 });
        expect([cache.matchLineups[7], ops.lineups[7], liveAlerts[7]]).toEqual([undefined, undefined, undefined]);
    });

    it('leaves a match alone whose kickoff did not change', async () => {
        const database = createDatabase(storedMatch());
        const before = structuredClone(database.data);
        expect(await resetMovedMatches({ matches: [{ id: 7, startTimestamp: OLD / 1000 }], database, now: OLD - HOUR })).toBe(0);
        expect(database.data).toEqual(before);
    });
});

describe('a match whose end was missed live', () => {
    const board = (completed) => ({ events: [{
        id: '1', date: new Date(OLD).toISOString(), status: { period: 2, type: { state: 'post', completed } },
        competitions: [{ competitors: [
            { homeAway: 'home', score: '2', team: { id: '436', displayName: 'Fenerbahce' } },
            { homeAway: 'away', score: '1', team: { id: '132335', displayName: 'Amed SFK' } }
        ] }]
    }] });
    const run = async (completed, now) => {
        const database = createDatabase(storedMatch());
        const scored = await scoreMissedEspnPredictions({
            database, now, fetchImpl: async (url) => Response.json(url.includes('scoreboard') ? board(completed) : {})
        });
        return { scored, result: database.data.predictions.matches[7].result };
    };

    it('is scored the next morning', async () => {
        expect(await run(true, OLD + 11 * HOUR)).toMatchObject({ scored: 1, result: { fenerbahce: 2, opponent: 1, exact: 1 } });
    });

    it('is not scored while it may still be live, or when it was not played', async () => {
        expect((await run(true, OLD + 4 * HOUR)).scored).toBe(0);
        expect((await run(false, OLD + 11 * HOUR)).scored).toBe(0);
    });
});
