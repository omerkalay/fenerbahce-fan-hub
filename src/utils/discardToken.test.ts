// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';

const messaging = vi.hoisted(() => ({ current: null as object | null }));
const firebase = vi.hoisted(() => ({ getToken: vi.fn(), deleteToken: vi.fn() }));
vi.mock('../firebase', () => ({ getFirebaseMessaging: async () => messaging.current }));
vi.mock('firebase/messaging', () => firebase);

import { discardFcmToken } from './notificationHelpers';

it('only counts a push token as discarded when it is', async () => {
    Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve({}) }, configurable: true });
    await expect(discardFcmToken()).rejects.toThrow();
    messaging.current = {};
    firebase.getToken.mockResolvedValue('token');
    firebase.deleteToken.mockResolvedValue(false);
    await expect(discardFcmToken()).rejects.toThrow();
    firebase.deleteToken.mockResolvedValue(true);
    await expect(discardFcmToken()).resolves.toBeUndefined();
});
