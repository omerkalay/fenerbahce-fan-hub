import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { findRecipients, sendToRecipients } = await import('./pushDelivery.js');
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
        expect(result).toEqual({ sent: 1, failed: 1 });
        expect(update).toHaveBeenCalledWith({ [`notifications/fan/devices/${getDeviceKey('laptop')}`]: null });
    });
});
