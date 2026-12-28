import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { EuropeanGoalMatch, EuropeanGoals } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** This season's European matches with their goals, oldest first. */
export const useEuropeanGoals = (): EuropeanGoalMatch[] => {
    const [matches, setMatches] = useState<EuropeanGoalMatch[]>([]);

    useEffect(() => onValue(ref(database, 'cache/europeanGoals'), (snapshot) => {
        const value = snapshot.val() as EuropeanGoals | null;
        setMatches(value?.seasonStartYear === getCurrentSeasonStartYear() && Array.isArray(value.matches) ? value.matches : []);
    }, () => setMatches([])), []);

    return matches;
};
