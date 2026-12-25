import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { announceRivalDrops } = await import('./rivalDrops.js');
const { getNextCheckAt, parseLeagueMatch, pickReadyMatches } = await import('../utils/rivalDrops.js');

const HOUR = 60 * 60 * 1000;
/** Saturday, 20:00 in Istanbul. */
const KICKOFF = Date.UTC(2027, 0, 16, 17);
const NAMES = { 432: 'Galatasaray', 1895: 'Besiktas', 436: 'Fenerbahce', 789: 'Goztepe', 7648: 'Konyaspor' };
const STATUS = {
    pre: { name: 'STATUS_SCHEDULED', state: 'pre', completed: false },
    live: { name: 'STATUS_SECOND_HALF', state: 'in', completed: false },
    done: { name: 'STATUS_FULL_TIME', state: 'post', completed: true },
    off: { name: 'STATUS_POSTPONED', state: 'post', completed: false }
};
const event = (id, home, away, score, { at = KICKOFF, status = 'done' } = {}) => ({
    id: String(id),
    date: new Date(at).toISOString(),
    season: { year: 2026 },
    competitions: [{
        status: { type: STATUS[status] },
        competitors: [
            { homeAway: 'home', score: String(score[0]), team: { id: String(home), displayName: NAMES[home] } },
            { homeAway: 'away', score: String(score[1]), team: { id: String(away), displayName: NAMES[away] } }
        ]
    }]
});

const createDatabase = (initial = {}) => {
    const data = structuredClone(initial);
    const keysOf = (path) => path.split('/').filter(Boolean);
    const read = (path) => keysOf(path).reduce((node, key) => node?.[key], data) ?? null;
    const write = (path, value) => {
        const keys = keysOf(path);
        const last = keys.pop();
        keys.reduce((node, key) => (node[key] ??= {}), data)[last] = value;
    };
    return {
        data,
        ref: (path = '') => ({
            once: async () => ({ val: () => read(path) }),
            set: async (value) => write(path, value),
            update: async (updates) => Object.entries(updates).forEach(([key, value]) => write(`${path}/${key}`, value)),
            transaction: async (update) => {
                const next = update(read(path));
                if (next === undefined) return { committed: false };
                write(path, next);
                return { committed: true };
            }
        })
    };
};
const createMessaging = () => ({
    sendEach: vi.fn(async (messages) => ({ responses: messages.map(() => ({ success: true })) }))
});
const createFetch = (day, season) => vi.fn(async (url) => ({
    ok: true,
    json: async () => ({ events: /dates=2026&/.test(url) ? season : /dates=2027&/.test(url) ? day : /20270116/.test(url) ? day : [] })
}));

const notifications = {
    on: { fcmToken: 'tok-on', defaultOptions: { oneHour: true } },
    off: { fcmToken: 'tok-off', defaultOptions: { oneHour: true, rivalDrops: false } }
};
const seen = { ops: { rivalDrops: { checkedAt: 1, nextCheckAt: 1 } }, notifications };
/** Galatasaray 6 points, Fenerbahçe 3, Beşiktaş 0. */
const season = [
    event(1, 432, 789, [1, 0], { at: KICKOFF - 60 * 24 * HOUR }),
    event(2, 432, 7648, [1, 0], { at: KICKOFF - 53 * 24 * HOUR }),
    event(3, 436, 1895, [2, 0], { at: KICKOFF - 53 * 24 * HOUR }),
    event(4, 789, 436, [1, 0], { at: KICKOFF - 60 * 24 * HOUR })
];

