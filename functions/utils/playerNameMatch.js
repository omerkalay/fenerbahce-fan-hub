// Letters that do not split into a base letter and an accent.
const PLAIN_LETTERS = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ð: 'd', æ: 'ae', œ: 'oe', ß: 'ss' };

const toTokens = (name) => String(name || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[ıøłđðæœß]/g, (letter) => PLAIN_LETTERS[letter])
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const containsAll = (longer, shorter) => shorter.every((token) => longer.includes(token));

const isShortForm = (left, right) => (
    left.length > 1 && right.length > 1
    && left.at(-1) === right.at(-1)
    && (left[0].startsWith(right[0]) || right[0].startsWith(left[0]))
);

const editDistance = (left, right) => {
    let row = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let i = 1; i <= left.length; i += 1) {
        const next = [i];
        for (let j = 1; j <= right.length; j += 1) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
        }
        row = next;
    }
    return row.at(-1);
};

/** "Alexey" and "Aleksey": one surname and long first names spelled nearly alike. */
const isOtherSpelling = (left, right) => (
    left.length > 1 && right.length > 1
    && left.at(-1) === right.at(-1)
    && left[0][0] === right[0][0]
    && Math.min(left[0].length, right[0].length) >= 6
    && editDistance(left[0], right[0]) <= 2
);

/**
 * The one player of a squad an ESPN name can belong to. A wrong face is worse
 * than none, so the answer is null when two players fit. The rules start like
 * those of src/utils/opponentPhotoLookup.ts.
 */
const findUniquePlayer = (name, players) => {
    const wanted = toTokens(name);
    if (wanted.length === 0) return null;
    // SofaScore can list one player twice.
    const candidates = [...new Map(players.map((player) => [String(player.id), player])).values()].map((player) => ({ player, tokens: toTokens(player.name) }))
        .filter(({ tokens }) => tokens.length > 0);
    const rules = [
        (tokens) => tokens.length === wanted.length && containsAll(tokens, wanted),
        (tokens) => containsAll(tokens, wanted) || containsAll(wanted, tokens),
        (tokens) => isShortForm(tokens, wanted),
        (tokens) => isOtherSpelling(tokens, wanted)
    ];
    for (const rule of rules) {
        const matches = candidates.filter(({ tokens }) => rule(tokens));
        if (matches.length > 0) return matches.length === 1 ? matches[0].player : null;
    }
    return null;
};

module.exports = { findUniquePlayer, toTokens };
