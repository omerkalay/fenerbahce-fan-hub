import { useCallback, useEffect, useState } from 'react';
import { fetchPlayerDirectory } from '../services/api';
import { BACKEND_URL } from '../services/api/base';
import { findSamePlayer } from '../utils/opponentPhotoLookup';
import { localizePlayerName } from '../utils/playerDisplay';
import { findByPlayerName } from '../utils/playerIdentity';
import { isFenerbahce } from '../utils/uefaTies';
import type { Player } from '../types';
import { useOpponentPhotos } from './useOpponentPhotos';
import { useRankingPhotos } from './useRankingPhotos';
import { useSquadValues } from './useSquadValues';

/** The photo, the name with its own letters, the value and the SofaScore id it is kept under, of a club's players, as far as we have them. */
export const useClubPlayerLook = (teamId: string) => {
    const values = useSquadValues();
    const findRankingPhoto = useRankingPhotos();
    const findOpponentPhoto = useOpponentPhotos(isFenerbahce(teamId) ? null : teamId);
    const club = values?.clubs?.[teamId];
    const [ownPlayers, setOwnPlayers] = useState<Player[]>([]);
    const isOwn = isFenerbahce(teamId);

    useEffect(() => {
        if (!isOwn) return;
        let active = true;
        fetchPlayerDirectory().then((players) => active && setOwnPlayers(players), () => undefined);
        return () => {
            active = false;
        };
    }, [isOwn]);

    const lookOf = useCallback((name: string, playerId?: string | null) => {
        const valued = findSamePlayer(name, club?.players ?? []);
        const storedPhoto = valued && values?.photos?.[valued.id] ? `${BACKEND_URL}/player-image/${valued.id}` : null;
        const ownPhoto = findByPlayerName(ownPlayers, name)?.photo;
        return {
            name: localizePlayerName(valued?.name ?? name),
            photo: ownPhoto ?? (playerId ? findRankingPhoto(playerId) : null) ?? storedPhoto ?? findOpponentPhoto(name),
            value: valued?.value ?? null,
            valueId: valued?.id ?? null
        };
    }, [club, findOpponentPhoto, findRankingPhoto, ownPlayers, values]);

    return { lookOf, squadValue: club?.total ?? null };
};
