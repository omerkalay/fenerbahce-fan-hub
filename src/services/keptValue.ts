import { onValue, ref, type DataSnapshot } from 'firebase/database';
import { database } from '../firebase';

/** Long enough to look at another page and come back. */
const KEEP_MS = 5 * 60_000;

const resting = new Map<string, () => void>();

/**
 * Listens like onValue, but stays connected for a few minutes after the page is left.
 * Coming back then shows the value at once, still up to date, without downloading it again.
 */
export const onKeptValue = (
    path: string,
    onData: (snapshot: DataSnapshot) => void,
    onError?: (error: Error) => void
): (() => void) => {
    const stop = onValue(ref(database, path), onData, onError);

    return () => {
        // The resting listener joins before this one leaves, so the connection never closes in between.
        const previous = resting.get(path);
        const stopResting = onValue(ref(database, path), () => undefined, () => undefined);
        const end = () => {
            window.clearTimeout(timer);
            stopResting();
            if (resting.get(path) === end) resting.delete(path);
        };
        const timer = window.setTimeout(end, KEEP_MS);
        resting.set(path, end);
        previous?.();
        stop();
    };
};
