import type { OpponentPlayer } from '../types';

// Letters that do not split into a base letter and an accent.
const PLAIN_LETTERS: Record<string, string> = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ð: 'd', æ: 'ae', œ: 'oe', ß: 'ss' };

const toTokens = (name: string): string[] => String(name || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[ıøłđðæœß]/g, (letter) => PLAIN_LETTERS[letter])
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const containsAll = (longer: string[], shorter: string[]) => shorter.every((token) => longer.includes(token));

/** "Alex Djiku" and "Alexander Djiku": one surname and first names that start alike. */
const isShortForm = (a: string[], b: string[]) => (
    a.length > 1 && b.length > 1
    && a[a.length - 1] === b[b.length - 1]
    && (a[0].startsWith(b[0]) || b[0].startsWith(a[0]))
);

/**
 * The photo of an opponent. ESPN names the player and SofaScore has the photo,
 * so spellings differ. A wrong face is worse than none: when two players fit, or
 * two full names share only a first name or surname, there is no photo.
 */
export const findOpponentPhoto = (name: string, players: OpponentPlayer[]): string | null => {
    const wanted = toTokens(name);
    if (wanted.length === 0) return null;
    const candidates = players.map((player) => ({ photo: player.photo, tokens: toTokens(player.name) }))
        .filter((player) => player.tokens.length > 0);
    const rules = [
        (tokens: string[]) => tokens.length === wanted.length && containsAll(tokens, wanted),
        (tokens: string[]) => containsAll(tokens, wanted) || containsAll(wanted, tokens),
        (tokens: string[]) => isShortForm(tokens, wanted),
    ];
    for (const rule of rules) {
        const matches = candidates.filter((player) => rule(player.tokens));
        if (matches.length > 0) return matches.length === 1 ? matches[0].photo : null;
    }
    return null;
};
