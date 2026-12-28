import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { SquadValues } from '../types';

/** Squad values of the league's clubs and of opponents, renewed about once a month. */
export const useSquadValues = (enabled = true): SquadValues | null => {
    const [values, setValues] = useState<SquadValues | null>(null);

    useEffect(() => {
        if (!enabled) return;
        return onValue(ref(database, 'cache/squadValues'), (snapshot) => {
            setValues(snapshot.val() as SquadValues | null);
        }, () => setValues(null));
    }, [enabled]);

    return values;
};
