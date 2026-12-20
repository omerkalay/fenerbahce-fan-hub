import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { MotmResultSummary } from '../types';

/** Recorded man-of-the-match winners keyed by ESPN match id. */
export function useMotmResults(enabled = true): Record<string, MotmResultSummary> {
    const [results, setResults] = useState<Record<string, MotmResultSummary>>({});

    useEffect(() => {
        if (!enabled) return;
        return onValue(
            ref(database, 'motm/results'),
            (snapshot) => setResults((snapshot.val() as Record<string, MotmResultSummary> | null) || {}),
            (error) => {
                console.error('Man of the match results could not be loaded:', error);
                setResults({});
            }
        );
    }, [enabled]);

    return results;
}
