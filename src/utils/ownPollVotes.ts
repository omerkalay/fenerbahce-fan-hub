import { readDeviceCopy, saveDeviceCopy } from './deviceCopy';

interface OwnPollVote { pollId: string; uid: string; option: string }

const COPY_NAME = 'pollVotes';
const KEPT_VOTES = 20;

const readVotes = (): OwnPollVote[] => {
    const votes = readDeviceCopy<OwnPollVote[]>(COPY_NAME);
    return Array.isArray(votes) ? votes : [];
};

/** The fan's vote as this device last saw it; without `uid`, whoever voted here last. */
export const readOwnPollVote = (pollId: string, uid?: string): string | null => (
    readVotes().filter((vote) => vote.pollId === pollId && (!uid || vote.uid === uid)).pop()?.option ?? null
);

export const saveOwnPollVote = (pollId: string, uid: string, option: string): void => {
    const others = readVotes().filter((vote) => vote.pollId !== pollId || vote.uid !== uid);
    saveDeviceCopy(COPY_NAME, [...others, { pollId, uid, option }].slice(-KEPT_VOTES));
};
