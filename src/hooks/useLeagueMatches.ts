import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { LeagueMatches } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** What this league season's match pages tell, read again every morning. */
export const useLeagueMatches = (): LeagueMatches | null => {
    const [data, setData] = useState<LeagueMatches | null>(null);

    useEffect(() => onKeptValue('cache/leagueMatches', (snapshot) => {
        const value = snapshot.val() as LeagueMatches | null;
        setData(value?.seasonStartYear === getCurrentSeasonStartYear() ? value : null);
    }, () => setData(null)), []);

    return data;
};
