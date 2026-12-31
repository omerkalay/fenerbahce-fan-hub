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
 * ESPN's words for the breaks around extra time and for the shootout, in the
 * form the site knows from cup matches. Empty for every other moment.
 */
const describeEspnBreak = (status) => {
    if (status?.type?.state !== 'in') return {};
    if (Number(status.period) >= 5) return { statusDetail: 'Penalties', displayClock: "120'" };
    const name = String(status.type.name || '');
    if (/END_OF_REGULATION/.test(name)) return { statusDetail: 'Extra Time Break', displayClock: "90'" };
    const isBreak = /END_OF_EXTRA/.test(name) || (Number(status.period) > 2 && /HALF_?TIME/.test(name));
    return isBreak ? { statusDetail: 'Extra Time Break', displayClock: /END_OF/.test(name) ? "120'" : "105'" } : {};
};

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

module.exports = { LATE_MATCH_LIMIT_MS, describeEspnBreak, isLateMatchStillOpen, isScoreMissing, isUnplayedMatch };
