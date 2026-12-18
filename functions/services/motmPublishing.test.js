import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildMotmNotification, publishMotmBallot } = await import('./motmPublishing.js');

const createDatabase = () => {
    const data = {};
    const getPath = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const setPath = (path, value) => {
        const keys = path.split('/').filter(Boolean);
        const last = keys.pop();
        const parent = keys.reduce((node, key) => (node[key] ??= {}), data);
        parent[last] = value;
    };
    const makeRef = (path = '') => ({
        child: (child) => makeRef(`${path}/${child}`),
        once: async () => ({ val: () => getPath(path) ?? null }),
        update: async (updates) => {
            for (const [key, value] of Object.entries(updates)) {
                setPath(path ? `${path}/${key}` : key, value);
            }
        },
        transaction: async (update) => {
            const next = update(getPath(path) ?? null);
            if (next === undefined) return { committed: false };
            setPath(path, next);
            return { committed: true };
        }
    });
    return { data, ref: makeRef };
};

const now = Date.UTC(2026, 11, 18, 19, 5);
const finalMatch = {
    matchId: '700001',
    matchState: 'post',
    startTimestamp: Math.floor(Date.UTC(2026, 11, 18, 17, 0) / 1000),
    finalizedAt: now,
    homeTeam: { id: '3001', name: 'Kasımpaşa', score: '1' },
    awayTeam: { id: '436', name: 'Fenerbahçe', score: '3' },
    events: [],
    lineups: {
        away: {
            teamName: 'Fenerbahçe',
            starters: ['1', '4', '7', '9', '8'].map((jersey) => ({ name: `Player ${jersey}`, jersey })),
            bench: [],
            substitutions: []
        }
    }
};

describe('publishMotmBallot', () => {
    it('stores the ballot and sends one push when voting opens', async () => {
        const database = createDatabase();
        const messaging = { send: vi.fn().mockResolvedValue('message-1') };
        const fetchRatings = vi.fn().mockResolvedValue(new Map([['1', 6.8], ['4', 7.1], ['7', 8.2], ['9', 8.9], ['8', 7.5]]));

        await publishMotmBallot({ finalMatch, fetchRatings, database, messaging, now });
        await publishMotmBallot({ finalMatch, fetchRatings, database, messaging, now: now + 60_000 });

        expect(database.data.motm.current).toBe('700001');
        expect(database.data.motm.matches['700001'].ballot.featuredKeys).toEqual(['9', '7', '8', '4']);
        expect(messaging.send).toHaveBeenCalledTimes(1);
        expect(messaging.send.mock.calls[0][0]).toMatchObject({
            topic: 'all_fans',
            data: { title: '⭐ Maçın Oyuncusunu Seç', body: 'Kasımpaşa 1-3 Fenerbahçe · Oylama 24 saat açık', type: 'motm' }
        });
        expect(fetchRatings).toHaveBeenCalledTimes(1);
    });

    it('still opens the vote when ratings cannot be fetched', async () => {
        const database = createDatabase();
        const messaging = { send: vi.fn().mockResolvedValue('message-1') };
        const logger = { warn: vi.fn(), error: vi.fn() };

        const ballot = await publishMotmBallot({
            finalMatch,
            fetchRatings: vi.fn().mockRejectedValue(new Error('HTTP 403')),
            database,
            messaging,
            now,
            logger
        });

        expect(ballot.featuredBy).toBe('contributions');
        expect(messaging.send).toHaveBeenCalledTimes(1);
    });

    it('formats a home win with Fenerbahçe first', () => {
        expect(buildMotmNotification({
            matchId: '1', opponentName: 'Amed SFK', fenerbahceIsHome: true, score: { fenerbahce: '2', opponent: '0' }
        }).body).toBe('Fenerbahçe 2-0 Amed SFK · Oylama 24 saat açık');
    });
});
