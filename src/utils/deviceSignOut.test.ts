// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'firebase/auth';

const mockDiscard = vi.fn();
vi.mock('../services/api', () => ({ BACKEND_URL: 'https://test.example.com/api' }));
vi.mock('./notificationHelpers', () => ({
    createEmptyOptions: () => ({}),
    normalizeOptions: (options: unknown) => options,
    discardFcmToken: () => mockDiscard(),
}));

import { stopDeviceNotifications } from './deviceSignOut';
import { loadFcmToken, persistFcmToken } from './notificationStorage';

const user = { uid: 'u1', getIdToken: vi.fn().mockResolvedValue('id-token') } as unknown as User;
const fetchMock = vi.fn();

const setPermission = (permission: NotificationPermission) => {
    Object.defineProperty(window, 'Notification', { value: { permission }, writable: true, configurable: true });
};

describe('stopDeviceNotifications', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        globalThis.fetch = fetchMock.mockResolvedValue({ ok: true });
        mockDiscard.mockResolvedValue(undefined);
        setPermission('granted');
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('removes only this device from the account and discards its token', async () => {
        persistFcmToken('laptop');
        await stopDeviceNotifications(user);

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('https://test.example.com/api/reminder');
        expect(init.method).toBe('DELETE');
        expect(JSON.parse(init.body)).toEqual({ fcmToken: 'laptop' });
        expect(mockDiscard).toHaveBeenCalledTimes(1);
        expect(loadFcmToken()).toBeNull();
    });

    it('still discards the token when the server refuses', async () => {
        persistFcmToken('laptop');
        fetchMock.mockResolvedValue({ ok: false, status: 405 });
        await expect(stopDeviceNotifications(user)).resolves.toBeUndefined();
        expect(mockDiscard).toHaveBeenCalledTimes(1);
        expect(loadFcmToken()).toBeNull();
    });

    it('does not hold the sign-out when nothing answers', async () => {
        vi.useFakeTimers();
        persistFcmToken('laptop');
        fetchMock.mockReturnValue(new Promise(() => undefined));
        mockDiscard.mockReturnValue(new Promise(() => undefined));
        const done = stopDeviceNotifications(user);
        await vi.advanceTimersByTimeAsync(4000);
        await expect(done).resolves.toBeUndefined();
    });

    it('does nothing on a device that never had notifications', async () => {
        setPermission('default');
        await stopDeviceNotifications(user);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(mockDiscard).not.toHaveBeenCalled();
    });

    it('cuts the browser off from its push service when neither way worked', async () => {
        const unsubscribe = vi.fn().mockResolvedValue(true);
        Object.defineProperty(navigator, 'serviceWorker', {
            configurable: true,
            value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ unsubscribe }) } }) },
        });
        persistFcmToken('laptop');
        await stopDeviceNotifications(user);
        expect(unsubscribe).not.toHaveBeenCalled();
        persistFcmToken('laptop');
        fetchMock.mockRejectedValue(new TypeError('offline'));
        mockDiscard.mockRejectedValue(new Error('offline'));
        await stopDeviceNotifications(user);
        expect(unsubscribe).toHaveBeenCalledTimes(1);
        expect(loadFcmToken()).toBeNull();
    });
});
