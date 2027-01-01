// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';

vi.mock('../services/api', () => ({
    BACKEND_URL: 'https://test.example.com/api',
}));

vi.mock('../utils/notificationHelpers', () => ({
    createEmptyOptions: () => ({
        generalNotifications: false,
        threeHours: false,
        oneHour: false,
        thirtyMinutes: false,
        fifteenMinutes: false,
        dailyCheck: false,
    }),
    createDefaultOptions: () => ({
        generalNotifications: false,
        threeHours: false,
        oneHour: false,
        thirtyMinutes: false,
        fifteenMinutes: false,
        dailyCheck: false,
        liveGoals: true,
        predictionReminder: true,
    }),
    normalizeOptions: (opts: Record<string, unknown> = {}) => ({
        generalNotifications: false,
        threeHours: false,
        oneHour: false,
        thirtyMinutes: false,
        fifteenMinutes: false,
        dailyCheck: false,
        ...opts,
    }),
    countEnabledOptions: (opts: Record<string, boolean>) =>
        Object.entries(opts).filter(([k, v]) => k !== 'updatedAt' && v === true).length,
    countMatchOptions: (opts: Record<string, boolean>) =>
        ['threeHours', 'oneHour', 'thirtyMinutes', 'fifteenMinutes', 'dailyCheck']
            .filter((k) => opts[k]).length,
    acquireFcmToken: vi.fn(),
}));

const mockPersistOptions = vi.fn();
const mockClearNotificationStorage = vi.fn();
const mockPersistFcmToken = vi.fn();
const mockClearFcmToken = vi.fn();
const mockLoadFcmToken = vi.fn(() => null);

vi.mock('../utils/notificationStorage', () => ({
    loadSavedOptions: () => ({
        generalNotifications: false,
        threeHours: false,
        oneHour: false,
        thirtyMinutes: false,
        fifteenMinutes: false,
        dailyCheck: false,
    }),
    loadHasNotifications: () => false,
    persistOptions: (...args: unknown[]) => mockPersistOptions(...args),
    clearNotificationStorage: () => mockClearNotificationStorage(),
    loadFcmToken: () => mockLoadFcmToken(),
    persistFcmToken: (t: string) => mockPersistFcmToken(t),
    clearFcmToken: () => mockClearFcmToken(),
    loadSavedOptionsRaw: () => null,
}));

vi.mock('./useNotificationTokenSync', () => ({
    default: vi.fn(),
}));

import useNotificationPreferences from './useNotificationPreferences';
import useNotificationTokenSync from './useNotificationTokenSync';

function makeUser(uid = 'user-1'): User {
    return {
        uid,
        getIdToken: vi.fn().mockResolvedValue('fake-id-token'),
    } as unknown as User;
}

