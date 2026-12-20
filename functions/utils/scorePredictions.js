const { getSeasonStartYearForMs } = require('./manOfTheMatch');

const PREDICTIONS_ROOT = 'predictions';
const EXACT_SCORE_POINTS = 3;
const CORRECT_OUTCOME_POINTS = 1;
const MAX_PREDICTED_GOALS = 20;
const PREDICTION_RESULT_VISIBLE_MS = 24 * 60 * 60 * 1000;

const toGoals = (value) => {
    const goals = typeof value === 'number' ? value : Number(String(value ?? '').trim());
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

/** Shortens a Google display name to "First L." for the public leaderboard. */
const toPublicName = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'Taraftar';
    const first = parts[0].slice(0, 20);
    return parts.length > 1 ? `${first} ${parts[parts.length - 1].charAt(0).toLocaleUpperCase('tr-TR')}.` : first;
};

module.exports = {
    CORRECT_OUTCOME_POINTS,
    EXACT_SCORE_POINTS,
    MAX_PREDICTED_GOALS,
    PREDICTIONS_ROOT,
    PREDICTION_RESULT_VISIBLE_MS,
    getSeasonStartYearForMs,
    scorePrediction,
    toGoals,
    toPublicName
};
