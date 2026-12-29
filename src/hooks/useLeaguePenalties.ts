import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { LeaguePenalties } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** This league season's penalties, read again every morning. */
export const useLeaguePenalties = (): LeaguePenalties | null => {
    const [data, setData] = useState<LeaguePenalties | null>(null);

    useEffect(() => onValue(ref(database, 'cache/leaguePenalties'), (snapshot) => {
        const value = snapshot.val() as LeaguePenalties | null;
        setData(value?.seasonStartYear === getCurrentSeasonStartYear() && Array.isArray(value.penalties) ? value : null);
    }, () => setData(null)), []);

    return data;
};
