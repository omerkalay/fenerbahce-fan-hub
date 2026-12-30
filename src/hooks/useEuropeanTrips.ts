import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { EuropeanTrips } from '../types';

/** The cities of our European away matches, read again every morning. */
export const useEuropeanTrips = (): EuropeanTrips | null => {
    const [trips, setTrips] = useState<EuropeanTrips | null>(null);

    useEffect(() => onKeptValue('cache/europeanTrips', (snapshot) => {
        const value = snapshot.val() as EuropeanTrips | null;
        setTrips(Array.isArray(value?.cities) ? value : null);
    }, () => setTrips(null)), []);

    return trips;
};
