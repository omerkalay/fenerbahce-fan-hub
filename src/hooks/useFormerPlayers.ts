import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { FormerPlayer, FormerPlayers } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';

/** Players who left and how their league season goes. Read again every morning. */
export const useFormerPlayers = (): FormerPlayer[] => {
    const [players, setPlayers] = useState<FormerPlayer[]>([]);

    useEffect(() => onValue(ref(database, 'cache/formerPlayers'), (snapshot) => {
        const value = snapshot.val() as FormerPlayers | null;
        setPlayers(value?.seasonStartYear === getCurrentSeasonStartYear() && Array.isArray(value.players) ? value.players : []);
    }, () => setPlayers([])), []);

    return players;
};
