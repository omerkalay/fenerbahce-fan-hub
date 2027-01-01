const { toTokens } = require('./playerNameMatch');

const XI_ROOT = 'predictions/xi';
const XI_SIZE = 11;
const XI_LOCK_BEFORE_KICKOFF_MS = 75 * 60 * 1000;
const NEAR_PERFECT_MIN = 9;
const NEAR_PERFECT_BONUS = 2;
const PERFECT_BONUS = 5;

const toNumber = (value) => {
    const number = Number.parseInt(String(value ?? ''), 10);
    return Number.isInteger(number) && number > 0 ? number : null;
};

const hasAll = (names, others) => others.every((name) => names.includes(name));

/**
 * How surely a squad player and an official starter are one person, 0 for not
 * at all. SofaScore and ESPN spell names differently, and two squad players
 * can carry one shirt number, so the number alone is the weakest sign.
 */
const rateSamePlayer = (player, starter) => {
    const [names, others] = [toTokens(player?.name), toTokens(starter?.name)];
    const number = toNumber(player?.number);
    const hasSameNumber = number !== null && number === toNumber(starter?.jersey ?? starter?.number);
    if (names.length > 0 && others.length > 0) {
        if (names.join(' ') === others.join(' ')) return 6;
        if (hasAll(names, others) || hasAll(others, names)) return 5;
        const surname = names.at(-1);
        if (names.length > 1 && others.length > 1 && surname.length >= 3 && surname === others.at(-1)) {
            if (hasSameNumber) return 4;
            return names[0][0] === others[0][0] ? 3 : 2;
        }
    }
    return hasSameNumber ? 1 : 0;
};

/** The official starters with the squad player behind each one, if known; the surest pairs are made first. */
const identifyStarters = (starters, squad) => {
    const pairs = starters
        .flatMap((starter) => squad.map((player) => ({ starter, player, rating: rateSamePlayer(player, starter) })))
        .filter(({ rating }) => rating > 0)
        .sort((left, right) => right.rating - left.rating);
    const found = new Map();
    for (const { starter, player } of pairs) {
        if (!found.has(starter) && ![...found.values()].includes(player.id)) found.set(starter, player.id);
    }
    return starters.map((starter) => ({ id: found.get(starter) ?? null, name: String(starter?.name || '') }));
};

/** Correct starters earn a point each; 9 or 10 add 2 and all 11 add 5. */
const xiPointsFor = (correct) => correct
    + (correct === XI_SIZE ? PERFECT_BONUS : correct >= NEAR_PERFECT_MIN ? NEAR_PERFECT_BONUS : 0);

/** `squad` tells whose number a starter wears when two players share it. */
const scoreXiPrediction = (players, starters, squad = []) => {
    const picked = new Map((Array.isArray(players) ? players : []).map((player) => [String(player?.id), player]));
    const known = new Map([...squad.map((player) => [String(player?.id), player]), ...picked]);
    const starterIds = new Set(identifyStarters(Array.isArray(starters) ? starters : [], [...known.values()]).map(({ id }) => String(id)));
    const correct = [...picked.keys()].filter((id) => starterIds.has(id)).length;
    return { correct, points: xiPointsFor(correct), perfect: correct === XI_SIZE };
};

/** Adds one scored lineup prediction to a season or monthly standing. */
const applyXiScoreToStanding = (current, { name, scored, now }) => ({
    name: name || current?.name || 'Taraftar',
    points: (Number(current?.points) || 0) + scored.points,
    correct: (Number(current?.correct) || 0) + scored.correct,
    perfect: (Number(current?.perfect) || 0) + (scored.perfect ? 1 : 0),
    best: Math.max(Number(current?.best) || 0, scored.correct),
    played: (Number(current?.played) || 0) + 1,
    updatedAt: now
});

module.exports = {
    XI_LOCK_BEFORE_KICKOFF_MS,
    XI_ROOT,
    XI_SIZE,
    applyXiScoreToStanding,
    identifyStarters,
    scoreXiPrediction,
    xiPointsFor
};
