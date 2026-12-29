import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { Streaks } from '../types';

/** Fenerbahçe's running streaks, counted again every morning. */
export const useStreaks = (): Streaks | null => {
    const [streaks, setStreaks] = useState<Streaks | null>(null);

    useEffect(() => onKeptValue('cache/streaks', (snapshot) => {
        const value = snapshot.val() as Streaks | null;
        setStreaks(Array.isArray(value?.streaks) ? value : null);
    }, () => setStreaks(null)), []);

    return streaks;
};
