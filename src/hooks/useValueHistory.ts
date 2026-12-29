import { useEffect, useState } from 'react';
import { onKeptValue } from '../services/keptValue';
import { listMonthlyValues, type MonthlyValue } from '../utils/marketValue';

const NONE: MonthlyValue[] = [];

/** A player's market value month by month, by SofaScore player id. It grows by itself with each squad refresh. */
export const useValueHistory = (playerId: string | number | null | undefined): MonthlyValue[] => {
    const [values, setValues] = useState(NONE);

    useEffect(() => {
        setValues(NONE);
        if (playerId == null) return;
        return onKeptValue(`cache/valueHistory/players/${playerId}`, (snapshot) => {
            setValues(listMonthlyValues(snapshot.val() as Record<string, number> | null));
        }, () => setValues(NONE));
    }, [playerId]);

    return values;
};
