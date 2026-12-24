import { normalizeLookupKey } from './squadPhotoLookup';

// Turkish lowercasing turns ESPN's plain "I" into a dotless one.
const tokensOf = (name: string) => normalizeLookupKey(name).replace(/ı/g, 'i').split(' ').filter(Boolean);

const isSubset = (tokens: string[], others: string[]) => tokens.every((token) => others.includes(token));

/**
 * Finds the one entry a player name can belong to. ESPN and SofaScore spell
 * names differently, so a full match is tried first, then a shorter form of
 * the same name, then a surname only one entry has. Unclear names give null.
 */
export const findByPlayerName = <T extends { name: string }>(entries: T[], name: string): T | null => {
    const tokens = tokensOf(name);
    if (tokens.length === 0) return null;
    const candidates = entries
        .map((entry) => ({ entry, tokens: tokensOf(entry.name) }))
        .filter((candidate) => candidate.tokens.length > 0);

    const exact = candidates.filter((candidate) => candidate.tokens.join(' ') === tokens.join(' '));
    if (exact.length > 0) return exact[0].entry;

    const partial = candidates.filter((candidate) => (
        isSubset(tokens, candidate.tokens) || isSubset(candidate.tokens, tokens)
    ));
    if (partial.length > 0) return partial.length === 1 ? partial[0].entry : null;

    const surname = tokens[tokens.length - 1];
    if (surname.length < 4) return null;
    const sameSurname = candidates.filter((candidate) => {
        const other = candidate.tokens;
        // Two full names that share a surname but start differently are different people.
        return other[other.length - 1] === surname && other[0][0] === tokens[0][0];
    });
    return sameSurname.length === 1 ? sameSurname[0].entry : null;
};
