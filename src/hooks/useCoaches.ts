import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { CoachRecord } from '../types';

/** Fenerbahçe's coaches with their matches, the newest first, counted again every morning. */
export const useCoaches = (): CoachRecord[] => {
    const [coaches, setCoaches] = useState<CoachRecord[]>([]);

    useEffect(() => onKeptValue('cache/coaches/coaches', (snapshot) => {
        const value = snapshot.val() as CoachRecord[] | null;
        setCoaches(Array.isArray(value) ? value : []);
    }, () => setCoaches([])), []);

    return coaches;
};
