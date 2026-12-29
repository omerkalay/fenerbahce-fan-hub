import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { LeagueKeeper, LeagueKeepers } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** This season's league keepers, the best save rate first. Counted again every morning. */
export const useLeagueKeepers = (): LeagueKeeper[] => {
    const [keepers, setKeepers] = useState<LeagueKeeper[]>([]);

    useEffect(() => onKeptValue('cache/leagueKeepers', (snapshot) => {
        const value = snapshot.val() as LeagueKeepers | null;
        setKeepers(value?.seasonStartYear === getCurrentSeasonStartYear() && Array.isArray(value.keepers) ? value.keepers : []);
    }, () => setKeepers([])), []);

    return keepers;
};
