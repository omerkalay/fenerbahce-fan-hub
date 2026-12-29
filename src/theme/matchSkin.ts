import type { MatchData } from '../types';
import type { ThemeId } from './theme';

/**
 * A match skin is not a user preference: it is derived from the upcoming
 * fixture. The dashboard switches to the night look of a European cup while the
 * next match belongs to it, then falls back on its own. The Europa League and
 * the Conference League share one look and differ only in colour.
 */
export type MatchSkin = 'default' | 'ucl-night' | 'cup-europa' | 'cup-conference';

/** The first match wins: the Conference League was once the "Europa Conference League". */
const CUP_SKINS: Array<[RegExp, MatchSkin]> = [
  [/champions league|şampiyonlar ligi|sampiyonlar ligi/i, 'ucl-night'],
  [/conference league|konferans ligi/i, 'cup-conference'],
  [/europa league|avrupa ligi/i, 'cup-europa'],
];

/** The night look of a competition, in English or Turkish. */
export const skinForCompetition = (name: string): MatchSkin => (
  CUP_SKINS.find(([pattern]) => pattern.test(name))?.[1] ?? 'default'
);

const findCupSkin = (match: MatchData | null | undefined): MatchSkin => (
  [match?.tournament?.uniqueTournament?.name, match?.tournament?.name]
    .map((name) => (typeof name === 'string' ? skinForCompetition(name) : 'default'))
    .find((skin) => skin !== 'default') ?? 'default'
);

/**
 * Only the classic (dark) theme carries the skin — the white-kit print system
 * keeps its own identity.
 */
export const resolveMatchSkin = (
  match: MatchData | null | undefined,
  theme: ThemeId,
): MatchSkin => (theme === 'classic' ? findCupSkin(match) : 'default');
