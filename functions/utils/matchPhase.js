const { isSameMatch } = require('./matchIdentity');

const LATE_MATCH_LIMIT_MS = 5 * 60 * 60 * 1000;

/** ESPN gives postponed, cancelled and abandoned matches the "post" state without completing them. */
const isUnplayedMatch = (statusType) => statusType?.state === 'post' && statusType.completed === false;

const isGoalCount = (score) => /^\d+$/.test(String(score ?? '').trim());

/** A running or finished match always has a score, so an answer without one is incomplete. */
const isScoreMissing = ({ matchState, homeScore, awayScore }) => (
    (matchState === 'in' || matchState === 'post') && !(isGoalCount(homeScore) && isGoalCount(awayScore))
);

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

module.exports = { isLateMatchStillOpen, isScoreMissing, isUnplayedMatch };
