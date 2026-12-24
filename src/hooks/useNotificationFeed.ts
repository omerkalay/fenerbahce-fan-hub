import { useCallback, useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { useAuth } from '../contexts/authContextDef';
import { database } from '../firebase';
import { closeListedNotifications, showAppBadge } from '../utils/appBadge';
import { isMemberFeedItem, listFeedItems, loadFeedSeenAt, persistFeedSeenAt } from '../utils/notificationFeed';

/** The shared "Bildirimler" list, what of it this device has not read, and the app icon's number. */
const useNotificationFeed = () => {
    const { user, loading: authLoading } = useAuth();
    const uid = user?.uid;
    const [stored, setStored] = useState<unknown>(undefined);
    /** Rows about shares, which only signed-in fans may read. */
    const [memberStored, setMemberStored] = useState<unknown>(undefined);
    const [now, setNow] = useState(() => Date.now());
    const [seenAt, setSeenAt] = useState(loadFeedSeenAt);
    const [predictedMatchId, setPredictedMatchId] = useState<string | null>(null);

    useEffect(() => onValue(ref(database, 'notificationFeed/items'), (snapshot) => {
        setNow(Date.now());
        setStored(snapshot.val());
    }, (loadError) => {
        console.error('Notification list could not be loaded:', loadError);
    }), []);

    useEffect(() => {
        if (!uid) return;
        const unsubscribe = onValue(ref(database, 'notificationFeed/memberItems'), (snapshot) => {
            setNow(Date.now());
            setMemberStored(snapshot.val());
        }, (loadError) => {
            console.error('Share notifications could not be loaded:', loadError);
            setMemberStored(null);
        });
        return () => {
            unsubscribe();
            setMemberStored(undefined);
        };
    }, [uid]);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    const listed = useMemo(() => listFeedItems({
        ...(stored as object | null), ...(memberStored as object | null)
    }, now).filter((item) => uid || !isMemberFeedItem(item)), [memberStored, now, stored, uid]);

    // The reminder goes away once the fan has made that prediction.
    const reminderMatchId = listed.find((item) => item.kind === 'prediction')?.matchId;
    useEffect(() => {
        if (!uid || !reminderMatchId) return;
        return onValue(ref(database, `predictions/matches/${reminderMatchId}/entries/${uid}`), (snapshot) => {
            setPredictedMatchId(snapshot.val() ? reminderMatchId : null);
        }, () => setPredictedMatchId(null));
    }, [reminderMatchId, uid]);

    const items = useMemo(() => listed.filter((item) => (
        item.kind !== 'prediction' || !uid || item.matchId !== predictedMatchId
    )), [listed, predictedMatchId, uid]);

    const loaded = stored !== undefined && !authLoading && (!uid || memberStored !== undefined);
    const newestAt = listed[0]?.at ?? 0;
    // On the first visit nothing counts as missed; the dot waits for the next news.
    useEffect(() => {
        if (!loaded || seenAt !== null) return;
        persistFeedSeenAt(newestAt);
        setSeenAt(newestAt);
    }, [loaded, newestAt, seenAt]);

    const unreadKey = seenAt === null ? '' : items.filter((item) => item.at > seenAt).map((item) => item.id).join(' ');
    const unreadIds = useMemo(() => (unreadKey ? unreadKey.split(' ') : []), [unreadKey]);

    useEffect(() => {
        if (loaded) void showAppBadge(unreadIds);
    }, [loaded, unreadIds]);

    const markRead = useCallback(() => {
        setSeenAt((current) => {
            const next = Math.max(current ?? 0, newestAt);
            persistFeedSeenAt(next);
            return next;
        });
        void closeListedNotifications();
    }, [newestAt]);

    return { items, now, unreadIds, markRead };
};

export default useNotificationFeed;
