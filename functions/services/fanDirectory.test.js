import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';
const { loadFanDirectory } = await import('./fanDirectory.js');
const { handleAdminRoute } = await import('../handlers/adminRouter.js');

const NOW = Date.UTC(2026, 11, 29, 12);
const POLL_ID = '550e8400-e29b-41d4-a716-446655440000';
const meta = (opponentName, fenerbahceIsHome, days) => ({ opponentName, fenerbahceIsHome, kickoffAt: NOW + days * 86400000 });
const data = {
    notifications: { a: { fcmToken: 'secret-token', generalNotifications: true, dailyCheck: true }, b: { generalNotifications: true } },
    cache: { nextMatch: { id: 200, startTimestamp: NOW / 1000 + 86400, homeTeam: { id: 1, name: 'Rakip A' }, awayTeam: { id: 3052, name: 'Fenerbahçe' } } },
    match_polls: { 200: { users: { a: 'home', b: 'draw' } } },
    predictions: {
        matches: {
            200: { meta: meta('Rakip A', false, 1), entries: { a: { fenerbahce: 2, opponent: 1 } } },
            100: { meta: meta('Rakip B', true, -5), entries: { b: { fenerbahce: 3, opponent: 0, points: 5 } } }
        },
        xi: { matches: { 200: { meta: meta('Rakip A', false, 1), entries: { b: { players: [{ name: 'Oyuncu Bir' }, { name: 'Oyuncu İki' }] } } } } },
        history: {
            b: {
                100: { fenerbahce: 3, opponent: 0, actualFenerbahce: 3, actualOpponent: 0, points: 5, ...meta('Rakip B', true, -5) },
                90: { fenerbahce: 1, opponent: 2, actualFenerbahce: 0, actualOpponent: 2, points: 2, ...meta('Rakip C', false, -12) }
            }
        },
        xiHistory: { b: { 90: { correct: 8, ...meta('Rakip C', false, -12) } } }
    },
    motm: { matches: { 100: { ballot: { ...meta('Rakip B', true, -5), candidates: [{ key: '9', name: 'Oyuncu Dokuz' }] }, ballotState: { users: { a: '9' } } } } },
    fanPolls: {
        items: { [POLL_ID]: { id: POLL_ID, question: 'Soru?', createdAt: 1, closesAt: NOW + 1, options: [{ key: 'o1', label: 'Evet' }, { key: 'o2', label: 'Hayır' }] } },
        ballots: { [POLL_ID]: { users: { a: 'o2' } } }
    }
};
const makeDatabase = (state) => ({
    ref: (path) => ({
        once: async () => ({ val: () => path.split('/').reduce((value, key) => value?.[key], state) ?? null }),
        transaction: async (update) => {
            const next = update(null);
            return { committed: true, snapshot: { val: () => next } };
        }
    })
});
const authService = {
    listUsers: vi.fn().mockResolvedValue({
        users: [
            { uid: 'a', displayName: 'Deneme Bir', email: 'bir@ornek.com', metadata: { lastSignInTime: new Date(NOW - 5000).toUTCString() } },
            { uid: 'b', displayName: '', photoURL: 'http://ornek.com/a.png', metadata: { lastRefreshTime: new Date(NOW).toUTCString() } },
            { uid: 'c', disabled: true, metadata: {} }
        ]
    })
};
const load = (state = data) => loadFanDirectory({ database: makeDatabase(state), authService, optionKeys: ['dailyCheck', 'liveGoals', 'oneHour'], now: NOW });

