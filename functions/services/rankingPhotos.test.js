import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshRankingPhotos } = await import('./rankingPhotos.js');

const NOW = Date.UTC(2026, 11, 30, 3);
const DAY = 24 * 60 * 60 * 1000;
const quota = (remaining) => ({ remaining, resetSeconds: 0, updatedAt: NOW });
const leader = (id, displayName, teamId, teamName) => ({ value: 5, athlete: { id, displayName, team: { id: teamId, displayName: teamName } } });
const statistics = { stats: [{ name: 'goalsLeaders', leaders: [
    leader('10', 'Mohamed Salah', '997', 'Trabzonspor'),
    leader('11', 'Dusan Vlahovic', '1895', 'Besiktas'),
    leader('12', 'Mason Greenwood', '436', 'Fenerbahce'),
    leader('13', 'Orkun Kökçü', '1895', 'Besiktas')
] }] };
const events = [{ homeTeam: { id: 3050, name: 'Beşiktaş JK' }, awayTeam: { id: 3052, name: 'Fenerbahçe' } }];
const wikidata = (rows) => async () => new Response(JSON.stringify({ results: { bindings: rows.map(([espn, sofascore]) => ({ espn: { value: espn }, sofascore: { value: sofascore } })) } }));

const createDatabase = () => {
    const store = {};
    return { store, ref: (path) => ({ once: async () => ({ val: () => structuredClone(store[path] ?? null) }), set: async (value) => { store[path] = structuredClone(value); } }) };
};

describe('refreshRankingPhotos', () => {
    let database;
    let loadSquad;
    let storePhoto;
    const run = (options = {}) => refreshRankingPhotos({
        seasonStartYear: 2026, events, database, loadSquad, storePhoto, delayMs: 0, now: NOW,
        fetchJson: async () => statistics, fetchImpl: wikidata([['10', '159665']]), readQuota: () => quota(400), ...options
    });
    const photos = () => database.store['cache/rankingPhotos'];

    beforeEach(() => {
        database = createDatabase();
        loadSquad = vi.fn(async () => [{ id: 1, name: 'Dušan Vlahović' }, { id: 2, name: 'Orkun Kökçü' }]);
        storePhoto = vi.fn(async (type, id, { canFetch }) => canFetch());
    });

    it('uses Wikidata first and one squad request for the rest of a club', async () => {
        expect(await run()).toEqual({ players: 3, stored: 3 });
        expect(loadSquad.mock.calls).toEqual([['3050']]);
        expect(photos()).toEqual({ 10: '159665', 11: '1', 13: '2' });
    });

    it('asks for nothing twice', async () => {
        await run();
        const fetchImpl = vi.fn();
        await run({ fetchImpl, now: NOW + DAY });
        expect(fetchImpl).not.toHaveBeenCalled();
        expect(loadSquad).toHaveBeenCalledTimes(1);
        expect(storePhoto).toHaveBeenCalledTimes(3);
    });

    it('waits for spare quota and goes on the next day', async () => {
        expect(await run({ readQuota: () => quota(60) })).toEqual({ players: 3, stored: 0 });
        expect(loadSquad).not.toHaveBeenCalled();
        expect(await run({ now: NOW + DAY })).toEqual({ players: 3, stored: 3 });
    });

    it('leaves unclear players without a photo', async () => {
        loadSquad.mockResolvedValue([{ id: 1, name: 'Dušan Vlahović' }, { id: 5, name: 'Dusan Vlahovic' }]);
        await run({ fetchImpl: wikidata([['10', '1'], ['10', '2']]) });
        expect(photos()).toEqual({});
    });

    it('asks a failing club once and keeps the photos when the rankings are down', async () => {
        await run();
        expect(await run({ fetchJson: async () => { throw new Error('down'); } })).toBeNull();
        expect(Object.keys(photos())).toHaveLength(3);

        database = createDatabase();
        loadSquad.mockReset().mockRejectedValue(new Error('gone'));
        expect(await run()).toEqual({ players: 3, stored: 1 });
        await run({ now: NOW + DAY });
        expect(loadSquad).toHaveBeenCalledTimes(1);
    });
});
