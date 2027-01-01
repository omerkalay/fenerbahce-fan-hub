const { getSeasonStartYearForMs } = require('./manOfTheMatch');

const PREDICTIONS_ROOT = 'predictions';
const EXACT_SCORE_POINTS = 3;
const CORRECT_OUTCOME_POINTS = 1;
const MAX_PREDICTED_GOALS = 20;
const PREDICTION_RESULT_VISIBLE_MS = 24 * 60 * 60 * 1000;

const toGoals = (value) => {
    const text = String(value ?? '').trim();
    // An empty value is no score, and Number would read it as 0.
    const goals = text === '' ? NaN : Number(text);
    return Number.isInteger(goals) && goals >= 0 && goals <= MAX_PREDICTED_GOALS ? goals : null;
};

const outcomeOf = (fenerbahce, opponent) => Math.sign(fenerbahce - opponent);

/** Exact score earns 3 points, the right winner or a draw earns 1. */
const scorePrediction = (prediction, result) => {
    const predicted = { fenerbahce: toGoals(prediction?.fenerbahce), opponent: toGoals(prediction?.opponent) };
    const actual = { fenerbahce: toGoals(result?.fenerbahce), opponent: toGoals(result?.opponent) };
    if ([predicted.fenerbahce, predicted.opponent, actual.fenerbahce, actual.opponent].some((value) => value == null)) {
        return { points: 0, exact: false, outcome: false };
    }
    if (predicted.fenerbahce === actual.fenerbahce && predicted.opponent === actual.opponent) {
        return { points: EXACT_SCORE_POINTS, exact: true, outcome: true };
    }
    if (outcomeOf(predicted.fenerbahce, predicted.opponent) === outcomeOf(actual.fenerbahce, actual.opponent)) {
        return { points: CORRECT_OUTCOME_POINTS, exact: false, outcome: true };
    }
    return { points: 0, exact: false, outcome: false };
};

/** Month key ("2026-12") of a kickoff in Istanbul time, for the monthly table. */
const getMonthKeyForMs = (timestamp) => {
    if (!Number.isFinite(Number(timestamp))) return null;
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Istanbul',
        year: 'numeric',
        month: '2-digit'
    }).formatToParts(new Date(Number(timestamp)));
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    return year && month ? `${year}-${month}` : null;
};

/**
 * Adds one scored prediction to a standing. The streak counts consecutive
 * matches with the right result; withPlayedStreaks puts one scored late in its place.
 */
const applyScoreToStanding = (current, { name, scored, now }) => {
    const streak = scored.outcome ? (Number(current?.streak) || 0) + 1 : 0;
    return {
        name: name || current?.name || 'Taraftar',
        points: (Number(current?.points) || 0) + scored.points,
        exact: (Number(current?.exact) || 0) + (scored.exact ? 1 : 0),
        outcome: (Number(current?.outcome) || 0) + (scored.outcome && !scored.exact ? 1 : 0),
        played: (Number(current?.played) || 0) + 1,
        streak,
        bestStreak: Math.max(Number(current?.bestStreak) || 0, streak),
        updatedAt: now
    };
};

/** A result is corrected, and a run cut short starts over, long before this many later matches are scored. */
const KEPT_MATCHES = 5;

/** What one match can add to a standing of either game. */
const GAIN_KEYS = ['points', 'exact', 'outcome', 'correct', 'perfect'];

/**
 * Counts a match in a standing once, however often it is called. What the match
 * gave is kept with the row, so a result that changed since only moves the
 * difference. Undefined when nothing changes.
 */
const addMatchScore = (current, matchId, applyScore, details) => {
    const alone = applyScore(null, details);
    const entry = { id: String(matchId), ...Object.fromEntries(GAIN_KEYS.filter((key) => key in alone).map((key) => [key, alone[key]])) };
    const counted = Object.values(current?.countedMatches || {});
    const known = counted.find(({ id }) => id === entry.id);
    if (!known) return { ...applyScore(current, details), countedMatches: [...counted, entry].slice(-KEPT_MATCHES) };
    const changed = GAIN_KEYS.filter((key) => key in entry && entry[key] !== known[key]);
    if (changed.length === 0) return undefined;
    return {
        ...current,
        ...Object.fromEntries(changed.map((key) => [key, (Number(current[key]) || 0) - (Number(known[key]) || 0) + entry[key]])),
        countedMatches: counted.map((match) => (match === known ? entry : match)),
        updatedAt: details.now
    };
};

/** Current and longest run of right results in the order the matches were played. */
const countStreaks = (rows) => [...rows]
    .sort((left, right) => left.kickoffAt - right.kickoffAt)
    .reduce(({ streak, bestStreak }, { points }) => {
        const next = Number(points) > 0 ? streak + 1 : 0;
        return { streak: next, bestStreak: Math.max(bestStreak, next) };
    }, { streak: 0, bestStreak: 0 });

/**
 * A standing counts streaks as the matches are scored. `rows` are the fan's
 * matches of its period; when they hold every one that was counted, they tell
 * the streaks also after a match scored late or corrected.
 */
const withPlayedStreaks = (standing, rows) => (
    standing && rows.length === Number(standing.played) ? { ...standing, ...countStreaks(rows) } : standing
);

const TOP_SCORE_COUNT = 3;

/** Counts how fans predicted a match: result split and the most picked scores. */
const buildPredictionDistribution = (entries) => {
    const distribution = { total: 0, fenerbahce: 0, draw: 0, opponent: 0, topScores: [] };
    const scores = new Map();
    for (const entry of Object.values(entries && typeof entries === 'object' ? entries : {})) {
        const fenerbahce = toGoals(entry?.fenerbahce);
        const opponent = toGoals(entry?.opponent);
        if (fenerbahce == null || opponent == null) continue;
        distribution.total += 1;
        const outcome = outcomeOf(fenerbahce, opponent);
        if (outcome > 0) distribution.fenerbahce += 1;
        else if (outcome < 0) distribution.opponent += 1;
        else distribution.draw += 1;
        const key = `${fenerbahce}-${opponent}`;
        scores.set(key, { fenerbahce, opponent, count: (scores.get(key)?.count || 0) + 1 });
    }
    distribution.topScores = Array.from(scores.values())
        .sort((left, right) => right.count - left.count
            || right.fenerbahce - left.fenerbahce
            || left.opponent - right.opponent)
        .slice(0, TOP_SCORE_COUNT);
    return distribution;
};

module.exports = {
    addMatchScore,
    applyScoreToStanding,
    buildPredictionDistribution,
    CORRECT_OUTCOME_POINTS,
    EXACT_SCORE_POINTS,
    MAX_PREDICTED_GOALS,
    PREDICTIONS_ROOT,
    PREDICTION_RESULT_VISIBLE_MS,
    withPlayedStreaks,
    getMonthKeyForMs,
    getSeasonStartYearForMs,
    scorePrediction,
    toGoals
};
