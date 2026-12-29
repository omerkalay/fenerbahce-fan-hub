import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { Transfer } from '../types';
import { readDeviceCopy, saveDeviceCopy } from '../utils/deviceCopy';

type Moves = Record<string, Transfer>;

interface StoredTransfers {
    /** Null until the first morning refresh has run. */
    moves: Moves | null;
    /** When this was read, so that a page left open moves on with the daily refresh. */
    readAt: number;
}

const COPY_NAME = 'transfers';

/** The saved comings and goings, renewed every morning. */
export const useTransfers = (): StoredTransfers => {
    const [stored, setStored] = useState<StoredTransfers>(() => ({ moves: readDeviceCopy<Moves>(COPY_NAME), readAt: Date.now() }));

    useEffect(() => onValue(ref(database, 'cache/transfers'), (snapshot) => {
        const value = snapshot.val() as { moves?: Moves } | null;
        // The database leaves out an empty list.
        const moves = value ? value.moves ?? {} : null;
        setStored({ moves, readAt: Date.now() });
        saveDeviceCopy(COPY_NAME, moves);
    }, () => undefined), []);

    return stored;
};
