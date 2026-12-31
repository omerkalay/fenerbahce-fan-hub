import { useState, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { BACKEND_URL } from '../services/api';
import type { NotificationOptions } from '../types';
import {
    createEmptyOptions,
    createDefaultOptions,
    normalizeOptions,
    countEnabledOptions,
    countMatchOptions,
    acquireFcmToken
} from '../utils/notificationHelpers';
import {
    loadSavedOptions,
    loadHasNotifications,
    persistOptions,
    clearNotificationStorage,
    loadFcmToken,
    persistFcmToken,
    clearFcmToken
} from '../utils/notificationStorage';
import useNotificationTokenSync from './useNotificationTokenSync';
import { showSiteNotice } from '../utils/siteNotice';

export interface NotificationPreferencesState {
    selectedOptions: NotificationOptions;
    draftOptions: NotificationOptions | null;
    currentDraftOptions: NotificationOptions;
    hasDraftChanges: boolean;
    draftMatchCount: number;
    draftGeneralCount: number;
    hasActiveNotifications: boolean;
    /** Notifications are on for the account, but this device may not show them or could not be registered. */
    isDeviceOff: boolean;
    isSaving: boolean;
    toggleOption: (optionId: keyof NotificationOptions) => void;
    openDraft: () => void;
    closeDraft: () => void;
    saveNotifications: () => Promise<boolean>;
}

const useNotificationPreferences = (
    user: User | null,
    enabled = true,
): NotificationPreferencesState => {
    const [isSaving, setIsSaving] = useState(false);
    const [selectedOptions, setSelectedOptions] = useState<NotificationOptions>(loadSavedOptions);
    const [draftOptions, setDraftOptions] = useState<NotificationOptions | null>(null);
    const [hasActiveNotifications, setHasActiveNotifications] = useState(loadHasNotifications);

    const [loadedUid, setLoadedUid] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const serverLoaded = Boolean(user && loadedUid === user.uid);

    // Load server preferences when user changes
    useEffect(() => {
        if (!enabled) return;

        const abortController = new AbortController();

        const clearLocalState = () => {
            setSelectedOptions(createEmptyOptions());
            setDraftOptions(null);
            setHasActiveNotifications(false);
            clearNotificationStorage();
        };

        const loadServerPreferences = async () => {
            if (!user) {
                setLoadedUid(null);
                clearLocalState();
                return;
            }

            try {
                const idToken = await user.getIdToken();
                const response = await fetch(`${BACKEND_URL}/reminder`, {
                    headers: {
                        Authorization: `Bearer ${idToken}`
                    },
                    signal: abortController.signal
                });

                if (response.status === 404) {
                    if (abortController.signal.aborted) return;
                    clearLocalState();
                    setLoadedUid(user.uid);
                    return;
                }

                if (!response.ok) {
                    throw new Error(`Backend error: ${response.status}`);
                }

                const result = await response.json();

                // Guard: don't update state if effect was cleaned up during async work
                if (abortController.signal.aborted) return;

                const serverOptions = normalizeOptions(result.options);
                const enabledCount = countEnabledOptions(serverOptions);

                setSelectedOptions(serverOptions);
                setDraftOptions(null);
                setHasActiveNotifications(enabledCount > 0);
                persistOptions(serverOptions, enabledCount > 0);

                // Forget a token the server no longer has, so this device registers itself again.
                const serverTokens: unknown[] = Array.isArray(result.fcmTokens) ? result.fcmTokens : [result.fcmToken];
                if (!serverTokens.includes(loadFcmToken())) clearFcmToken();
                setLoadedUid(user.uid);
            } catch (err) {
                if ((err as Error).name === 'AbortError') return;
                console.error('Notification preferences load error:', err);
            }
        };

        loadServerPreferences();

        return () => { abortController.abort(); };
    }, [enabled, user, loadAttempt]);

    // Sync the token only after the saved choices are known, never from an older local copy.
    const syncFailure = useNotificationTokenSync(hasActiveNotifications, user, enabled && serverLoaded);

    // Read on every render: the browser does not tell when the permission changes, and saving again records a new token.
    const isUnregistered = Boolean(syncFailure) && loadFcmToken() === syncFailure?.storedToken;
    const isDeviceOff = hasActiveNotifications && serverLoaded && 'Notification' in window
        && (Notification.permission !== 'granted' || isUnregistered);

    const toggleOption = (optionId: keyof NotificationOptions) => {
        setDraftOptions((previous) => {
            const base = previous ?? selectedOptions;
            return {
                ...base,
                [optionId]: !base?.[optionId]
            };
        });
    };

    const openDraft = () => {
        // A fan without any active notification starts from the defaults;
        // anyone else sees exactly what they saved.
        setDraftOptions(hasActiveNotifications ? { ...selectedOptions } : createDefaultOptions());
    };

    const closeDraft = () => {
        setDraftOptions(null);
    };

    const currentDraftOptions = draftOptions ?? selectedOptions;
    const hasDraftChanges = JSON.stringify(currentDraftOptions) !== JSON.stringify(selectedOptions);
    const draftMatchCount = countMatchOptions(currentDraftOptions);
    const draftGeneralCount = [currentDraftOptions.generalNotifications, currentDraftOptions.shares].filter(Boolean).length;

    const saveNotifications = async (): Promise<boolean> => {
        if (isSaving) return false;
        if (user && !serverLoaded) {
            // Saving now could replace the fan's real choices with the defaults on screen.
            setLoadAttempt((attempt) => attempt + 1);
            showSiteNotice('Kayıtlı bildirim ayarların henüz yüklenemedi. Birazdan tekrar dene.');
            return false;
        }

        setIsSaving(true);
        const optionsToSave = normalizeOptions(currentDraftOptions);
        const count = Object.entries(optionsToSave).filter(([key, value]) => key !== 'updatedAt' && value).length;
        const isDisablingAll = count === 0;
        const previousToken = loadFcmToken();
        let token = previousToken;

        try {
            if (!isDisablingAll) {
                try {
                    if (!('Notification' in window)) {
                        showSiteNotice('Bu tarayıcı bildirimleri desteklemiyor.');
                        return false;
                    }

                    const permission = await Notification.requestPermission();
                    if (permission !== 'granted') {
                        showSiteNotice('Bildirim izni kapalı. Tarayıcı ayarlarından açabilirsin.');
                        return false;
                    }

                    token = await acquireFcmToken();
                    if (!token) {
                        throw new Error('Firebase Messaging başlatılamadı');
                    }
                } catch (err) {
                    console.error('Notification token acquisition failed:', err);
                    showSiteNotice('Bildirimler açılamadı. Tekrar dene.');
                    return false;
                }
            }

            let topicSyncPending = false;
            if (user && (token || isDisablingAll)) {
                const oldFcmToken = previousToken && previousToken !== token ? previousToken : undefined;
                const idToken = await user.getIdToken();
                const response = await fetch(`${BACKEND_URL}/reminder`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${idToken}`
                    },
                    body: JSON.stringify({
                        ...(token ? { fcmToken: token, oldFcmToken, multiDevice: true } : {}),
                        options: optionsToSave
                    })
                });

                if (!response.ok) {
                    throw new Error(`Backend error: ${response.status}`);
                }

                const result = await response.json();
                console.log('Backend response:', result);
                topicSyncPending = !!result.topicSyncPending;

                if (token && token !== previousToken) {
                    persistFcmToken(token);
                }
            } else if (!isDisablingAll) {
                showSiteNotice('Bildirimler açılamadı. Tekrar dene.');
                return false;
            }

            const syncNote = topicSyncPending ? ' Duyuru ayarın birazdan güncellenir.' : '';
            if (count === 0) {
                setHasActiveNotifications(false);
                persistOptions(optionsToSave, false);
                showSiteNotice('Bütün bildirimler kapatıldı.' + syncNote);
            } else {
                setHasActiveNotifications(true);
                persistOptions(optionsToSave, true);
                showSiteNotice(`Kaydedildi, ${count} bildirim açık.` + syncNote);
            }

            setSelectedOptions(optionsToSave);
            setDraftOptions(null);
            return true;
        } catch (saveError) {
            console.error('Notification preference save failed:', saveError);
            showSiteNotice('Kaydedilemedi. İnternetini kontrol edip tekrar dene.');
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    return {
        selectedOptions,
        draftOptions,
        currentDraftOptions,
        hasDraftChanges,
        draftMatchCount,
        draftGeneralCount,
        hasActiveNotifications,
        isDeviceOff,
        isSaving,
        toggleOption,
        openDraft,
        closeDraft,
        saveNotifications
    };
};

export default useNotificationPreferences;
