import { BACKEND_URL } from './base';

export interface MotmVoteResponse {
    alreadyVoted: boolean;
    userVote: string;
    votes: Record<string, number>;
}

export const submitMotmVote = async (
    matchId: string,
    playerKey: string,
    idToken: string
): Promise<MotmVoteResponse> => {
    const response = await fetch(`${BACKEND_URL}/motm-vote`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ matchId, playerKey })
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
        throw new Error(payload?.error || 'Oy kaydedilemedi.');
    }

    return {
        alreadyVoted: Boolean(payload.alreadyVoted),
        userVote: String(payload.userVote || playerKey),
        votes: Object.fromEntries(
            Object.entries(payload.votes || {}).map(([key, count]) => [key, Number(count) || 0])
        )
    };
};
