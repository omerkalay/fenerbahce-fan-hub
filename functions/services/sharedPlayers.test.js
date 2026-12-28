import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshSharedPlayers } = await import('./sharedPlayers.js');

const makeDatabase = (store = {}) => ({
    store,
    ref: (path) => ({
        once: async () => ({ val: () => store[path] ?? null }),
        set: async (value) => { store[path] = value; },
        child: (key) => ({ set: async (value) => { store[path] = { ...store[path], [key]: value }; } })
    })
});

describe('refreshSharedPlayers', () => {
    const analysis = { opponent: { name: 'Konyaspor' } };
    const stored = ['A', 'B', 'C'].map((name) => ({
        name, known: 1, fenerbahce: [[2004, 2006]], clubs: [{ names: ['Konyaspor'], spells: [[2001, 2004]] }]
    }));

    it('uses the stored list until it is due', async () => {
        const database = makeDatabase({ clubPlayers: { nextRefreshAt: 100, players: stored } });
        const fetchImpl = vi.fn();
        expect(await refreshSharedPlayers({ analysis, database, fetchImpl, now: 50 })).toBe(3);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('keeps the old list when Wikidata fails or sends a cut answer', async () => {
        for (const answer of [{ ok: false, status: 429 }, { ok: true, json: async () => ({ results: { bindings: [] } }) }]) {
            const database = makeDatabase({ clubPlayers: { nextRefreshAt: 100, players: stored } });
            expect(await refreshSharedPlayers({ analysis, database, fetchImpl: async () => answer, now: 200 })).toBe(3);
            expect(database.store.clubPlayers.players).toBe(stored);
            expect(database.store.clubPlayers.nextRefreshAt).toBeGreaterThan(200);
        }
    });

    it('does nothing without an opponent', async () => {
        expect(await refreshSharedPlayers({ analysis: null, database: makeDatabase() })).toBe(0);
    });

    it('marks who plays for the opponent today and works without its squad', async () => {
        const base = { clubPlayers: { nextRefreshAt: 100, players: stored.map((player) => ({ ...player, name: `Player ${player.name}`, fenerbahce: [[2020, 2022]], clubs: [{ names: ['Konyaspor'], spells: [[2023, 0]] }] })) } };
        const withLeague = { opponent: { id: '7', name: 'Konyaspor' }, league: 'tur.1' };
        const list = async (fetchJson) => {
            const database = makeDatabase({ ...base, 'cache/formerPlayers': { players: [{ name: 'New Transfer', teamId: '7' }, { name: 'Elsewhere', teamId: '8' }] } });
            await refreshSharedPlayers({ analysis: withLeague, database, fetchJson, now: 50 });
            return database.store['cache/opponentAnalysis/sharedPlayers'].filter((player) => player.playsFor).map((player) => player.name);
        };
        expect(await list(async (path) => (path === 'tur.1/teams/7/roster' ? { athletes: [{ displayName: 'Player C' }] } : null))).toEqual(['Player C', 'New Transfer']);
        expect(await list(async () => { throw new Error('down'); })).toEqual(['New Transfer']);
    });
});
