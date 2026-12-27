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

/**
 * The one player of a squad an ESPN name can belong to. A wrong face is worse
 * than none, so the answer is null when two players fit. Same rules as
 * src/utils/opponentPhotoLookup.ts.
 */
const findUniquePlayer = (name, players) => {
    const wanted = toTokens(name);
    if (wanted.length === 0) return null;
    const candidates = players.map((player) => ({ player, tokens: toTokens(player.name) }))
        .filter(({ tokens }) => tokens.length > 0);
    const rules = [
        (tokens) => tokens.length === wanted.length && containsAll(tokens, wanted),
        (tokens) => containsAll(tokens, wanted) || containsAll(wanted, tokens),
        (tokens) => isShortForm(tokens, wanted)
    ];
    for (const rule of rules) {
        const matches = candidates.filter(({ tokens }) => rule(tokens));
        if (matches.length > 0) return matches.length === 1 ? matches[0].player : null;
    }
    return null;
};

module.exports = { findUniquePlayer };
