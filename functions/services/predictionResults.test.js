import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { listResultFans, publishPredictionResults } = await import('./predictionResults.js');
const { buildResultPush, rankOverallTable } = await import('../utils/predictionResults.js');

const meta = { opponentName: 'Konyaspor', fenerbahceIsHome: true };
const result = { fenerbahce: 2, opponent: 1, seasonStartYear: 2026 };
const match = {
    meta,
    result,
    entries: { ali: { fenerbahce: 2, opponent: 1 }, can: { fenerbahce: 0, opponent: 0 }, off: { fenerbahce: 1, opponent: 0 } }
};
const notifications = {
    ali: { fcmToken: 'tok-ali', defaultOptions: { liveMatchEvents: true } },
    can: { fcmToken: 'tok-can', defaultOptions: { predictionResult: true } },
    off: { fcmToken: 'tok-off', defaultOptions: { liveMatchEvents: true, predictionResult: false } },
    idle: { fcmToken: 'tok-idle', defaultOptions: { liveMatchEvents: true } }
};

const createDatabase = (data) => ({
    data,
    ref: (path) => ({
        once: async () => ({ val: () => data[path] ?? null }),
        transaction: async (update) => {
            const next = update(data[path] ?? null);
            if (next === undefined) return { committed: false };
            data[path] = next;
            return { committed: true };
        }
    })
});

describe('buildResultPush', () => {
    it('words an exact score, a right result and a miss', () => {
        expect(buildResultPush({ prediction: { fenerbahce: 2, opponent: 1 }, result, meta, place: 2 })).toEqual({
            title: 'Tam bildin, +3 puan', body: "Fenerbahçe 2-1 Konyaspor. Tahmin Ligi'nde 2. sıradasın."
        });
        expect(buildResultPush({ prediction: { fenerbahce: 3, opponent: 0 }, result, meta: { ...meta, fenerbahceIsHome: false }, place: 5 })).toEqual({
            title: 'Sonucu bildin, +1 puan', body: 'Konyaspor 1-2 Fenerbahçe. Sen 0-3 demiştin.'
        });
        expect(buildResultPush({ prediction: { fenerbahce: 0, opponent: 0 }, result, meta, place: null })).toEqual({
            title: 'Bu sefer olmadı', body: 'Fenerbahçe 2-1 Konyaspor. Sen 0-0 demiştin.'
        });
    });

    it('tells the 90-minute score apart from the one after extra time', () => {
        const extraTime = { fenerbahce: 1, opponent: 0, extraTimeScore: { fenerbahce: 1, opponent: 1 } };
        expect(buildResultPush({ prediction: { fenerbahce: 2, opponent: 0 }, result: extraTime, meta, place: null })).toEqual({
            title: 'Sonucu bildin, +1 puan',
            body: 'Fenerbahçe 1-0 Konyaspor. 90 dakika sonucu, uzatma sonunda 1-1. Sen 2-0 demiştin.'
        });
    });
});

describe('rankOverallTable', () => {
    it('counts the lineup points half, as the Genel table does', () => {
        const places = rankOverallTable({
            score: { a: { points: 4, exact: 1, played: 2 }, b: { points: 3, exact: 1, played: 2 }, c: { points: 4, exact: 1, played: 3 } },
            xi: { b: { points: 9, played: 1 } },
            rank: { d: { points: 0 } }
        });
        expect(Object.fromEntries(places)).toEqual({ b: 1, a: 2, c: 2 });
    });
});

describe('publishPredictionResults', () => {
    it('sends each fan their own result once and leaves the others to the full-time push', async () => {
        const database = createDatabase({
            'predictions/matches/7': match,
            'predictions/leaderboard/2026': { ali: { points: 3, exact: 1, played: 1 }, can: { points: 0, exact: 0, played: 1 } },
            notifications
        });
        const messaging = { sendEach: vi.fn(async (messages) => ({ responses: messages.map(() => ({ success: true })) })) };
        expect(await listResultFans({ matchId: 7, allNotifications: notifications, database })).toEqual(new Set(['ali', 'can']));
        await publishPredictionResults({ matchId: 7, database, messaging, now: 1000 });
        await publishPredictionResults({ matchId: 7, database, messaging, now: 2000 }).then((sent) => expect(sent).toBe(0));

        const sent = messaging.sendEach.mock.calls.flatMap(([messages]) => messages);
        expect(sent.map((message) => message.token).sort()).toEqual(['tok-ali', 'tok-can']);
        expect(sent.find((message) => message.token === 'tok-ali').data).toMatchObject({
            title: 'Tam bildin, +3 puan', feedId: 'live-7-fulltime'
        });
        expect(database.data['notificationFeed/items']).toBeUndefined();
    });

    it('waits until the match has been scored', async () => {
        const database = createDatabase({ 'predictions/matches/7': { ...match, result: null }, notifications });
        expect(await publishPredictionResults({ matchId: 7, database, messaging: {}, now: 1 })).toBe(0);
        expect(database.data['predictions/matches/7/resultPushedAt']).toBeUndefined();
    });
});
