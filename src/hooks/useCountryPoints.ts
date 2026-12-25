import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { CountryPoints } from '../types';

/** The UEFA country ranking. It only exists for the running season. */
export const useCountryPoints = (enabled: boolean, seasonStartYear: number): CountryPoints | null => {
    const [points, setPoints] = useState<CountryPoints | null>(null);

    useEffect(() => {
        if (!enabled) return;
        return onValue(ref(database, 'cache/countryPoints'), (snapshot) => {
            const value = snapshot.val() as CountryPoints | null;
            setPoints(Array.isArray(value?.ranking) ? value : null);
        }, () => setPoints(null));
    }, [enabled]);

    return enabled && points?.seasonStartYear === seasonStartYear ? points : null;
};
