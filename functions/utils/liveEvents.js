const countGoals = (events) => events.filter((event) => event?.isGoal).length;
const asList = (value) => (Array.isArray(value) ? value : []);

/**
 * Fills the gaps of an ESPN answer from the last record of the same match with
 * the same score: a goal list that got shorter, and the substitutions that only
 * the summary knows when that did not load.
 */
const keepKnownEvents = ({ events, previous, score, hasSummary }) => {
    const isSameScore = String(previous?.homeTeam?.score) === String(score.home)
        && String(previous?.awayTeam?.score) === String(score.away);
    const known = isSameScore ? asList(previous.events) : [];
    if (countGoals(known) > countGoals(events)) return known;
    if (hasSummary) return events;
    // Nothing else comes from the summary alone, so the match order stays right.
    return [...events, ...asList(previous?.events).filter((event) => event?.isSubstitution)];
};

module.exports = { keepKnownEvents };
