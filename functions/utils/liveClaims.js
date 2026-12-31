const MINUTE_MS = 60 * 1000;
/** Two halves of 45 minutes and a 15 minute break take at least 105 minutes. */
const EARLIEST_FINISH_MS = 100 * MINUTE_MS;

const toGoals = (score) => Number.parseInt(score, 10);
const isLower = (score, known) => Boolean(known)
    && (toGoals(score.home) < toGoals(known.home) || toGoals(score.away) < toGoals(known.away));

/**
 * ESPN can send an older copy of a match, or call it over and then go on. An
 * answer that ends the match, takes a goal back or reopens a finished match is
 * named here and only believed when the next answer says the same. Null when
 * the answer can be used right away.
 */
const readLiveClaim = ({ matchState, knownState, score, knownScore, isFinal }) => {
    if (matchState === 'post' && !isFinal) return `post ${score.home}-${score.away}`;
    if (matchState !== 'post' && isFinal) return 'resumed';
    const isBackToStart = matchState === 'pre' && knownState === 'in';
    return isBackToStart || isLower(score, knownScore) ? `${matchState} ${score.home}-${score.away}` : null;
};

/** Whether a claim stands; the final whistle is never believed before it can have been blown. */
const isClaimConfirmed = ({ claim, savedClaim, matchState, kickoffMs, now }) => (
    savedClaim === claim && !(matchState === 'post' && now < kickoffMs + EARLIEST_FINISH_MS)
);

module.exports = { EARLIEST_FINISH_MS, isClaimConfirmed, readLiveClaim };
