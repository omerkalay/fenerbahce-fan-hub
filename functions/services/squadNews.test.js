import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { announceSquadNews } = await import('./squadNews.js');
const { buildSquadNewsPush, planSquadNews } = await import('../utils/squadNews.js');

const MINUTE = 60 * 1000;
/** Noon in Istanbul. */
const NOON = Date.UTC(2027, 0, 18, 9);
const kerem = { playerId: '7', name: 'Kerem Aktürkoğlu', status: 'suspended', detail: 'Lig cezalısı · 4 sarı kart', auto: true, updatedAt: NOON - 60 * MINUTE };
const milan = { playerId: '37', name: 'Milan Škriniar', status: 'injured', detail: 'Arka adale', returnDate: 'Şubat başı', updatedAt: NOON - 60 * MINUTE };

const createDatabase = (data) => ({
    data,
    ref: (path) => ({
        once: async () => ({ val: () => data[path] ?? null }),
        set: async (value) => { data[path] = value; },
        transaction: async (update) => { data[path] = update(data[path] ?? null); return { committed: true }; }
    })
});

describe('planSquadNews', () => {
    it('only records the list on the first run', () => {
        expect(planSquadNews({ entries: [kerem], known: null, now: NOON })).toEqual({
            news: [], known: { 7: { status: 'suspended', goneAt: null } }
        });
    });

    it('reports new entries after the admin had time to correct them', () => {
        const fresh = { ...milan, updatedAt: NOON - MINUTE };
        expect(planSquadNews({ entries: [fresh], known: {}, now: NOON })).toBeNull();
        expect(planSquadNews({ entries: [fresh], known: {}, now: NOON + 10 * MINUTE }).news).toEqual([fresh]);
    });

    it('ignores card risk, unchanged players and entries that come back within two days', () => {
        const known = { 7: { status: 'suspended', goneAt: null } };
        expect(planSquadNews({ entries: [kerem, { ...milan, status: 'card-risk' }], known, now: NOON })).toBeNull();
        const gone = planSquadNews({ entries: null, known, now: NOON });
        expect(gone).toEqual({ news: [], known: { 7: { status: 'suspended', goneAt: NOON } } });
        expect(planSquadNews({ entries: [kerem], known: gone.known, now: NOON + MINUTE }).news).toEqual([]);
        const later = NOON + 3 * 24 * 60 * MINUTE;
        const forgotten = planSquadNews({ entries: null, known: gone.known, now: later });
        expect(forgotten.known).toEqual({});
        expect(planSquadNews({ entries: [kerem], known: forgotten.known, now: later }).news).toEqual([kerem]);
    });
});

describe('buildSquadNewsPush', () => {
    it('words each kind of news and joins several players', () => {
        expect(buildSquadNewsPush([kerem])).toEqual({
            title: 'Kerem Aktürkoğlu cezalı', body: 'Sıradaki lig maçında yok.'
        });
        expect(buildSquadNewsPush([{ ...kerem, detail: 'Kırmızı kart cezası' }]).body)
            .toBe('Sıradaki lig veya kupa maçında yok.');
        expect(buildSquadNewsPush([milan])).toEqual({ title: 'Milan Škriniar sakat', body: 'Arka adale · Dönüş: Şubat başı' });
        expect(buildSquadNewsPush([kerem, milan])).toEqual({
            title: '2 oyuncumuzdan haber var', body: 'Cezalı: Kerem Aktürkoğlu · Sakat: Milan Škriniar'
        });
    });
});

describe('announceSquadNews', () => {
    it('waits for the morning after an evening match, then pushes once', async () => {
        const database = createDatabase({
            'admin/playerStatus': [kerem],
            'ops/squadNews': { startedAt: 1 },
            notifications: { on: { fcmToken: 'tok-on', generalNotifications: true }, off: { fcmToken: 'tok-off', defaultOptions: { oneHour: true, squadNews: false } } }
        });
        const messaging = { sendEach: vi.fn(async (messages) => ({ responses: messages.map(() => ({ success: true })) })) };
        expect(await announceSquadNews({ database, messaging, now: Date.UTC(2027, 0, 18, 19, 30) })).toEqual([]);
        const morning = Date.UTC(2027, 0, 19, 6);
        await announceSquadNews({ database, messaging, now: morning });
        await announceSquadNews({ database, messaging, now: morning + 5 * MINUTE });
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
        expect(messaging.sendEach.mock.calls[0][0].map((message) => message.token)).toEqual(['tok-on']);
        expect(Object.values(database.data['notificationFeed/items'])).toMatchObject([{ kind: 'squad', title: 'Kerem Aktürkoğlu cezalı' }]);
    });
});
