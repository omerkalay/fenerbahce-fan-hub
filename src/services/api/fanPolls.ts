import { BACKEND_URL } from './base';

export interface FanPollVoteResponse {
    /** The fan's saved vote; the first one when they had already voted. */
    userVote: string;
    votes: Record<string, number>;
}

export const submitFanPollVote = async (
    pollId: string,
    option: string,
    idToken: string
): Promise<FanPollVoteResponse> => {
    const response = await fetch(`${BACKEND_URL}/fan-poll-vote`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ pollId, option })
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
        throw new Error(payload?.error || 'Oy kaydedilemedi.');
    }
    return { userVote: String(payload.userVote), votes: payload.votes || {} };
};
