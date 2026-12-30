import type { ThemeId } from './theme';
import { shrinkEspnLogo } from '../utils/espnLogo';

/** The normal crest, served with the site so it also shows offline. The fbhub logo is drawn with it all year. */
export const FENERBAHCE_CREST_URL = `${import.meta.env.BASE_URL}icons/fenerbahce.png`;

export const FENERBAHCE_ANNIVERSARY_CREST_URL =
  `${import.meta.env.BASE_URL}icons/fenerbahce-120.png`;

/** The club wears its 120th year crest until the 2026/27 season is over; the site turns back with the new one. */
const ANNIVERSARY_ENDS_AT = Date.UTC(2027, 6, 1);

/** Fenerbahçe's crest everywhere on the site, whatever logo a data source sends. */
const ownCrest = (theme: ThemeId): string =>
  theme === 'white-kit' || Date.now() < ANNIVERSARY_ENDS_AT ? FENERBAHCE_ANNIVERSARY_CREST_URL : FENERBAHCE_CREST_URL;

const normalizeTeamName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const isFenerbahceTeamName = (name?: string | null): boolean =>
  normalizeTeamName(String(name || '')).includes('fenerbahce');

interface ResolveTeamCrestOptions {
  theme: ThemeId;
  defaultSrc?: string | null;
  teamName?: string | null;
  isFenerbahce?: boolean;
}

export const resolveTeamCrest = ({
  theme,
  defaultSrc = null,
  teamName,
  isFenerbahce = false,
}: ResolveTeamCrestOptions): string | null => {
  if (isFenerbahce || isFenerbahceTeamName(teamName)) return ownCrest(theme);

  return defaultSrc ? shrinkEspnLogo(defaultSrc) : null;
};
