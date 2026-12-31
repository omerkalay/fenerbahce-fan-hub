import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { loadPushHistory, summarizePush } = await import('./pushHistory.js');
const { listFansOff } = await import('./pushDelivery.js');

const createDatabase = (data) => ({
    ref: (path) => {
        const query = {
            orderByKey: () => query,
            limitToLast: () => query,
            once: async () => ({ val: () => data[path] ?? null })
        };
        return query;
    }
});
const entry = (createdAt, action, details) => ({ uid: 'admin-uid', action, details, createdAt });

describe('push history', () => {
    it('lists the pushes newest first with who got them', async () => {
        const counts = { sent: 5, failed: 1, reached: ['f1', 'f2', 'f3'], missed: ['f4'], off: ['f5', 'f6'] };
        const pushes = await loadPushHistory({ database: createDatabase({
            'ops/adminAudit': {
                a: entry(1, 'share.published', { shareId: 's0', kind: 'image', notified: 7 }),
                b: entry(2, 'share.published', { shareId: 's1', kind: 'image', notified: null, push: null }),
                c: entry(3, 'share.published', { shareId: 's2', kind: 'image', notified: 5, push: summarizePush(counts, 'Derbi') }),
                d: entry(4, 'fanPoll.started', { pollId: 'p', notified: 0, push: summarizePush({ sent: 0, failed: 1 }, 'Kim?') }),
                e: entry(5, 'lineup.published', { matchId: '1' }),
                f: entry(6, 'notification.broadcast.accepted', { testId: 't1', audience: { type: 'topic' } }),
                g: entry(7, 'notification.targeted.accepted', { testId: 't2', audience: { type: 'users', recipientCount: 4 } })
            },
            'ops/adminNotificationSends/t1': { uid: 'admin-uid', payload: { title: 'Bilet', body: 'Satışta' } },
            'ops/adminNotificationSends/t2': {
                payload: { title: 'Selam', body: 'Size' },
                delivery: { requested: 4, eligible: 3, accepted: 2, failed: 1, skipped: 1 },
                people: { reached: ['f1', 'f2'], missed: ['f3'], off: ['f4'] }
            }
        }) });

        expect(pushes.map(({ id }) => id)).toEqual(['g', 'f', 'd', 'c', 'a']);
        const [chosen, everyone, broken, share, old] = pushes;
        expect(chosen).toMatchObject({ kind: 'chosen', title: 'Selam', delivery: { reached: 2, missed: 1, off: 1 }, people: { missed: ['f3'] } });
        expect(everyone).toMatchObject({ kind: 'everyone', body: 'Satışta', failed: false, delivery: null });
        expect(broken).toMatchObject({ kind: 'poll', body: 'Kim?', failed: true, delivery: null, people: null });
        expect(share).toMatchObject({ body: 'Derbi', delivery: { reached: 3, missed: 1, off: 2 }, people: { off: ['f5', 'f6'] }, devices: null });
        expect(old).toMatchObject({ body: null, delivery: null, devices: 7 });
        expect(JSON.stringify(pushes)).not.toContain('admin-uid');
    });

    it('lists fans who have a device but turned the option off', () => {
        expect(listFansOff({
            on: { fcmToken: 'a', defaultOptions: { shares: true } },
            off: { fcmToken: 'b', defaultOptions: { shares: false } },
            noDevice: { defaultOptions: { shares: false } }
        }, 'shares')).toEqual(['off']);
    });
});
