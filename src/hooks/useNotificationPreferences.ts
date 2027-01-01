import { useState, useEffect, useRef } from 'react';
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
import useNotificationPermission, { requestNotificationPermission } from './useNotificationPermission';
import useNotificationTokenSync from './useNotificationTokenSync';
import { atMost, takeSettingsTurn } from '../utils/settingsTurn';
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

type OptionKey = keyof NotificationOptions;

/** The choices a fan has already changed, on top of what the server has for the account. */
const mergeDraft = (draft: NotificationOptions, start: NotificationOptions, saved: NotificationOptions): NotificationOptions => ({
    ...saved,
    ...Object.fromEntries((Object.keys(draft) as OptionKey[])
        .filter((key) => draft[key] !== start[key])
        .map((key) => [key, draft[key]]))
});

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
    /** What the open draft started from. */
    const draftStartRef = useRef<NotificationOptions>(selectedOptions);
    const serverLoaded = Boolean(user && loadedUid === user.uid);

    // Choices of one fan never carry over to the next account.
    const uid = user?.uid;
    useEffect(() => { setDraftOptions(null); }, [uid]);

    // Load server preferences when user changes
    useEffect(() => {
        if (!enabled) return;

        const abortController = new AbortController();

        /** The settings can be open before the answer is in; what the fan chose there stays. */
        const keepDraft = (saved: NotificationOptions) => {
            const start = draftStartRef.current;
            draftStartRef.current = saved;
            setDraftOptions((draft) => draft && mergeDraft(draft, start, saved));
        };

        const clearLocalState = () => {
            setSelectedOptions(createEmptyOptions());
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
                    keepDraft(createDefaultOptions());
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
                keepDraft(enabledCount > 0 ? serverOptions : createDefaultOptions());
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

    const permission = useNotificationPermission();
    // The token is read on every render, because saving again records a new one.
    const storedToken = loadFcmToken();
    const isUnregistered = Boolean(syncFailure) && storedToken === syncFailure?.storedToken;
    const isDeviceOff = hasActiveNotifications && serverLoaded && (permission !== 'granted' || isUnregistered);

    const toggleOption = (optionId: keyof NotificationOptions) => {
        if (!draftOptions) draftStartRef.current = selectedOptions;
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
        const start = hasActiveNotifications ? { ...selectedOptions } : createDefaultOptions();
        draftStartRef.current = start;
        setDraftOptions(start);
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
        // Taken before the permission question, whose answer starts the silent registration.
        const turn = takeSettingsTurn();

        try {
            if (!isDisablingAll) {
                try {
                    if (!('Notification' in window)) {
                        showSiteNotice('Bu tarayıcı bildirimleri desteklemiyor.');
                        return false;
                    }

                    const permission = await requestNotificationPermission();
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
                await atMost(turn.ready);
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
            turn.done();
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
