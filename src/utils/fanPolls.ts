import type { FanPoll } from '../types';

export const FAN_POLL_QUERY_PARAM = 'anket';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Matches the server, which deletes a poll this long after it closes. */
const RESULT_TTL_MS = 3 * DAY_MS;

/** Open polls first, then results that are still on show; newest first in both. */
export const listVisibleFanPolls = (value: unknown, now: number): FanPoll[] => (
    Object.values((value && typeof value === 'object' ? value : {}) as Record<string, FanPoll>)
        .filter((poll) => poll?.id && Array.isArray(poll.options) && poll.closesAt + RESULT_TTL_MS > now)
        .sort((left, right) => (
            Number(right.closesAt > now) - Number(left.closesAt > now) || right.createdAt - left.createdAt
        ))
);

export const formatPollTimeLeft = (closesAt: number, now: number): string => {
    const minutes = Math.ceil((closesAt - now) / 60_000);
    if (minutes <= 0) return 'Anket bitti';
    if (minutes < 60) return `${minutes} dk kaldı`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours} saat kaldı` : `${Math.floor(hours / 24)} gün kaldı`;
};
