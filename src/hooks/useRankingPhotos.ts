import { useCallback, useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import { BACKEND_URL } from '../services/api/base';

/** Looks up a stored photo by ESPN player id, for players of other clubs in the rankings. */
export const useRankingPhotos = () => {
    const [imageIds, setImageIds] = useState<Record<string, string | number>>({});

    useEffect(() => onValue(ref(database, 'cache/rankingPhotos'), (snapshot) => {
        setImageIds((snapshot.val() as Record<string, string | number> | null) ?? {});
    }, () => setImageIds({})), []);

    return useCallback((playerId: string): string | null => (
        imageIds[playerId] ? `${BACKEND_URL}/player-image/${imageIds[playerId]}` : null
    ), [imageIds]);
};
