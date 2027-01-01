import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { Transfer } from '../types';
import { readDeviceCopy, saveDeviceCopy } from '../utils/deviceCopy';

type Moves = Record<string, Transfer>;

const COPY_NAME = 'transfers';

/** The saved comings and goings, renewed every morning. Null until the first refresh has run. */
export const useTransfers = (): Moves | null => {
    const [moves, setMoves] = useState<Moves | null>(() => readDeviceCopy<Moves>(COPY_NAME));

    useEffect(() => onValue(ref(database, 'cache/transfers'), (snapshot) => {
        const value = snapshot.val() as { moves?: Moves } | null;
        // The database leaves out an empty list.
        const saved = value ? value.moves ?? {} : null;
        setMoves(saved);
        saveDeviceCopy(COPY_NAME, saved);
    }, () => undefined), []);

    return moves;
};
