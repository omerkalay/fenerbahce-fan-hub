import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { LeagueMatches } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** What this league season's match pages tell, read again every morning. */
export const useLeagueMatches = (): LeagueMatches | null => {
    const [data, setData] = useState<LeagueMatches | null>(null);

    useEffect(() => onValue(ref(database, 'cache/leagueMatches'), (snapshot) => {
        const value = snapshot.val() as LeagueMatches | null;
        setData(value?.seasonStartYear === getCurrentSeasonStartYear() ? value : null);
    }, () => setData(null)), []);

    return data;
};
