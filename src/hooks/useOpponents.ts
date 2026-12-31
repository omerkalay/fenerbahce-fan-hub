import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { OpponentRecord } from '../types';

/** Every club Fenerbahçe has met with the record against it, counted again every morning. */
export const useOpponents = (): OpponentRecord[] => {
    const [clubs, setClubs] = useState<OpponentRecord[]>([]);

    useEffect(() => onKeptValue('cache/opponents/clubs', (snapshot) => {
        const value = snapshot.val() as OpponentRecord[] | null;
        setClubs(Array.isArray(value) ? value : []);
    }, () => setClubs([])), []);

    return clubs;
};
