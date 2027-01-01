import { useCallback, useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { XiPredictionEntry } from '../types';

/**
 * The fan's own eleven for a match, also when it is changed on another device.
 * It is kept with its path, so nobody sees the eleven of the account before.
 */
export const useOwnXiPrediction = (matchId: string | null, uid: string | undefined) => {
    const path = matchId && uid ? `predictions/xi/matches/${matchId}/entries/${uid}` : null;
    const [own, setOwn] = useState<{ path: string; entry: XiPredictionEntry | null } | null>(null);

    useEffect(() => {
        if (!path) {
            setOwn(null);
            return;
        }
        return onValue(ref(database, path), (snapshot) => {
            setOwn({ path, entry: snapshot.val() as XiPredictionEntry | null });
        }, (loadError) => {
            console.error('Own XI prediction lookup failed:', loadError);
            setOwn(null);
        });
    }, [path]);

    const setEntry = useCallback((entry: XiPredictionEntry) => {
        if (path) setOwn({ path, entry });
    }, [path]);

    return { entry: own && own.path === path ? own.entry : null, setEntry };
};
