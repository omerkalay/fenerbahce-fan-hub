import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { listPlayersWithPhoto, refreshOpponentPlayers } = await import('./opponentPlayers.js');
const { hasSpareQuota } = await import('../utils/requestQuota.js');

const DAY = 24 * 60 * 60;
const NOW = Date.UTC(2027, 0, 3, 3);
const quota = (remaining, days = 0) => ({ remaining, resetSeconds: days * DAY, updatedAt: NOW });
const matchIn = (days, id = 17) => ({
    id,
    startTimestamp: NOW / 1000 + days * DAY,
    homeTeam: { id: 3051, name: 'Trabzonspor' },
    awayTeam: { id: 3052, name: 'Fenerbahçe' }
});

const createDatabase = () => {
    const root = {};
    const at = (path) => {
        const keys = path.split('/');
        return {
            once: async () => ({ val: () => structuredClone(keys.reduce((node, key) => node?.[key], root) ?? null) }),
            set: async (value) => {
                const parent = keys.slice(0, -1).reduce((node, key) => (node[key] ??= {}), root);
                parent[keys.at(-1)] = structuredClone(value);
            },
            child: (key) => at(`${path}/${key}`)
        };
    };
    return { ref: at, root };
};

describe('hasSpareQuota', () => {
    it('leaves the fixture its requests until the quota renews', () => {
        expect(hasSpareQuota(quota(500, 30), NOW)).toBe(true);
        expect(hasSpareQuota(quota(240, 30), NOW)).toBe(false);
        expect(hasSpareQuota(quota(73, 2), NOW)).toBe(true);
        expect(hasSpareQuota(quota(72, 2), NOW)).toBe(false);
    });

    it('keeps the live score of every cup match before the renewal paid for', () => {
        const cup = (days, id) => ({ id, startTimestamp: NOW / 1000 + days * 86400, tournament: { uniqueTournament: { id: 505 } } });
        const own = { fixed: 20, perDay: 12 };
        const isSpare = (remaining, matches) => hasSpareQuota({ remaining, resetSeconds: 86400, updatedAt: NOW }, NOW, own, matches);
        expect(isSpare(40, [])).toBe(true);
        expect(isSpare(40, [cup(0.7, 1)])).toBe(false);
        expect(isSpare(167, [cup(0.7, 1)])).toBe(true);
        expect(isSpare(167, [cup(0.7, 1), cup(0.8, 2)])).toBe(false);
        expect(isSpare(40, [cup(3, 1)])).toBe(true);
    });

    it('waits when RapidAPI did not state the quota', () => {
        expect(hasSpareQuota(null, NOW)).toBe(false);
        expect(hasSpareQuota({ remaining: 400, resetSeconds: null }, NOW)).toBe(false);
    });
});

describe('refreshOpponentPlayers', () => {
    let database;
    let loadSquad;
    let storePhoto;
    const run = (options = {}) => refreshOpponentPlayers({
        nextMatch: matchIn(2), espnTeamId: '997', database, loadSquad, storePhoto,
        readQuota: () => quota(400), delayMs: 0, now: NOW, ...options
    });

    beforeEach(() => {
        database = createDatabase();
        loadSquad = vi.fn(async () => [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]);
        storePhoto = vi.fn(async (type, id, { canFetch }) => id !== 2 && canFetch());
    });

    it('stays idle until the last days before the match and without an ESPN team', async () => {
        expect(await run({ nextMatch: matchIn(5) })).toBeNull();
        expect(await run({ nextMatch: matchIn(-1) })).toBeNull();
        expect(await run({ espnTeamId: null })).toBeNull();
        expect(loadSquad).not.toHaveBeenCalled();
    });

    it('asks for the squad once per match and for each photo until it is stored', async () => {
        expect(await run()).toEqual({ players: 2, stored: 1 });
        expect(loadSquad).toHaveBeenCalledWith(3051);
        await run();
        expect(loadSquad).toHaveBeenCalledTimes(1);
        expect(storePhoto.mock.calls.map(([, id]) => id)).toEqual([1, 2, 2]);
        expect(await listPlayersWithPhoto('997', database)).toEqual([{ id: 1, name: 'A' }]);
    });

    it('lists stored photos of the current squad too, each player once', async () => {
        await run();
        await database.ref('rankingPhotos/teams').set({ 997: { squad: [{ id: '1', name: 'A' }, { id: '8', name: 'H' }, { id: '9', name: 'I' }] } });
        await database.ref('rankingPhotos/stored').set({ 1: true, 8: true });
        expect((await listPlayersWithPhoto('997', database)).map(({ name }) => name)).toEqual(['A', 'H']);
        expect(await listPlayersWithPhoto('998', database)).toEqual([]);
    });

    it('hands on a squad it asked for', async () => {
        const onSquad = vi.fn();
        await run({ onSquad });
        await run({ onSquad });
        expect(onSquad.mock.calls).toEqual([[{ teamId: '997', teamName: 'Trabzonspor', squad: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }] }]]);
    });

    it('keeps the photos of players who left the club', async () => {
        await run();
        loadSquad.mockResolvedValue([{ id: 3, name: 'C' }]);
        await run({ nextMatch: matchIn(3, 18) });
        expect((await listPlayersWithPhoto('997', database)).map((player) => player.name)).toEqual(['A', 'C']);
        expect(Object.keys(database.root.opponentPlayers['997'].players)).toEqual(['1', '3']);
    });

    it('asks for the last eleven first, whatever the spelling', async () => {
        loadSquad.mockResolvedValue([{ id: 1, name: 'Okay Yokuşlu' }, { id: 2, name: 'Batista Mendy' }, { id: 3, name: 'Aral Şimşir' }, { id: 4, name: 'Chibuike Nwaiwu' }]);
        await run({ starterNames: ['Chibuike Nwaiwu', 'Aral Simsir', 'Ali Habesoglu'] });
        expect(storePhoto.mock.calls.map(([, id]) => id)).toEqual([4, 3, 1, 2]);
    });

    it('makes no request without spare quota', async () => {
        expect(await run({ readQuota: () => quota(60) })).toBeNull();
        expect(loadSquad).not.toHaveBeenCalled();
    });

    it('stops at the reserve and continues the next day', async () => {
        let remaining = 62;
        loadSquad.mockResolvedValue([1, 3, 4].map((id) => ({ id, name: String(id) })));
        storePhoto.mockImplementation(async (type, id, { canFetch }) => canFetch() && Boolean(remaining--));
        expect(await run({ readQuota: () => quota(remaining) })).toEqual({ players: 3, stored: 2 });
        expect(remaining).toBe(60);
        expect(await run()).toEqual({ players: 3, stored: 3 });
    });
});
