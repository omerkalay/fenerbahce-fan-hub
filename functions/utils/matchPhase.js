const { isSameMatch } = require('./matchIdentity');

const LATE_MATCH_LIMIT_MS = 5 * 60 * 60 * 1000;

/** ESPN gives postponed, cancelled and abandoned matches the "post" state without completing them. */
const isUnplayedMatch = (statusType) => statusType?.state === 'post' && statusType.completed === false;

/**
 * A match that kicked off late can still be running after the normal polling
 * window. Its live record then keeps the polling alive until it is finalised.
 */
const isLateMatchStillOpen = ({ liveMatch, scheduledMatch, matchTime, now }) => (
    now >= matchTime
    && now < matchTime + LATE_MATCH_LIMIT_MS
    && (liveMatch?.matchState === 'in' || liveMatch?.matchState === 'post')
    && isSameMatch(liveMatch, scheduledMatch)
);

module.exports = { isLateMatchStillOpen, isUnplayedMatch };
