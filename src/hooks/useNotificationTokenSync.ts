import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { BACKEND_URL } from '../services/api';
import { normalizeOptions, acquireFcmToken } from '../utils/notificationHelpers';
import { takeSettingsTurn } from '../utils/settingsTurn';
import useNotificationPermission from './useNotificationPermission';
import { loadFcmToken, loadSavedOptionsRaw, persistFcmToken } from '../utils/notificationStorage';

/** Without these no push can arrive, whatever was registered here before. */
const canReceivePushes = () => 'serviceWorker' in navigator && 'PushManager' in window;

/**
 * Syncs the FCM token with the backend when active notifications exist
 * and the locally-stored token differs from the current browser token.
 * Returns the token on record when this device could not be registered, and
 * renders again once it is.
 */
const useNotificationTokenSync = (
    hasActiveNotifications: boolean,
    user: User | null,
    enabled = true,
): { storedToken: string | null } | null => {
    const [failure, setFailure] = useState<{ storedToken: string | null } | null>(null);
    const [, setSavedToken] = useState<string | null>(null);
    const permission = useNotificationPermission();

    useEffect(() => {
        setFailure(null);
        if (!enabled || !hasActiveNotifications) return;

        const abortController = new AbortController();

        const syncToken = async () => {
            let storedToken = loadFcmToken();
            let currentToken: string | null = null;
            let turn: ReturnType<typeof takeSettingsTurn> | null = null;
            try {
                if (permission !== 'granted') return;
                if (!canReceivePushes()) throw new Error('No push support in this browser');

                currentToken = await acquireFcmToken();
                if (abortController.signal.aborted) return;
                if (!currentToken) throw new Error('No token from Firebase Messaging');
                if (currentToken === storedToken) return;

                // The fan may be saving right now; that registers this device too.
                turn = takeSettingsTurn();
                await turn.ready;
                if (abortController.signal.aborted) return;
                storedToken = loadFcmToken();
                if (currentToken === storedToken) return;

                const savedOptions = loadSavedOptionsRaw();
                if (!savedOptions || !user) return;

                const options = normalizeOptions(savedOptions);
                const idToken = await user.getIdToken();
                if (abortController.signal.aborted) return;

                const response = await fetch(`${BACKEND_URL}/reminder`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${idToken}`
                    },
                    body: JSON.stringify({
                        fcmToken: currentToken,
                        oldFcmToken: storedToken || undefined,
                        multiDevice: true,
                        options
                    }),
                    signal: abortController.signal
                });

                if (!response.ok) {
                    throw new Error(`Backend error: ${response.status}`);
                }

                // Final guard before persisting locally
                if (abortController.signal.aborted) return;
                persistFcmToken(currentToken);
                setSavedToken(currentToken);
            } catch (err) {
                if ((err as Error).name === 'AbortError') return;
                console.error('FCM token sync error:', err);
                // A device on record stays so while its token cannot be read.
                if (!abortController.signal.aborted && (currentToken || !storedToken || !canReceivePushes())) setFailure({ storedToken });
            } finally {
                turn?.done();
            }
        };

        syncToken();

        return () => { abortController.abort(); };
    }, [enabled, hasActiveNotifications, permission, user]);

    return failure;
};

export default useNotificationTokenSync;
