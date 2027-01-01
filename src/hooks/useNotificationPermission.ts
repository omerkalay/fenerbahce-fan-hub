import { useSyncExternalStore } from 'react';

const ASKED_EVENT = 'fb-notification-permission';

const readPermission = (): NotificationPermission | null => ('Notification' in window ? Notification.permission : null);

const subscribe = (onChange: () => void) => {
    // Coming back from the browser's settings shows the page again or focuses it.
    document.addEventListener('visibilitychange', onChange);
    window.addEventListener('focus', onChange);
    window.addEventListener(ASKED_EVENT, onChange);
    return () => {
        document.removeEventListener('visibilitychange', onChange);
        window.removeEventListener('focus', onChange);
        window.removeEventListener(ASKED_EVENT, onChange);
    };
};

/** Asks the fan, and tells the hooks below about the answer. */
export const requestNotificationPermission = async (): Promise<NotificationPermission> => {
    const permission = await Notification.requestPermission();
    window.dispatchEvent(new Event(ASKED_EVENT));
    return permission;
};

/** The notification permission as it is now; null where the browser has none. */
const useNotificationPermission = () => useSyncExternalStore(subscribe, readPermission);

export default useNotificationPermission;
