import { BACKEND_URL } from './base';
import type { ScorePredictionEntry } from '../../types';

export const submitScorePrediction = async (
    matchId: string,
    fenerbahce: number,
    opponent: number,
    idToken: string
): Promise<ScorePredictionEntry> => {
    const response = await fetch(`${BACKEND_URL}/score-prediction`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ matchId, fenerbahce, opponent })
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.prediction) {
        throw new Error(payload?.error || 'Tahmin kaydedilemedi.');
    }

    return {
        fenerbahce: Number(payload.prediction.fenerbahce) || 0,
        opponent: Number(payload.prediction.opponent) || 0,
        updatedAt: Number(payload.prediction.updatedAt) || Date.now()
    };
};

export const submitXiPrediction = async (
    matchId: string,
    playerIds: number[],
    formation: string,
    slots: string[],
    idToken: string
): Promise<{ playerIds: string[]; formation: string | null; updatedAt: number }> => {
    const response = await fetch(`${BACKEND_URL}/xi-prediction`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ matchId, playerIds, formation, slots })
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.prediction) {
        throw new Error(payload?.error || 'İlk 11 tahmini kaydedilemedi.');
    }
    return {
        playerIds: Array.isArray(payload.prediction.playerIds) ? payload.prediction.playerIds.map(String) : [],
        formation: payload.prediction.formation ?? null,
        updatedAt: Number(payload.prediction.updatedAt) || Date.now()
    };
};

export const submitRankPrediction = async (rank: number, idToken: string): Promise<number> => {
    const response = await fetch(`${BACKEND_URL}/rank-prediction`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ rank })
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.prediction) {
        throw new Error(payload?.error || 'Tahmin kaydedilemedi.');
    }
    return Number(payload.prediction.rank);
};