describe('fan directory', () => {
    it('lists fans by last visit with the notifications they have on', async () => {
        const { fans } = await load();
        expect(fans.map(({ name }) => name)).toEqual([expect.stringMatching(/^Taraftar \d{4}$/), 'Deneme Bir']);
        expect(fans.map(({ unnamed }) => unnamed)).toEqual([true, false]);
        expect(fans[1]).toMatchObject({ hasDevice: true, notifications: ['generalNotifications', 'dailyCheck', 'liveGoals'] });
        expect(fans[0].hasDevice).toBe(false);
    });

    it('puts people under the answer they gave', async () => {
        const { questions } = await load();
        const find = (id) => questions.find((question) => question.id === id);
        expect(find(`poll-${POLL_ID}`).groups).toEqual([{ label: 'Evet', people: [] }, { label: 'Hayır', people: [{ id: 'a' }] }]);
        expect(find('winner-200')).toMatchObject({ match: 'Rakip A - Fenerbahçe', total: 2 });
        expect(find('winner-200').groups).toEqual([
            { label: 'Rakip A', people: [] }, { label: 'Beraberlik', people: [{ id: 'b' }] }, { label: 'Fenerbahçe', people: [{ id: 'a' }] }
        ]);
        // Away match: the home side's goals come first.
        expect(find('score-200').groups).toEqual([{ label: '1-2', people: [{ id: 'a' }] }]);
        expect(find('score-100').groups).toEqual([{ label: '3-0', people: [{ id: 'b', note: '5 puan' }] }]);
        expect(find('xi-200').groups[0].label).toBe('Oyuncu Bir, Oyuncu İki');
        expect(find('motm-100').groups[0].label).toBe('Oyuncu Dokuz');
    });

    it.each([
        ['home', { id: 3052, name: 'Fenerbahçe' }, { id: 1, name: 'Rakip A' }, ['Fenerbahçe', 'Beraberlik', 'Rakip A'], '2-1'],
        ['away', { id: 1, name: 'Rakip A' }, { id: 3052, name: 'Fenerbahçe' }, ['Rakip A', 'Beraberlik', 'Fenerbahçe'], '1-2']
    ])('reads a "home" vote as Fenerbahçe in %s matches', async (side, homeTeam, awayTeam, order, score) => {
        const { questions } = await load({
            cache: { nextMatch: { id: 200, startTimestamp: NOW / 1000 + 86400, homeTeam, awayTeam } },
            match_polls: { 200: { users: { a: 'home', b: 'home', c: 'away' } } },
            predictions: { matches: { 200: { meta: meta('Rakip A', side === 'home', 1), entries: { a: { fenerbahce: 2, opponent: 1 } } } } }
        });
        const { groups } = questions.find(({ id }) => id === 'winner-200');
        expect(groups.map(({ label }) => label)).toEqual(order);
        expect(Object.fromEntries(groups.map(({ label, people }) => [label, people.map(({ id }) => id)])))
            .toEqual({ Fenerbahçe: ['a', 'b'], Beraberlik: [], 'Rakip A': ['c'] });
        expect(questions.find(({ id }) => id === 'score-200').groups[0].label).toBe(score);
    });

    it('keeps older predictions apart from the matches that are still listed', async () => {
        const { fans } = await load();
        expect(fans[0].history).toEqual([
            { matchId: '90', match: 'Rakip C - Fenerbahçe', kickoffAt: NOW - 12 * 86400000, score: '2-1', result: '2-0', points: 2, xiCorrect: 8 }
        ]);
    });

    it('works with an empty database', async () => {
        expect((await load({})).questions).toEqual([]);
    });
});

describe('GET /admin/fans', () => {
    const request = async (requireAdminClaims, listUsers = authService.listUsers) => {
        const res = { statusCode: 200, headers: {}, status(code) { res.statusCode = code; return res; }, set(key, value) { res.headers[key] = value; return res; }, json(body) { res.body = body; return res; } };
        const database = makeDatabase(data);
        const ref = vi.spyOn(database, 'ref');
        await handleAdminRoute({ method: 'GET', body: {}, headers: {}, query: {} }, res, ['fans'], { requireAdminClaims, database, authService: { listUsers }, messaging: {} });
        return { res, ref };
    };

    it('reads nothing for anyone but the admin', async () => {
        const listUsers = vi.fn();
        const { res, ref } = await request(async (_req, res) => { res.status(403).json({ error: 'no' }); return null; }, listUsers);
        expect(res.statusCode).toBe(403);
        expect(ref).not.toHaveBeenCalled();
        expect(listUsers).not.toHaveBeenCalled();
    });

    it('is never cached and leaves out e-mails, device tokens and unsafe picture links', async () => {
        const { res } = await request(async () => ({ uid: 'admin-uid', admin: true }));
        expect(res.headers['Cache-Control']).toBe('private, no-store');
        const text = JSON.stringify(res.body);
        expect(text).toContain('Deneme Bir');
        ['secret-token', 'ornek.com'].forEach((secret) => expect(text).not.toContain(secret));
    });
});
