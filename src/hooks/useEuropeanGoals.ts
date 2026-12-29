import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { EuropeanGoalMatch, EuropeanGoals } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** This season's European matches with their goals, oldest first. */
export const useEuropeanGoals = (): EuropeanGoalMatch[] => {
    const [matches, setMatches] = useState<EuropeanGoalMatch[]>([]);

    useEffect(() => onKeptValue('cache/europeanGoals', (snapshot) => {
        const value = snapshot.val() as EuropeanGoals | null;
        setMatches(value?.seasonStartYear === getCurrentSeasonStartYear() && Array.isArray(value.matches) ? value.matches : []);
    }, () => setMatches([])), []);

    return matches;
};
