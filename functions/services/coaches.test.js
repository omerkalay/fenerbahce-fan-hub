import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildCoaches, mergeSpells, parseSpells, refreshCoaches } = await import('./coaches.js');

const NOW = Date.UTC(2027, 7, 20);
const known = [{ name: 'A', start: '2026-07-01', end: '2026-10-28' }, { name: 'B', start: '2026-11-06', end: null }];
const match = (date, fenerbahceScore, opponentScore) => ({ id: date, date: `${date}T17:00Z`, league: 'tur.1', isHome: true, opponentId: '1', opponentName: 'Rakip', fenerbahceScore, opponentScore });

describe('mergeSpells', () => {
    it('adds a new coach once and ends the spell before', () => {
        expect(mergeSpells(known, [
            { name: 'B', start: '2026-11-03', end: null },
            { name: 'C', start: '2027-06-10', end: null },
            { name: 'C', start: '2027-06-12', end: null }
        ], NOW)).toEqual([
            known[0],
            { name: 'B', start: '2026-11-06', end: '2027-06-09' },
            { name: 'C', start: '2027-06-10', end: null }
        ]);
    });

    it('leaves the checked coaches alone and waits for a start still ahead', () => {
        expect(mergeSpells(known, [
            { name: 'A', start: '2026-06-01', end: '2026-10-01' },
            { name: 'D', start: '2026-10-28', end: '2026-11-05' },
            { name: 'C', start: '2027-09-01', end: null }
        ], NOW)).toEqual(known);
    });

    it('ends the running spell when the coach has left', () => {
        expect(mergeSpells(known, [{ name: 'B', start: '2026-11-05', end: '2027-05-20' }], NOW)[1].end).toBe('2027-05-20');
    });
});

it('reads only dates that are exact to the day', () => {
    const value = (text) => ({ value: text });
    const row = (precision) => ({ name: value('C'), start: value('2027-06-10T00:00:00Z'), startPrecision: value(precision) });
    expect(parseSpells([row('11'), row('9')])).toEqual([{ name: 'C', start: '2027-06-10', end: null }]);
});

it('counts the matches of each coach, the newest first', () => {
    const coaches = buildCoaches(known, [match('2026-08-01', 2, 0), match('2026-08-08', 1, 1), match('2026-10-31', 0, 1), match('2026-11-08', 5, 0)]);
    expect(coaches.map(({ name, wins, draws, losses }) => [name, wins, draws, losses])).toEqual([['B', 1, 0, 0], ['A', 1, 1, 0]]);
    expect(coaches[1].matches[0].id).toBe('2026-08-08');
});

it('keeps the coaches learned earlier when Wikidata is down', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = {
        'cache/fenerbahceResults': { 2026: { matches: [match('2026-11-08', 5, 0), match('2026-11-21', 2, 2), match('2027-07-25', 1, 0)] } },
        'cache/coaches/listed': [{ name: 'Yeni Hoca', start: '2027-06-10' }]
    };
    for (let season = 2016; season < 2026; season += 1) store['cache/fenerbahceResults'][season] = { matches: [] };
    const set = vi.fn();
    const database = { ref: (path) => ({ once: async () => ({ val: () => store[path] ?? null }), set }) };
    const coaches = await refreshCoaches({
        seasonStartYear: 2026, database, now: NOW, fetchJson: async () => ({}), fetchImpl: async () => ({ ok: false, status: 429 })
    });
    expect(coaches.map(({ name }) => name)).toEqual(['Yeni Hoca', 'Emre Belözoğlu']);
    expect(set.mock.lastCall[0].listed).toEqual(store['cache/coaches/listed']);
    vi.restoreAllMocks();
});
