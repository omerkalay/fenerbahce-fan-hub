import { useEffect, useState } from 'react';
import { get, ref } from 'firebase/database';
import { database } from '../firebase';
import { RANK_ROUNDS, type RankRoundId } from '../utils/rankPredictions';

/** What the fan answered to "Bu sezon kaçıncı oluruz?", read once. */
export const useRankGuesses = (uid: string, seasonStartYear: number, enabled: boolean): Array<{ round: RankRoundId; rank: number }> => {
    const [guesses, setGuesses] = useState<Array<{ round: RankRoundId; rank: number }>>([]);

    useEffect(() => {
        if (!enabled) return;
        let active = true;
        void Promise.all(RANK_ROUNDS.map(async ({ id }) => {
            const entry = await get(ref(database, `predictions/rank/${seasonStartYear}/rounds/${id}/entries/${uid}`)).catch(() => null);
            return { round: id, rank: Number(entry?.val()?.rank) || 0 };
        })).then((answers) => {
            if (active) setGuesses(answers.filter(({ rank }) => rank > 0));
        });
        return () => { active = false; };
    }, [enabled, seasonStartYear, uid]);

    return guesses;
};
