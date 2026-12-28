import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { pickLeaguePlayers, refreshSquadValues, saveSquadValue, summarizeSquad } = await import('./squadValues.js');

const NOW = Date.UTC(2026, 11, 30, 3);
const DAY = 24 * 60 * 60 * 1000;
const quota = (remaining) => ({ remaining, resetSeconds: 0, updatedAt: NOW });
const espnTeams = { sports: [{ leagues: [{ teams: [
    { team: { id: '436', displayName: 'Fenerbahce' } },
    { team: { id: '997', displayName: 'Trabzonspor' } },
    { team: { id: '20729', displayName: 'Eyupspor' } }
] }] }] };

const createDatabase = () => {
    const root = {};
    return {
        root,
        ref: (path) => {
            const keys = path.split('/');
            return {
                once: async () => ({ val: () => structuredClone(keys.reduce((node, key) => node?.[key], root) ?? null) }),
                set: async (value) => {
                    const parent = keys.slice(0, -1).reduce((node, key) => (node[key] ??= {}), root);
                    parent[keys.at(-1)] = structuredClone(value);
                }
            };
        }
    };
};

it('adds up a squad and leaves out players without a value', () => {
    expect(summarizeSquad([{ id: 1, name: 'A', marketValue: 5 }, { id: 2, name: 'B', marketValue: null }, { id: 3, name: 'C', marketValue: 9 }])).toEqual({
        total: 14, players: [{ id: '3', name: 'C', value: 9 }, { id: '1', name: 'A', value: 5 }]
    });
    expect(summarizeSquad([{ id: 2, name: 'B', marketValue: null }])).toBeNull();
});

it('counts a transferred player once', () => {
    const player = { id: '1', name: 'A', value: 5 };
    expect(pickLeaguePlayers([{ updatedAt: 1, players: [player] }, { updatedAt: 2, players: [{ ...player, value: 7 }] }])).toEqual([{ ...player, value: 7, updatedAt: 2 }]);
});

describe('refreshSquadValues', () => {
    let database;
    let loadSquad;
    let searchTeam;
    let storePhoto;
    const run = (options = {}) => refreshSquadValues({
        squad: [{ id: 9, name: 'Own', marketValue: 40 }],
        events: [{ homeTeam: { id: 3051, name: 'Trabzonspor' }, awayTeam: { id: 3052, name: 'Fenerbahçe' } }],
        database, fetchJson: async () => espnTeams, loadSquad, searchTeam, storePhoto,
        readQuota: () => quota(400), delayMs: 0, now: NOW, ...options
    });
    const clubs = () => database.root.cache.squadValues.clubs;

    beforeEach(() => {
        database = createDatabase();
        loadSquad = vi.fn(async (id) => [{ id: Number(id) * 10, name: `P${id}`, marketValue: Number(id) }]);
        searchTeam = vi.fn(async () => '55');
        storePhoto = vi.fn(async (type, id) => id !== '550');
    });

    it('stores every club once a month and shares the squads with the ranking photos', async () => {
        expect(await run()).toEqual({ clubs: 3, known: 3 });
        expect(loadSquad.mock.calls).toEqual([['3051'], ['55']]);
        expect(clubs()['436'].total).toBe(40);
        expect(clubs()['997']).toMatchObject({ name: 'Trabzonspor', total: 3051 });
        expect(database.root.cache.squadValues.leagueTeamIds).toEqual(['436', '997', '20729']);
        expect(database.root.cache.squadValues.photos).toEqual({ 9: true, 30510: true });
        expect(database.root.rankingPhotos.teams['20729']).toEqual({ id: '55', checkedAt: NOW, squad: [{ id: '550', name: 'P55' }] });

        await run({ now: NOW + 29 * DAY });
        expect(loadSquad).toHaveBeenCalledTimes(2);
        await run({ now: NOW + 30 * DAY });
        expect(loadSquad).toHaveBeenCalledTimes(4);
        expect(searchTeam).toHaveBeenCalledTimes(1);
    });

    it('uses a squad that was asked for before the match', async () => {
        await saveSquadValue({ teamId: '997', teamName: 'Trabzonspor', squad: [{ id: 1, name: 'A', marketValue: 8 }], database, now: NOW });
        await run();
        expect(loadSquad.mock.calls).toEqual([['55']]);
        expect(clubs()['997'].total).toBe(8);
    });

    it('keeps the last value when a club fails and tries again after three days', async () => {
        await run();
        loadSquad.mockRejectedValue(new Error('down'));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        await run({ now: NOW + 30 * DAY });
        await run({ now: NOW + 32 * DAY });
        expect(loadSquad).toHaveBeenCalledTimes(4);
        expect(clubs()['997'].total).toBe(3051);
        await run({ now: NOW + 33 * DAY });
        expect(loadSquad).toHaveBeenCalledTimes(6);
    });

    it('asks for nothing without spare quota', async () => {
        expect(await run({ readQuota: () => quota(20) })).toEqual({ clubs: 3, known: 1 });
        expect(loadSquad).not.toHaveBeenCalled();
    });
});
