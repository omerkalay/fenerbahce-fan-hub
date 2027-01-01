import type { NotificationOptions } from '../types';
import { deviceStorage } from './deviceStorage';
import { normalizeOptions, createEmptyOptions } from './notificationHelpers';

const OPTIONS_KEY = 'fb_notification_options';
const ACTIVE_KEY = 'fb_has_notifications';
// Always this device's own token. The older 'fb_fcm_token' key could hold the
// token of the fan's other device, so it is no longer read.
export const FCM_TOKEN_KEY = 'fb_device_fcm_token';

export const loadSavedOptions = (): NotificationOptions => {
    const saved = deviceStorage.getItem(OPTIONS_KEY);
    if (saved) {
        try {
            return normalizeOptions(JSON.parse(saved));
        } catch {
            return createEmptyOptions();
        }
    }
    return createEmptyOptions();
};

export const loadHasNotifications = (): boolean =>
    deviceStorage.getItem(ACTIVE_KEY) === 'true';

export const persistOptions = (options: NotificationOptions, hasActive: boolean): void => {
    if (hasActive) {
        deviceStorage.setItem(ACTIVE_KEY, 'true');
        deviceStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
    } else {
        deviceStorage.removeItem(ACTIVE_KEY);
        deviceStorage.removeItem(OPTIONS_KEY);
    }
};

export const clearNotificationStorage = (): void => {
    deviceStorage.removeItem(ACTIVE_KEY);
    deviceStorage.removeItem(OPTIONS_KEY);
};

export const loadFcmToken = (): string | null =>
    deviceStorage.getItem(FCM_TOKEN_KEY);

export const persistFcmToken = (token: string): void =>
    deviceStorage.setItem(FCM_TOKEN_KEY, token);

export const clearFcmToken = (): void =>
    deviceStorage.removeItem(FCM_TOKEN_KEY);

export const loadSavedOptionsRaw = (): NotificationOptions | null => {
    const saved = deviceStorage.getItem(OPTIONS_KEY);
    if (!saved) return null;
    try {
        return normalizeOptions(JSON.parse(saved));
    } catch {
        return null;
    }
};
