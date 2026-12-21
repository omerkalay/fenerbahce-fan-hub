const XI_ROOT = 'predictions/xi';
const XI_SIZE = 11;
const XI_LOCK_BEFORE_KICKOFF_MS = 75 * 60 * 1000;
const NEAR_PERFECT_MIN = 9;
const NEAR_PERFECT_BONUS = 2;
const PERFECT_BONUS = 5;

const normalizeName = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The last word of a name, when it is long enough to identify a surname. */
const surnameOf = (value) => {
    const tokens = normalizeName(value).split(' ').filter(Boolean);
    const last = tokens[tokens.length - 1];
    return tokens.length > 1 && last && last.length >= 3 ? last : null;
};

const toNumber = (value) => {
    const number = Number.parseInt(String(value ?? ''), 10);
    return Number.isInteger(number) && number > 0 ? number : null;
};

/**
 * Whether a predicted squad player is the same person as a starter from the
 * official lineup. SofaScore and ESPN spell names differently, so the shirt
 * number decides when both have one, else the full name or a shared surname.
 */
const isSamePlayer = (player, starter) => {
    const playerNumber = toNumber(player?.number);
    const starterNumber = toNumber(starter?.jersey ?? starter?.number);
    if (playerNumber && starterNumber && playerNumber === starterNumber) return true;
    const playerName = normalizeName(player?.name);
    const starterName = normalizeName(starter?.name);
    if (!playerName || !starterName) return false;
    if (playerName === starterName) return true;
    const playerSurname = surnameOf(player.name);
    return Boolean(playerSurname && playerSurname === surnameOf(starter.name));
};

/** Correct starters earn a point each; 9 or 10 add 2 and all 11 add 5. */
const xiPointsFor = (correct) => correct
    + (correct === XI_SIZE ? PERFECT_BONUS : correct >= NEAR_PERFECT_MIN ? NEAR_PERFECT_BONUS : 0);

const scoreXiPrediction = (players, starters) => {
    const remaining = [...(Array.isArray(starters) ? starters : [])];
    let correct = 0;
    for (const player of Array.isArray(players) ? players : []) {
        const index = remaining.findIndex((starter) => isSamePlayer(player, starter));
        if (index >= 0) {
            correct += 1;
            remaining.splice(index, 1);
        }
    }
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
    isSamePlayer,
    scoreXiPrediction,
    xiPointsFor
};
