// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

let deliver: (payload: unknown) => unknown = () => undefined;

vi.mock('../firebase', () => ({ getFirebaseMessaging: async () => ({}) }));
vi.mock('firebase/messaging', () => ({
    onMessage: vi.fn((_messaging: unknown, handler: typeof deliver) => {
        deliver = handler;
        return () => undefined;
    }),
}));

import { onMessage } from 'firebase/messaging';
import { useForegroundMessaging } from './useForegroundMessaging';

describe('useForegroundMessaging', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('shows a push through the service worker, which also works on phones', async () => {
        const showNotification = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('Notification', { permission: 'granted' });
        Object.defineProperty(navigator, 'serviceWorker', {
            configurable: true,
            value: { ready: Promise.resolve({ showNotification }) },
        });
        vi.spyOn(console, 'log').mockImplementation(() => {});

        renderHook(() => useForegroundMessaging());
        await waitFor(() => expect(onMessage).toHaveBeenCalled());
        await deliver({ data: { title: 'GOL!', body: '1-0', url: 'https://omerkalay.com/fenerbahce-fan-hub/' } });

        expect(showNotification).toHaveBeenCalledWith('GOL!', expect.objectContaining({
            body: '1-0',
            data: { url: 'https://omerkalay.com/fenerbahce-fan-hub/' },
        }));
    });
});