describe('announceRivalDrops', () => {
    it('tells the score, and the gap, once', async () => {
        const database = createDatabase(seen);
        const messaging = createMessaging();
        const fetchImpl = createFetch([event(10, 789, 432, [1, 1])], season);
        const now = KICKOFF + 2 * HOUR;
        await announceRivalDrops({ database, messaging, fetchImpl, now });

        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
        const [message, ...others] = messaging.sendEach.mock.calls[0][0];
        expect(others).toEqual([]);
        expect(message).toMatchObject({
            token: 'tok-on',
            data: { title: 'Galatasaray takıldı', body: 'Göztepe 1-1 Galatasaray. Fark 4 puan.' }
        });
        const [row] = Object.values(database.data.notificationFeed.items);
        expect(row).toMatchObject({ kind: 'rival', title: 'Galatasaray takıldı', teamId: 3061 });
        expect(message.data.feedId).toBe(row.id);

        database.data.ops.rivalDrops.nextCheckAt = 1;
        await announceRivalDrops({ database, messaging, fetchImpl, now: now + HOUR });
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
    });

    it('takes league deductions into account and joins rivals that finish together', async () => {
        const database = createDatabase({
            ...seen,
            cache: { dataSnapshots: { 2026: { standings: { data: { rows: [{ team: { id: '436' }, points: 1, wins: 1, draws: 0 }] } } } } }
        });
        const messaging = createMessaging();
        const day = [event(10, 789, 432, [1, 1]), event(11, 1895, 7648, [0, 2])];
        await announceRivalDrops({ database, messaging, fetchImpl: createFetch(day, season), now: KICKOFF + 2 * HOUR });
        expect(messaging.sendEach.mock.calls[0][0][0].data).toMatchObject({
            title: 'Galatasaray ve Beşiktaş puan kaybetti',
            body: 'Göztepe 1-1 Galatasaray, Beşiktaş 0-2 Konyaspor. Galatasaray 6 puan önümüzde, Beşiktaş 1 puan arkamızda.'
        });
    });

    it('stays silent for wins, our own derby, rivals out of the race and the first run', async () => {
        const far = Array.from({ length: 4 }, (_, index) => event(20 + index, 436, 789, [1, 0], { at: KICKOFF - (20 + index) * 24 * HOUR }));
        const cases = [
            [seen, [event(10, 432, 789, [2, 0])], season],
            [seen, [event(10, 436, 432, [2, 0])], season],
            [seen, [event(10, 1895, 789, [0, 1])], [...season, ...far]],
            [{ notifications }, [event(10, 789, 432, [1, 1])], season]
        ];
        for (const [initial, day, matches] of cases) {
            const database = createDatabase(initial);
            const messaging = createMessaging();
            await announceRivalDrops({ database, messaging, fetchImpl: createFetch(day, matches), now: KICKOFF + 2 * HOUR });
            expect(messaging.sendEach).not.toHaveBeenCalled();
            expect(database.data.ops.rivalDrops.done[10] ?? 'derby').toBeTruthy();
        }
    });

    it('waits for the morning and asks ESPN only when it is time', async () => {
        const database = createDatabase(seen);
        const messaging = createMessaging();
        const fetchImpl = createFetch([event(10, 789, 432, [1, 1])], season);
        await announceRivalDrops({ database, messaging, fetchImpl, now: Date.UTC(2027, 0, 16, 21, 5) });
        expect(fetchImpl).not.toHaveBeenCalled();
        await announceRivalDrops({ database, messaging, fetchImpl, now: Date.UTC(2027, 0, 17, 6, 1) });
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
        fetchImpl.mockClear();
        await announceRivalDrops({ database, messaging, fetchImpl, now: Date.UTC(2027, 0, 17, 6, 6) });
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('holds a result while a match from the same kick-off is still on', () => {
        const now = KICKOFF + 2 * HOUR;
        const matches = [event(10, 789, 432, [1, 1]), event(11, 436, 7648, [0, 0], { status: 'live' })].map(parseLeagueMatch);
        expect(pickReadyMatches(matches, now)).toEqual([]);
        expect(getNextCheckAt(matches, now)).toBe(now);
        const later = [event(12, 789, 432, [0, 0], { at: now + HOUR, status: 'pre' }), event(13, 1895, 789, [0, 0], { status: 'off' })];
        expect(getNextCheckAt(later.map(parseLeagueMatch), now)).toBe(now + HOUR + 100 * 60 * 1000);
        expect(getNextCheckAt([], now)).toBe(now + 6 * HOUR);
    });
});
