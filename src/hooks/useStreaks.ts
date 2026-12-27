import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { Streaks } from '../types';

/** Fenerbahçe's running streaks, counted again every morning. */
export const useStreaks = (): Streaks | null => {
    const [streaks, setStreaks] = useState<Streaks | null>(null);

    useEffect(() => onValue(ref(database, 'cache/streaks'), (snapshot) => {
        const value = snapshot.val() as Streaks | null;
        setStreaks(Array.isArray(value?.streaks) ? value : null);
    }, () => setStreaks(null)), []);

    return streaks;
};
