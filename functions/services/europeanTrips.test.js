import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { lookUpCity, refreshEuropeanTrips } = await import('./europeanTrips.js');
const { loadResults } = await import('./pastMeetings.js');

const side = (id, homeAway, score) => ({ homeAway, team: { id, displayName: `Club ${id}` }, score: { displayValue: String(score) } });
const event = (id, date, { city, home = '9', away = '436', completed = true } = {}) => ({
    id, date, competitions: [{
        status: { type: { completed } }, venue: city ? { address: { city } } : undefined,
        competitors: [side(home, 'home', 0), side(away, 'away', 1)]
    }]
});
const createDatabase = () => {
    const store = {};
    const keys = (path) => path.split('/');
    return {
        store,
        ref: (path) => ({
            once: async () => ({ val: () => keys(path).reduce((value, key) => value?.[key], store) ?? null }),
            set: async (value) => {
                const parts = keys(path);
                parts.slice(0, -1).reduce((node, key) => (node[key] ??= {}), store)[parts.at(-1)] = value;
            }
        })
    };
};
const wikidata = (...rows) => async () => ({
    ok: true,
    json: async () => ({ results: { bindings: rows.map(([lon, lat, name]) => ({ place: { value: `Point(${lon} ${lat})` }, name: name && { value: name } })) } })
});

describe('refreshEuropeanTrips', () => {
    const events = {
        2025: [event('1', '2025-10-01T17:00Z', { city: 'Linz' }), event('2', '2025-11-01T17:00Z', { city: 'Istanbul', home: '436', away: '9' })],
        2026: [
            event('3', '2026-10-01T17:00Z', { city: 'Linz' }), event('4', '2026-11-01T17:00Z', { city: 'Sofia' }),
            event('5', '2026-08-01T17:00Z', { home: '8180' }), event('6', '2027-03-01T17:00Z', { city: 'Graz', completed: false })
        ]
    };
    const fetchJson = async (path) => ({ events: path.startsWith('uefa.champions/') ? events[path.split('season=')[1]] || [] : [] });

    it('groups finished away matches by city, the last trip first', async () => {
        const database = createDatabase();
        const cities = await refreshEuropeanTrips({ seasonStartYear: 2026, database, fetchJson, fetchImpl: wikidata([23.32, 42.7, 'Sofya']), now: 5 });
        expect(cities.map(({ name, matches }) => [name, matches.map(({ id }) => id)])).toEqual([['Sofya', ['4']], ['Linz', ['3', '1']], ['Zabrze', ['5']]]);
        expect(database.store.cache.europeanTrips).toMatchObject({ sinceYear: 2016, updatedAt: 5 });
    });

    it('reads finished seasons and looks up a new city only once', async () => {
        const database = createDatabase();
        await refreshEuropeanTrips({ seasonStartYear: 2026, database, fetchJson, fetchImpl: wikidata([23.32, 42.7, 'Sofya']) });
        const read = vi.fn(fetchJson);
        const search = vi.fn();
        const cities = await refreshEuropeanTrips({ seasonStartYear: 2026, database, fetchJson: read, fetchImpl: search });
        expect(cities).toHaveLength(3);
        expect(read.mock.calls.every(([path]) => path.endsWith('season=2026'))).toBe(true);
        expect(search).not.toHaveBeenCalled();
    });

    it('leaves a city off the map when it cannot be found, and keeps the old data when ESPN fails', async () => {
        const database = createDatabase();
        const search = async () => { throw new Error('down'); };
        expect((await refreshEuropeanTrips({ seasonStartYear: 2026, database, fetchJson, fetchImpl: search })).map(({ name }) => name)).toEqual(['Linz', 'Zabrze']);
        const kept = database.store.cache.europeanTrips;
        await expect(refreshEuropeanTrips({ seasonStartYear: 2026, database, fetchJson: search })).rejects.toThrow('down');
        expect(database.store.cache.europeanTrips).toBe(kept);
    });

    it('does not keep a season whose answer had no match list', async () => {
        const database = createDatabase();
        const broken = async (path) => (path.startsWith('uefa.europa/') && path.endsWith('2017') ? {} : fetchJson(path));
        await expect(refreshEuropeanTrips({ seasonStartYear: 2026, database, fetchJson: broken })).rejects.toThrow('2017');
        expect(Object.keys(database.store.europeanTrips.seasons)).toEqual(['2016']);
        await expect(loadResults({ currentSeason: 2026, database, fetchJson: async () => ({}) })).rejects.toThrow('no match list');
        expect(database.store.cache?.fenerbahceResults).toBeUndefined();
    });
});

it('skips a namesake overseas', async () => {
    expect(await lookUpCity('Valencia', wikidata([-68, 10.18], [-0.37, 39.47, 'Valensiya']))).toEqual({ name: 'Valensiya', lat: 39.47, lon: -0.37 });
    expect(await lookUpCity('Nowhere', wikidata([-68, 10.18]))).toBeNull();
});
