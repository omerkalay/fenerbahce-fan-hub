import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { refreshRankPredictions, saveRankPrediction } = await import('./rankPredictions.js');
const { RANK_ROUNDS, getRankRoundWindow } = await import('../utils/rankPredictions.js');

const createDatabase = (initial = {}) => {
    const data = JSON.parse(JSON.stringify(initial));
    const getPath = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        if (value === null) delete parent[last];
        else parent[last] = JSON.parse(JSON.stringify(value));
    };
    const makeRef = (path = '') => ({
        child: (child) => makeRef(`${path}/${child}`),
        once: async () => ({ val: () => getPath(path) ?? null }),
        set: async (value) => setPath(path, value),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => setPath(path ? `${path}/${key}` : key, value)),
        transaction: async (update) => {
            const next = update(getPath(path) ?? null);
            if (next === undefined) return { committed: false, snapshot: { val: () => getPath(path) } };
            setPath(path, next);
            return { committed: true, snapshot: { val: () => getPath(path) } };
        }
    });
    return { data, ref: makeRef };
};

const at = (iso) => new Date(iso).getTime();
const standings = (count) => Array.from({ length: count }, () => ({ rank: 1 }));
const tableResponse = ({ rank, teams = 18, played = 2 * (teams - 1) }) => vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
        children: [{
            standings: {
                entries: Array.from({ length: teams }, (_, index) => ({
                    team: { id: index + 1 === rank ? '436' : String(9000 + index), displayName: `Team ${index}` },
                    stats: [{ name: 'rank', value: index + 1 }, { name: 'gamesPlayed', value: played }]
                }))
            }
        }]
    })
});

describe('saveRankPrediction', () => {
    it('opens on fixed Istanbul days for two weeks, every season', async () => {
        const database = createDatabase({ cache: { dataSnapshots: { 2026: { standings: { data: { rows: standings(18) } } } } } });
        const save = (iso, rank = 2) => saveRankPrediction({ uid: 'fan', name: 'Fan', rank, database, now: at(iso) });

        expect((await save('2027-02-14T23:59:00+03:00')).status).toBe(409);
        expect((await save('2027-02-15T00:00:00+03:00')).status).toBe(200);
        expect((await save('2027-02-28T23:59:00+03:00', 1)).status).toBe(200);
        expect((await save('2027-03-01T00:00:00+03:00')).status).toBe(409);
        expect(database.data.predictions.rank[2026].rounds.winter).toMatchObject({ count: 1, entries: { fan: { rank: 1 } } });

        expect((await save('2031-09-20T00:00:00+03:00')).status).toBe(200);
        expect((await save('2031-10-04T00:00:00+03:00')).status).toBe(409);
        expect(database.data.predictions.rank[2031].rounds.summer.count).toBe(1);
    });

    it('accepts only places that exist in the current table', async () => {
        const database = createDatabase({ cache: { dataSnapshots: { 2026: { standings: { data: { rows: standings(20) } } } } } });
        const save = (rank) => saveRankPrediction({ uid: 'fan', rank, database, now: at('2027-02-20T12:00:00Z') });
        expect((await save(20)).status).toBe(200);
        for (const rank of [0, 21, 1.5, '3', undefined]) expect((await save(rank)).status).toBe(400);
    });

    it('keeps both rounds after every known regular window closed', () => {
        const [summer, winter] = RANK_ROUNDS;
        expect(getRankRoundWindow(2023, summer).opensAt).toBeGreaterThan(at('2023-09-15T23:59:00+03:00'));
        expect(getRankRoundWindow(2024, winter).opensAt).toBeGreaterThan(at('2025-02-11T23:59:00+03:00'));
    });
});

describe('refreshRankPredictions', () => {
    const seeded = () => createDatabase({
        predictions: {
            rank: {
                2026: {
                    rounds: {
                        summer: { count: 2, entries: { a: { rank: 1, name: 'A' }, b: { rank: 2, name: 'B' } } },
                        winter: { count: 2, entries: { a: { rank: 2, name: 'A' }, c: { rank: 5, name: 'C' } } }
                    }
                }
            }
        }
    });

    it('publishes totals after a round closes without exposing names', async () => {
        const database = seeded();
        const fetchImpl = vi.fn();
        expect(await refreshRankPredictions({ database, fetchImpl, now: at('2027-02-20T03:00:00Z') })).toEqual({ published: 1, scored: 0 });
        expect(database.data.predictions.rank[2026].rounds.summer.distribution).toEqual({ total: 2, picks: { 1: 1, 2: 1 } });
        expect(database.data.predictions.rank[2026].rounds.winter.distribution).toBeUndefined();
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('scores both rounds once, when every team has finished', async () => {
        const database = seeded();
        const now = at('2027-05-24T03:00:00Z');
        expect((await refreshRankPredictions({ database, fetchImpl: tableResponse({ rank: 2, played: 33 }), now })).scored).toBe(0);
        expect((await refreshRankPredictions({ database, fetchImpl: tableResponse({ rank: 2 }), now })).scored).toBe(1);

        const { rank, rankLeaderboard, rankHistory } = database.data.predictions;
        expect(rankLeaderboard[2026]).toMatchObject({ a: { name: 'A', points: 18 }, b: { points: 20 }, c: { points: 0 } });
        expect(rank[2026].result).toMatchObject({ rank: 2, teamCount: 18, predictions: 4, exact: 2 });
        expect(rankHistory.a['2026-winter']).toMatchObject({ rank: 2, actualRank: 2, points: 10 });

        const fetchImpl = tableResponse({ rank: 1 });
        expect((await refreshRankPredictions({ database, fetchImpl, now: now + 86_400_000 })).scored).toBe(0);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('still scores an irregular season in August, and survives a failed table request', async () => {
        const database = seeded();
        const failing = vi.fn().mockResolvedValue({ ok: false, status: 503 });
        expect((await refreshRankPredictions({ database, fetchImpl: failing, now: at('2027-06-01T03:00:00Z') })).scored).toBe(0);
        const irregular = tableResponse({ rank: 1, played: 33 });
        expect((await refreshRankPredictions({ database, fetchImpl: irregular, now: at('2027-07-31T03:00:00Z') })).scored).toBe(0);
        expect((await refreshRankPredictions({ database, fetchImpl: irregular, now: at('2027-08-01T03:00:00Z') })).scored).toBe(1);
        expect(database.data.predictions.rankLeaderboard[2026].a.points).toBe(24);
    });
});
