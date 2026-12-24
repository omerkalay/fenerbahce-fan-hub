import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const config = await import('../config.js');
const { getDeviceKey } = await import('../utils/deviceTokens.js');
const { runCheckMatchNotifications } = await import('./notifications.js');

const NOW = Date.parse('2026-12-24T12:00:00Z');
const update = vi.fn().mockResolvedValue(undefined);
const send = vi.fn();

const useData = (data) => {
    config.db.ref = vi.fn((path) => ({
        once: async () => ({ val: () => data[path] ?? null }),
        set: async () => undefined,
        update
    }));
};

describe('match reminders to several devices', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers({ now: NOW });
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        Object.defineProperty(config.admin, 'messaging', { value: () => ({ send }), writable: true, configurable: true });
        useData({
            'cache/next3Matches': [{
                id: 77,
                startTimestamp: (NOW + 60 * 60 * 1000) / 1000,
                homeTeam: { name: 'Fenerbahçe' },
                awayTeam: { name: 'Rakip' }
            }],
            notifications: {
                fan: {
                    fcmToken: 'phone',
                    defaultOptions: { oneHour: true, predictionReminder: false },
                    devices: { a: { token: 'phone', updatedAt: 2 }, b: { token: 'laptop', updatedAt: 1 } }
                }
            }
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('reminds every device and marks the reminder sent when one of them got it', async () => {
        send.mockImplementation(async ({ token }) => {
            if (token === 'laptop') {
                throw Object.assign(new Error('gone'), { code: 'messaging/registration-token-not-registered' });
            }
            return 'ok';
        });

        await runCheckMatchNotifications();

        expect(send.mock.calls.map(([message]) => message.token)).toEqual(['phone', 'laptop']);
        expect(update).toHaveBeenCalledWith({
            'notifications/fan/sentNotifications/77': ['oneHour'],
            [`notifications/fan/devices/${getDeviceKey('laptop')}`]: null
        });
    });
});
