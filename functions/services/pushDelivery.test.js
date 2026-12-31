import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { checkTopicPeople, findRecipients, sendToRecipients } = await import('./pushDelivery.js');
const { getDeviceKey } = await import('../utils/deviceTokens.js');

describe('push delivery to several devices', () => {
    it('sends to every device and forgets only the gone one', async () => {
        const recipients = findRecipients({
            fan: {
                fcmToken: 'phone',
                defaultOptions: { liveGoals: true },
                devices: {
                    a: { token: 'phone', updatedAt: 2 },
                    b: { token: 'laptop', updatedAt: 1 }
                }
            },
            quiet: { fcmToken: 'other', defaultOptions: { liveGoals: false } }
        }, 'liveGoals');
        const update = vi.fn().mockResolvedValue(undefined);
        const sendEach = vi.fn().mockResolvedValue({
            responses: [
                { success: true },
                { success: false, error: { code: 'messaging/registration-token-not-registered' } }
            ]
        });

        const result = await sendToRecipients({
            recipients, data: { title: 'Gol' }, database: { ref: () => ({ update }) }, messaging: { sendEach }, now: 7
        });

        expect(sendEach.mock.calls[0][0].map(({ token }) => token)).toEqual(['phone', 'laptop']);
        expect(result).toEqual({ sent: 1, failed: 1, reached: ['fan'], missed: [] });
        expect(update).toHaveBeenCalledWith({ [`notifications/fan/devices/${getDeviceKey('laptop')}`]: null });
    });

    it('reports only the pushes that surely never left as refused, and not in the answer', async () => {
        const codes = ['messaging/server-unavailable', 'messaging/message-rate-exceeded', 'app/invalid-credential', 'messaging/internal-error', 'app/network-error'];
        const refused = [];
        const answer = await sendToRecipients({
            onRefused: (devices) => refused.push(...devices),
            recipients: codes.map((token) => ({ userId: 'fan', token })), data: {}, database: {},
            messaging: { sendEach: async () => ({ responses: codes.map((code) => ({ success: false, error: { code } })) }) }
        });
        expect(answer).toEqual({ sent: 0, failed: 5, reached: [], missed: ['fan'] });
        expect(refused.map(({ token }) => token)).toEqual(codes.slice(0, 3));
    });
});

describe('who a message to everybody goes to', () => {
    it('asks FCM about each device without sending, and once for a shared one', async () => {
        const records = {
            a: { fcmToken: 'ta', generalNotifications: true },
            same: { fcmToken: 'ta', generalNotifications: true },
            b: { fcmToken: 'tb', generalNotifications: true },
            late: { fcmToken: 'tc', generalNotifications: true, topicSync: { allFans: { pending: true } } },
            quiet: { fcmToken: 'td', generalNotifications: false },
            noDevice: { generalNotifications: true }
        };
        const update = vi.fn().mockResolvedValue(undefined);
        const sendEach = vi.fn(async (messages) => ({
            responses: messages.map(({ token }) => ({ success: token === 'ta', error: { code: 'messaging/internal-error' } }))
        }));

        const people = await checkTopicPeople({
            data: { title: 'Bilet' },
            database: { ref: () => ({ once: async () => ({ val: () => records }), update }) },
            messaging: { sendEach },
            now: 7
        });

        expect(sendEach).toHaveBeenCalledTimes(1);
        expect(sendEach.mock.calls[0][0].map(({ token }) => token)).toEqual(['ta', 'tb']);
        expect(sendEach.mock.calls[0][1]).toBe(true);
        expect(people).toEqual({ reached: ['a', 'same'], missed: ['b', 'late'], off: ['quiet'] });
        expect(update).not.toHaveBeenCalled();
    });
});
