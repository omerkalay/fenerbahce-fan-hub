import { BACKEND_URL } from './base';
import type { ShareReaction } from '../../types';

export interface ShareReactionResponse {
    reaction: ShareReaction | null;
    counts: Partial<Record<ShareReaction, number>>;
}

/** Loads a share's picture, which the server only gives to signed-in fans. */
export const fetchShareImage = async (shareId: string, idToken: string): Promise<Blob> => {
    const response = await fetch(`${BACKEND_URL}/share-image/${encodeURIComponent(shareId)}`, {
        headers: { Authorization: `Bearer ${idToken}` }
    });
    if (!response.ok) throw new Error(`Share image request failed (${response.status})`);
    return response.blob();
};

/** Sends the fan's reaction; `null` takes an earlier one back. */
export const submitShareReaction = async (
    shareId: string,
    reaction: ShareReaction | null,
    idToken: string
): Promise<ShareReactionResponse> => {
    const response = await fetch(`${BACKEND_URL}/share-reaction`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ shareId, reaction })
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
        throw new Error(payload?.error || 'Tepki kaydedilemedi.');
    }
    return { reaction: payload.reaction ?? null, counts: payload.counts || {} };
};