describe('useNotificationPreferences', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        globalThis.fetch = vi.fn();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('clears state when user is null', async () => {
        const { result } = renderHook(() => useNotificationPreferences(null));

        await waitFor(() => {
            expect(result.current.hasActiveNotifications).toBe(false);
        });
        expect(result.current.selectedOptions.generalNotifications).toBe(false);
        expect(mockClearNotificationStorage).toHaveBeenCalled();
    });

    it('clears state when user changes from logged-in to null', async () => {
        const user = makeUser();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                options: { generalNotifications: true, threeHours: true },
            }),
        });

        const { result, rerender } = renderHook(
            ({ u }) => useNotificationPreferences(u),
            { initialProps: { u: user as User | null } }
        );

        await waitFor(() => {
            expect(result.current.hasActiveNotifications).toBe(true);
        });

        rerender({ u: null });

        await waitFor(() => {
            expect(result.current.hasActiveNotifications).toBe(false);
            expect(result.current.selectedOptions.generalNotifications).toBe(false);
        });
        expect(mockClearNotificationStorage).toHaveBeenCalled();
    });

    it.each([['default', true], ['granted', false]])('with permission "%s" says whether this device is off', async (permission, expected) => {
        vi.stubGlobal('Notification', { permission });
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: true, status: 200, json: async () => ({ options: { generalNotifications: true } }),
        });
        const user = makeUser();
        const { result } = renderHook(() => useNotificationPreferences(user));
        await waitFor(() => expect(result.current.hasActiveNotifications).toBe(true));
        expect(result.current.isDeviceOff).toBe(expected);
        vi.unstubAllGlobals();
    });

    it('keeps the device off until its token is on record', async () => {
        vi.stubGlobal('Notification', { permission: 'granted' });
        vi.mocked(useNotificationTokenSync).mockReturnValue({ storedToken: null });
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: true, status: 200, json: async () => ({ options: { generalNotifications: true } }),
        });
        const user = makeUser();
        const { result, rerender } = renderHook(() => useNotificationPreferences(user));
        await waitFor(() => expect(result.current.isDeviceOff).toBe(true));
        mockLoadFcmToken.mockReturnValue('new-token' as unknown as null);
        rerender();
        expect(result.current.isDeviceOff).toBe(false);
        mockLoadFcmToken.mockReturnValue(null);
        vi.mocked(useNotificationTokenSync).mockReset();
        vi.unstubAllGlobals();
    });

    it('falls back to clean state when GET /reminder returns 404', async () => {
        const user = makeUser();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: false,
            status: 404,
        });

        const { result } = renderHook(() => useNotificationPreferences(user));

        await waitFor(() => {
            expect(mockClearNotificationStorage).toHaveBeenCalled();
        });
        expect(result.current.hasActiveNotifications).toBe(false);
    });

    it('sets correct state after successful load', async () => {
        const user = makeUser();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                options: { generalNotifications: true, threeHours: true },
                fcmToken: 'server-token',
            }),
        });

        const { result } = renderHook(() => useNotificationPreferences(user));

        await waitFor(() => {
            expect(result.current.selectedOptions.generalNotifications).toBe(true);
            expect(result.current.selectedOptions.threeHours).toBe(true);
        });
        expect(result.current.hasActiveNotifications).toBe(true);
        expect(mockPersistOptions).toHaveBeenCalled();
        expect(mockPersistFcmToken).not.toHaveBeenCalled();
    });

    it('keeps this device registered when the server lists it, and registers it again when not', async () => {
        const answer = (fcmTokens: string[]) => (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ options: { generalNotifications: true }, fcmToken: fcmTokens[0], fcmTokens }),
        });
        mockLoadFcmToken.mockReturnValue('laptop' as unknown as null);

        answer(['phone', 'laptop']);
        const first = renderHook(() => useNotificationPreferences(makeUser('listed')));
        await waitFor(() => expect(first.result.current.hasActiveNotifications).toBe(true));
        expect(mockClearFcmToken).not.toHaveBeenCalled();
        first.unmount();

        answer(['phone']);
        renderHook(() => useNotificationPreferences(makeUser('missing')));
        await waitFor(() => expect(mockClearFcmToken).toHaveBeenCalled());
        mockLoadFcmToken.mockReturnValue(null);
    });

    it('pre-ticks goal alerts and the prediction reminder for a fan with no active notifications', async () => {
        const user = makeUser();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, status: 404 });

        const { result } = renderHook(() => useNotificationPreferences(user));
        await waitFor(() => expect(mockClearNotificationStorage).toHaveBeenCalled());

        act(() => result.current.openDraft());
        expect(result.current.draftOptions?.liveGoals).toBe(true);
        expect(result.current.draftOptions?.predictionReminder).toBe(true);
    });

    it('never re-ticks an option the fan turned off', async () => {
        const user = makeUser();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                options: { generalNotifications: true, liveGoals: false, predictionReminder: false },
            }),
        });

        const { result } = renderHook(() => useNotificationPreferences(user));
        await waitFor(() => expect(result.current.hasActiveNotifications).toBe(true));

        act(() => result.current.openDraft());
        expect(result.current.draftOptions?.liveGoals).toBe(false);
        expect(result.current.draftOptions?.predictionReminder).toBe(false);
    });

    it('clears fcmToken when server response has no fcmToken', async () => {
        const user = makeUser();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                options: { generalNotifications: true },
            }),
        });

        renderHook(() => useNotificationPreferences(user));

        await waitFor(() => {
            expect(mockClearFcmToken).toHaveBeenCalled();
        });
    });

    it('does not let a stale request overwrite a newer user state', async () => {
        const userA = makeUser('user-A');
        const userB = makeUser('user-B');

        let resolveA: (v: unknown) => void;
        const pendingA = new Promise((r) => { resolveA = r; });

        (globalThis.fetch as ReturnType<typeof vi.fn>)
            .mockImplementationOnce(() => pendingA)
            .mockImplementationOnce(() =>
                Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        options: { generalNotifications: true, dailyCheck: true },
                    }),
                })
            );

        const { result, rerender } = renderHook(
            ({ u }) => useNotificationPreferences(u),
            { initialProps: { u: userA as User | null } }
        );

        rerender({ u: userB });

        await waitFor(() => {
            expect(result.current.selectedOptions.dailyCheck).toBe(true);
        });

        resolveA!({
            ok: true,
            status: 200,
            json: async () => ({
                options: { generalNotifications: false, oneHour: true },
            }),
        });

        await vi.waitFor(() => {
            expect(result.current.selectedOptions.dailyCheck).toBe(true);
        });
        expect(result.current.selectedOptions.oneHour).toBe(false);
    });

    it('does not log AbortError on cleanup', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const user = makeUser();

        const abortError = new DOMException('The operation was aborted.', 'AbortError');
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(abortError);

        const { unmount } = renderHook(() => useNotificationPreferences(user));
        unmount();

        await vi.waitFor(() => {});
        expect(consoleSpy).not.toHaveBeenCalledWith(
            expect.stringContaining('Notification preferences load error'),
            expect.objectContaining({ name: 'AbortError' })
        );

        consoleSpy.mockRestore();
    });

    it('does not save over choices that could not be loaded', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const alertSpy = vi.fn();
        window.addEventListener('fbhub-notice', alertSpy);
        const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
        fetchMock.mockRejectedValue(new Error('network fail'));
        const user = makeUser();

        const { result } = renderHook(() => useNotificationPreferences(user));
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        act(() => result.current.openDraft());

        let saved = true;
        await act(async () => { saved = await result.current.saveNotifications(); });
        expect(saved).toBe(false);
        expect(alertSpy).toHaveBeenCalledWith(expect.objectContaining({ detail: expect.objectContaining({ message: expect.stringContaining('henüz yüklenemedi') }) }));
        // It only reads again, nothing is written.
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
        vi.unstubAllGlobals();
    });

    it('keeps the saved choices while sign-in is still being checked', () => {
        renderHook(() => useNotificationPreferences(null, false));
        expect(mockClearNotificationStorage).not.toHaveBeenCalled();
    });

    it('logs non-abort errors', async () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const user = makeUser();

        (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('network fail'));

        renderHook(() => useNotificationPreferences(user));

        await waitFor(() => {
            expect(consoleSpy).toHaveBeenCalledWith(
                'Notification preferences load error:',
                expect.any(Error)
            );
        });

        consoleSpy.mockRestore();
    });

    it('keeps what the fan changed before the saved choices arrived', async () => {
        let answer!: (value: unknown) => void;
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
        const user = makeUser();
        const { result } = renderHook(() => useNotificationPreferences(user));
        act(() => { result.current.openDraft(); });
        const wasOn = result.current.currentDraftOptions.threeHours;
        act(() => { result.current.toggleOption('threeHours'); });
        await act(async () => { answer({ ok: true, status: 200, json: async () => ({ options: { generalNotifications: true, threeHours: wasOn, transfers: false } }) }); });
        expect(result.current.hasActiveNotifications).toBe(true);
        expect(result.current.currentDraftOptions).toMatchObject({ threeHours: !wasOn, generalNotifications: true, transfers: false });
    });

    it('leaves a new account on the defaults it can save', async () => {
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, status: 404 });
        const user = makeUser();
        const { result } = renderHook(() => useNotificationPreferences(user));
        act(() => { result.current.openDraft(); });
        const defaults = result.current.currentDraftOptions;
        await act(async () => {});
        expect(result.current.currentDraftOptions).toEqual(defaults);
        expect(result.current.hasDraftChanges).toBe(true);
    });
});
