import { useEffect } from 'react';

export function useForegroundMessaging(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let unsubscribe: (() => void) | undefined;
    const setupForegroundMessaging = async () => {
      try {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;

        const { getFirebaseMessaging } = await import('../firebase');
        const { onMessage } = await import('firebase/messaging');
        const messaging = await getFirebaseMessaging();
        if (!messaging) return;

        unsubscribe = onMessage(messaging, async (payload) => {
          console.log('📩 Foreground message:', payload);
          const title = payload.notification?.title || payload.data?.title;
          const body = payload.notification?.body || payload.data?.body || '';
          if (title) {
            // Phones only allow notifications through the service worker, whose
            // click handler also opens the right page.
            try {
              const registration = await navigator.serviceWorker.ready;
              await registration.showNotification(title, {
                body,
                icon: `${import.meta.env.BASE_URL}pwa-192.png`,
                data: { url: payload.data?.url, feedId: payload.data?.feedId }
              });
            } catch (err) {
              console.error('Foreground notification could not be shown:', err);
            }
          }
        });
      } catch (err) {
        console.error('Foreground messaging setup error:', err);
      }
    };

    setupForegroundMessaging();
    return () => { if (unsubscribe) unsubscribe(); };
  }, [enabled]);
}
