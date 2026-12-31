import { expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { OPPONENTS_PATH, OPPONENT_MATCHES_ROOT, refreshOpponentRecords } = await import('./opponentRecords.js');

const NOW = Date.UTC(2017, 5, 1);
const match = (id, date, isHome, fenerbahceScore, opponentScore, opponentName = 'Konyaspor') => ({
    id, date: `${date}T17:00Z`, league: 'tur.1', opponentId: '7648', opponentName, isHome, fenerbahceScore, opponentScore
});
const RESULTS = [
    match('1', '2016-09-01', true, 1, 0, 'Eski Ad'),
    match('2', '2017-02-01', false, 0, 0),
    match('3', '2017-05-31', true, 0, 2)
];
const goal = (team, player) => ({ scoringPlay: true, team: { id: team }, clock: { displayValue: "5'" }, participants: [{ athlete: { displayName: player } }] });

const makeWorld = (details) => {
    const store = { matches: {}, clubs: null };
    const fetchJson = vi.fn(async (path) => {
        const id = path.split('event=')[1];
        // The running season's list; the matches themselves are stored already.
        if (!id) return { events: [] };
        if (!details[id]) throw new Error('down');
        return { header: { competitions: [{ details: details[id] }] } };
    });
    const database = { ref: (path) => ({
        once: async () => ({ val: () => {
            if (path === 'cache/fenerbahceResults') return { 2016: { matches: RESULTS } };
            return path === OPPONENT_MATCHES_ROOT ? structuredClone(store.matches) : null;
        } }),
        set: async (value) => { if (path === OPPONENTS_PATH) store.clubs = value.clubs; },
        update: async (updates) => {
            for (const [key, value] of Object.entries(updates)) {
                const [club, id] = key.split('/');
                (store.matches[club] ??= {})[id] = value;
            }
        }
    }) };
    return { store, fetchJson, run: () => refreshOpponentRecords({ seasonStartYear: 2017, database, fetchJson, now: NOW }) };
};
const summariesOf = (fetchJson) => fetchJson.mock.calls.map(([path]) => path.split('event=')[1]).filter(Boolean).sort();

it('counts home and away apart under the newest name and keeps the scorers', async () => {
    const world = makeWorld({ 1: [goal('436', 'Talisca')], 3: [goal('7648', 'A'), goal('7648', 'B')] });
    expect(await world.run()).toEqual({ clubs: 1, withoutScorers: 0 });
    expect(world.store.clubs).toEqual([{
        id: '7648', name: 'Konyaspor', home: { won: 1, drawn: 0, lost: 1 }, away: { won: 0, drawn: 1, lost: 0 }
    }]);
    expect(world.store.matches['7648']['1'].goals).toMatchObject([{ player: 'Talisca', team: '436' }]);
    // A goalless match has nothing to ask for.
    expect(summariesOf(world.fetchJson)).toEqual(['1', '3']);

    world.fetchJson.mockClear();
    await world.run();
    expect(summariesOf(world.fetchJson)).toEqual([]);
});

it('keeps a match without its scorers and asks again only while that can help', async () => {
    // The old match lacks its goal for good, the new one may still get it, and one request fails.
    const world = makeWorld({ 1: [], 3: [goal('7648', 'A')] });
    expect((await world.run()).withoutScorers).toBe(1);
    expect(world.store.matches['7648']['1']).toEqual({ ...RESULTS[0], goalsChecked: true });
    expect(world.store.matches['7648']['3']).toEqual(RESULTS[2]);

    world.fetchJson.mockClear();
    await world.run();
    expect(summariesOf(world.fetchJson)).toEqual(['3']);
});
