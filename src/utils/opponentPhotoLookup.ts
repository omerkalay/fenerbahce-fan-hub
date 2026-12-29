import type { OpponentPlayer } from '../types';
import { decodeNameEntities } from './nameEntities';

// Letters that do not split into a base letter and an accent.
const PLAIN_LETTERS: Record<string, string> = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ð: 'd', æ: 'ae', œ: 'oe', ß: 'ss' };

const toTokens = (name: string): string[] => decodeNameEntities(String(name || ''))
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

const editDistance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
        const next = [i];
        for (let j = 1; j <= b.length; j += 1) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        row = next;
    }
    return row[b.length];
};

/** "Alexey" and "Aleksey": one surname and long first names spelled nearly alike. */
const isOtherSpelling = (a: string[], b: string[]) => (
    a.length > 1 && b.length > 1
    && a[a.length - 1] === b[b.length - 1]
    && a[0][0] === b[0][0]
    && Math.min(a[0].length, b[0].length) >= 6
    && editDistance(a[0], b[0]) <= 2
);

/**
 * The one player a name belongs to. ESPN and SofaScore spell names differently.
 * A wrong player is worse than none: when two players fit, or two full names
 * share only a first name or surname, the answer is null. The rules are those of
 * functions/utils/playerNameMatch.js.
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
        (tokens: string[]) => isOtherSpelling(tokens, wanted),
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
