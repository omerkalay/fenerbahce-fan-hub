import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshCountryPoints } = await import('./countryPoints.js');

const makeDatabase = (store = {}) => ({
    store,
    ref: (path) => ({
        once: async () => ({ val: () => store[path] ?? null }),
        set: async (value) => { store[path] = value; }
    })
});

describe('refreshCountryPoints', () => {
    it('keeps the last ranking when one competition cannot be read', async () => {
        const database = makeDatabase({ 'cache/countryPoints': 'old' });
        const fetchImpl = async (url) => (url.includes('conf_qual')
            ? { ok: false, status: 500 }
            : { ok: true, json: async () => ({ events: [] }) });
        await expect(refreshCountryPoints({ seasonStartYear: 2026, database, fetchImpl })).rejects.toThrow();
        expect(database.store['cache/countryPoints']).toBe('old');
    });

    it('stores the ranking and keeps it when a later answer has fewer matches', async () => {
        const database = makeDatabase();
        const event = {
            id: '5', season: { year: 2026, slug: 'league-phase' }, status: { type: { completed: true } },
            competitions: [{ venue: { address: { country: 'Türkiye' } }, competitors: [
                { homeAway: 'home', score: '3', team: { id: '436', displayName: 'Fenerbahce' } },
                { homeAway: 'away', score: '2', team: { id: '364', displayName: 'Liverpool' } }
            ] }]
        };
        const fetchImpl = async (url) => ({
            ok: true, json: async () => ({ events: url.includes('/uefa.champions/') && url.includes('dates=2026') ? [event] : [] })
        });
        const points = await refreshCountryPoints({ seasonStartYear: 2026, database, fetchImpl, now: 7 });
        expect(points.clubs).toEqual([{ id: '436', name: 'Fenerbahce', points: 2 + 6 + 6 + 1.5, played: 1 }]);
        expect(database.store['countryPointSeasons/2026'].tur).toBe(15.5);
        expect(points.ranking.find((row) => row.code === 'tur').total).toBe(60.675);

        const emptyAnswer = async () => ({ ok: true, json: async () => ({ events: [] }) });
        expect(await refreshCountryPoints({ seasonStartYear: 2026, database, fetchImpl: emptyAnswer })).toBeNull();
        database.store['cache/countryPoints'] = { ...points, playedCount: 2 };
        await expect(refreshCountryPoints({ seasonStartYear: 2026, database, fetchImpl })).rejects.toThrow('1 played matches');
        expect(database.store['cache/countryPoints'].playedCount).toBe(2);
    });
});
