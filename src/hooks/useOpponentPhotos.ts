import { useCallback, useEffect, useState } from 'react';
import { fetchOpponentPlayers } from '../services/api';
import { findOpponentPhoto } from '../utils/opponentPhotoLookup';
import type { OpponentPlayer } from '../types';

const NO_PLAYERS: OpponentPlayer[] = [];

/** Looks up photos in the opponent's stored squad; pass null while there is nothing to show. */
export const useOpponentPhotos = (espnTeamId: string | number | null | undefined) => {
    const teamId = espnTeamId ? String(espnTeamId) : null;
    const [players, setPlayers] = useState(NO_PLAYERS);

    useEffect(() => {
        setPlayers(NO_PLAYERS);
        if (!teamId) return;
        let active = true;
        fetchOpponentPlayers(teamId)
            .then((loaded) => { if (active) setPlayers(loaded); })
            .catch((error) => console.error('Opponent photo load error:', error));
        return () => { active = false; };
    }, [teamId]);

    return useCallback((name: string) => findOpponentPhoto(name, players), [players]);
};
