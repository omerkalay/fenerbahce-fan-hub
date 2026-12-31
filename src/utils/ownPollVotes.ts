import { readDeviceCopy, saveDeviceCopy } from './deviceCopy';

interface OwnPollVote { pollId: string; uid: string; option: string }

const COPY_NAME = 'pollVotes';
const KEPT_VOTES = 20;

const readVotes = (): OwnPollVote[] => {
    const votes = readDeviceCopy<OwnPollVote[]>(COPY_NAME);
    return Array.isArray(votes) ? votes : [];
};

/** The fan's vote as this device last saw it. */
export const readOwnPollVote = (pollId: string, uid: string): string | null => (
    readVotes().find((vote) => vote.pollId === pollId && vote.uid === uid)?.option ?? null
);

/** Whether someone voted here, for the height of the card before the account is known. */
export const hasPollVoteOnDevice = (pollId: string): boolean => readVotes().some((vote) => vote.pollId === pollId);

/** Signing out leaves no votes behind on a shared phone. */
export const forgetOwnPollVotes = (): void => saveDeviceCopy(COPY_NAME, null);

export const saveOwnPollVote = (pollId: string, uid: string, option: string): void => {
    const others = readVotes().filter((vote) => vote.pollId !== pollId || vote.uid !== uid);
    saveDeviceCopy(COPY_NAME, [...others, { pollId, uid, option }].slice(-KEPT_VOTES));
};
