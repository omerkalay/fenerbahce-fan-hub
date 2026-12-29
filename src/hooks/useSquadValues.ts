import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import type { SquadValues } from '../types';

/** Squad values of the league's clubs and of opponents, renewed about once a month. */
export const useSquadValues = (enabled = true): SquadValues | null => {
    const [values, setValues] = useState<SquadValues | null>(null);

    useEffect(() => {
        if (!enabled) return;
        return onKeptValue('cache/squadValues', (snapshot) => {
            setValues(snapshot.val() as SquadValues | null);
        }, () => setValues(null));
    }, [enabled]);

    return values;
};
