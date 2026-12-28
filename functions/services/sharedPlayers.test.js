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
        const rosters = {
            'tur.1/teams/7/roster': { athletes: [{ id: '1', displayName: 'Player C' }, { id: '2', displayName: 'New Transfer' }, { id: '3', displayName: 'Never Ours' }] },
            'tur.1/teams/436/roster': { athletes: [{ id: '4', displayName: 'Once Theirs' }] }
        };
        const clubs = { 1: ['436', '7'], 2: ['7', '436'], 3: ['7'], 4: ['436', '7'] };
        const fetchAthlete = async (path) => ({ filters: [{ name: 'league' }, { name: 'team', options: clubs[path.split('/')[1]].map((value) => ({ value })) }] });
        const list = async (fetchJson) => {
            const database = makeDatabase(base);
            await refreshSharedPlayers({ analysis: withLeague, database, fetchJson, fetchAthlete, now: 50 });
            return database.store['cache/opponentAnalysis/sharedPlayers'].filter((player) => player.playsFor).map((player) => player.name);
        };
        expect(await list(async (path) => rosters[path])).toEqual(['Player C', 'Once Theirs', 'New Transfer']);
        expect(await list(async () => { throw new Error('down'); })).toEqual([]);
    });
});
