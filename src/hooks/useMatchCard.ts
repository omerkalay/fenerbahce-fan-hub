import { useEffect, useState } from 'react';
import { get, ref } from 'firebase/database';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { fetchSquad } from '../services/api';
import { buildMatchCard, findPredictionByKickoff, toPrediction, type MatchCardData } from '../utils/matchCard';
import { drawMatchCard } from '../utils/matchCardImage';
import { buildSquadPhotoMaps, findPlayerPhoto } from '../utils/squadPhotoLookup';
import type { LiveMatchData, MotmResultSummary, PredictionHistoryEntry } from '../types';

const LOAD_TIMEOUT_MS = 5_000;

export interface MatchCardRequest {
    match: LiveMatchData;
    competition: string;
    kickoffAt: number;
    /** The id predictions are stored under; past matches are found by kickoff instead. */
    predictionMatchId?: string;
    /** Squad photos belong to this season's players only. */
    useSquadPhotos?: boolean;
}

export interface MatchCardImage {
    card: MatchCardData;
    blob: Blob;
    url: string;
}

/** The card must appear even when one of its extras is slow or missing. */
const settle = async <T,>(work: Promise<T>, fallback: T): Promise<T> => {
    let timer: number | undefined;
    const timeout = new Promise<T>((resolve) => {
        timer = window.setTimeout(() => resolve(fallback), LOAD_TIMEOUT_MS);
    });
    try {
        return await Promise.race([work, timeout]);
    } catch (error) {
        console.error('Match card detail could not be loaded:', error);
        return fallback;
    } finally {
        window.clearTimeout(timer);
    }
};

const read = async (path: string): Promise<unknown> => (await get(ref(database, path))).val();

const readPrediction = async (uid: string, kickoffAt: number, matchId?: string) => {
    const entry = matchId ? toPrediction(await read(`predictions/matches/${matchId}/entries/${uid}`)) : null;
    return entry ?? findPredictionByKickoff(
        await read(`predictions/history/${uid}`) as Record<string, PredictionHistoryEntry> | null,
        kickoffAt
    );
};

/** Collects a finished match's details and draws its card, ready to share. */
export function useMatchCard({ match, competition, kickoffAt, predictionMatchId, useSquadPhotos = true }: MatchCardRequest) {
    const { user, loading: authLoading } = useAuth();
    const uid = user?.uid ?? null;
    const [image, setImage] = useState<MatchCardImage | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (authLoading) return;
        let active = true;
        let url: string | null = null;
        const matchId = match.matchId;

        const build = async () => {
            const [winner, prediction, squad] = await Promise.all([
                settle(matchId ? read(`motm/results/${matchId}`) as Promise<MotmResultSummary | null> : Promise.resolve(null), null),
                settle(uid ? readPrediction(uid, kickoffAt, predictionMatchId) : Promise.resolve(null), null),
                settle(useSquadPhotos ? fetchSquad() : Promise.resolve([]), [])
            ]);
            const photos = buildSquadPhotoMaps(squad);
            const card = buildMatchCard({
                match,
                competition,
                kickoffAt,
                winner,
                prediction,
                findPhoto: (name) => findPlayerPhoto(name, photos)
            });
            const blob = await drawMatchCard(card);
            if (!active) return;
            url = URL.createObjectURL(blob);
            setImage({ card, blob, url });
        };

        setImage(null);
        setFailed(false);
        build().catch((error) => {
            console.error('Match card could not be drawn:', error);
            if (active) setFailed(true);
        });
        return () => {
            active = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [authLoading, competition, kickoffAt, match, predictionMatchId, uid, useSquadPhotos]);

    return { image, failed };
}
