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
 * The one player a name belongs to. ESPN and SofaScore spell names differently.
 * A wrong player is worse than none: when two players fit, or two full names
 * share only a first name or surname, the answer is null.
 */
export const findSamePlayer = <T extends { name: string }>(name: string, players: T[]): T | null => {
    const wanted = toTokens(name);
    if (wanted.length === 0) return null;
    const candidates = players.map((player) => ({ player, tokens: toTokens(player.name) }))
        .filter(({ tokens }) => tokens.length > 0);
    const rules = [
        (tokens: string[]) => tokens.length === wanted.length && containsAll(tokens, wanted),
        (tokens: string[]) => containsAll(tokens, wanted) || containsAll(wanted, tokens),
        (tokens: string[]) => isShortForm(tokens, wanted),
    ];
    for (const rule of rules) {
        const matches = candidates.filter(({ tokens }) => rule(tokens));
        if (matches.length > 0) return matches.length === 1 ? matches[0].player : null;
    }
    return null;
};

/** The photo of an opponent: ESPN names the player and SofaScore has the photo. */
export const findOpponentPhoto = (name: string, players: OpponentPlayer[]): string | null => (
    findSamePlayer(name, players)?.photo ?? null
);
