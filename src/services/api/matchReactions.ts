import { BACKEND_URL } from './base';

/** Sends a preset reaction and returns how long the fan has to wait before the next one. */
export const submitMatchReaction = async (
    matchId: string,
    reaction: string,
    idToken: string
): Promise<number> => {
    const response = await fetch(`${BACKEND_URL}/match-reaction`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ matchId, reaction })
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
        throw new Error(payload?.error || 'Tepki gönderilemedi.');
    }
    return Number(payload.cooldownMs) || 0;
};
