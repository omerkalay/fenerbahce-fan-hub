import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshLeaguePhotos } = await import('./leaguePhotos.js');

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 30, 3);
const quota = (remaining, days = 0) => ({ remaining, resetSeconds: days * DAY / 1000, updatedAt: NOW });
const cupMatch = (days, id = 5, type = 'notstarted') => ({
    id, startTimestamp: (NOW + days * DAY) / 1000, status: { type }, tournament: { uniqueTournament: { id: 505 } }
});
const squadOf = (...ids) => ids.map((id) => ({ id: String(id), name: `P${id}` }));

describe('refreshLeaguePhotos', () => {
    let store;
    let storePhoto;
    let remaining;
    const database = { ref: (path) => ({
        once: async () => ({ val: () => structuredClone(store[path] ?? null) }),
        update: async (value) => { store[path] = { ...store[path], ...structuredClone(value) }; }
    }) };
    const run = (options = {}) => refreshLeaguePhotos({
        database, storePhoto, readQuota: () => quota(remaining), delayMs: 0, now: NOW, ...options
    });
    const asked = () => storePhoto.mock.calls.map(([, id]) => id);

    beforeEach(() => {
        remaining = 400;
        store = {
            'cache/squadValues/leagueTeamIds': ['436', '1', '2'],
            'cache/squadValues/clubs': {
                1: { total: 5, players: squadOf(11) },
                2: { total: 9, players: squadOf(21, 22) },
                436: { total: 99, players: squadOf(41) },
                77: { total: 50, players: squadOf(71) }
            },
            rankingPhotos: {
                players: { 900: { imageId: '22' } },
                stored: { 22: true },
                teams: { 1: { squad: squadOf(12, 11) }, 2: { squad: squadOf(21, 22, 23) }, 77: { squad: squadOf(71) } }
            }
        };
        storePhoto = vi.fn(async (type, id, { canFetch }) => {
            if (!canFetch()) return false;
            remaining -= 1;
            return id !== '23';
        });
    });

    it('takes the best known players of every other league club first and nothing twice', async () => {
        expect(await run()).toEqual({ players: 5, stored: 4, missing: 1, quotaLeft: 396 });
        expect(asked()).toEqual(['21', '11', '23', '12']);
        expect(store.rankingPhotos.stored).toEqual({ 11: true, 12: true, 21: true, 22: true });
        expect(store.rankingPhotos.players).toBeDefined();
        await run({ now: NOW + DAY });
        expect(storePhoto).toHaveBeenCalledTimes(4);
        await run({ now: NOW + 61 * DAY });
        expect(asked().slice(4)).toEqual(['23']);
    });

    it('follows new signings and promoted clubs without asking for a known face again', async () => {
        await run();
        store['cache/squadValues/leagueTeamIds'] = ['436', '1', '77'];
        store.rankingPhotos.teams[1].squad = squadOf(12, 21, 13);
        await run({ now: NOW + DAY });
        expect(asked().slice(4)).toEqual(['71', '13']);
    });

    it('stops at the reserve and goes on the next day', async () => {
        remaining = 62;
        await run();
        expect(asked()).toEqual(['21', '11']);
        expect(store.rankingPhotos.missing).toEqual({});
        remaining = 400;
        await run({ now: NOW + DAY });
        expect(asked()).toEqual(['21', '11', '23', '12']);
    });

    it('keeps requests for cup matches before the renewal', async () => {
        const options = { readQuota: () => quota(400, 20) };
        await run({ ...options, matches: [cupMatch(6), cupMatch(6), cupMatch(14, 6)] });
        expect(storePhoto).not.toHaveBeenCalled();
        await run({ ...options, matches: [cupMatch(6), cupMatch(-8, 7, 'finished'), cupMatch(25, 8)] });
        expect(storePhoto).toHaveBeenCalled();
    });

    it('gives up for the day during an outage and marks nobody who was not answered', async () => {
        store.rankingPhotos.teams[1].squad = squadOf(...Array.from({ length: 30 }, (_, index) => 100 + index));
        storePhoto.mockRejectedValue(new Error('down'));
        await run();
        expect(storePhoto).toHaveBeenCalledTimes(8);
        expect(store.rankingPhotos.missing).toEqual({});
    });

    it('waits for known squads and a known quota', async () => {
        expect(await run({ readQuota: () => null })).toMatchObject({ stored: 1 });
        expect(storePhoto).not.toHaveBeenCalled();
        store['cache/squadValues/leagueTeamIds'] = null;
        expect(await run()).toBeNull();
    });
});
