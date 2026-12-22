import type { BackdropId } from './backdrop';

export type ThemeId = 'classic' | 'white-kit';

export const THEME_STORAGE_KEY = 'fenerbahce-fan-hub.theme.v1';
export const WHITE_KIT_ENABLED_STORAGE_KEY = 'fenerbahce-fan-hub.white-kit-enabled.v1';
export const DEFAULT_THEME: ThemeId = 'classic';

export const THEME_META_COLORS: Record<ThemeId, string> = {
  classic: '#01051b',
  'white-kit': '#F5F0E1',
};

/** Ground of the plain backdrop; index.css and index.html carry the same value. */
export const PLAIN_BACKDROP_COLOR = '#070d24';

export const isThemeId = (value: unknown): value is ThemeId =>
  value === 'classic' || value === 'white-kit';

export const loadTheme = (storage?: Pick<Storage, 'getItem'>): ThemeId => {
  if (!storage) return DEFAULT_THEME;

  try {
    const savedTheme = storage.getItem(THEME_STORAGE_KEY);
    return isThemeId(savedTheme) ? savedTheme : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
};

export const persistTheme = (
  theme: ThemeId,
  storage?: Pick<Storage, 'setItem'>,
): boolean => {
  if (!storage) return false;

  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
    return true;
  } catch {
    return false;
  }
};

/** Off until the server has said otherwise on this device. */
export const loadWhiteKitEnabled = (storage?: Pick<Storage, 'getItem'>): boolean => {
  try {
    return storage?.getItem(WHITE_KIT_ENABLED_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
};

export const persistWhiteKitEnabled = (
  enabled: boolean,
  storage?: Pick<Storage, 'setItem'>,
): void => {
  try {
    storage?.setItem(WHITE_KIT_ENABLED_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage can be unavailable; the next visit asks the server again.
  }
};

export const resolveTheme = (preference: ThemeId, whiteKitEnabled: boolean): ThemeId =>
  whiteKitEnabled ? preference : DEFAULT_THEME;

export const applyThemeToDocument = (
  theme: ThemeId,
  targetDocument?: Document,
): void => {
  if (!targetDocument) return;

  targetDocument.documentElement.dataset.theme = theme;
  targetDocument.documentElement.style.colorScheme = theme === 'white-kit' ? 'light' : 'dark';

  syncBrowserColor(targetDocument);
};

const syncBrowserColor = (targetDocument: Document): void => {
  const theme = readThemeFromDocument(targetDocument);
  const isUcl = theme === 'classic' && targetDocument.documentElement.dataset.matchSkin === 'ucl-night';
  const isPlain = theme === 'classic' && targetDocument.documentElement.dataset.backdrop === 'plain';
  const ground = isPlain ? PLAIN_BACKDROP_COLOR : THEME_META_COLORS[theme];
  targetDocument.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', isUcl ? '#0d2280' : ground);
};

export const applyBackdropToDocument = (backdrop: BackdropId, targetDocument: Document): void => {
  targetDocument.documentElement.dataset.backdrop = backdrop;
  syncBrowserColor(targetDocument);
};

export const applyMatchSkinToDocument = (isUcl: boolean, targetDocument: Document): void => {
  if (isUcl) targetDocument.documentElement.dataset.matchSkin = 'ucl-night';
  else delete targetDocument.documentElement.dataset.matchSkin;
  syncBrowserColor(targetDocument);
};

export const readThemeFromDocument = (targetDocument?: Document): ThemeId => {
  if (!targetDocument) return DEFAULT_THEME;
  const currentTheme = targetDocument.documentElement.dataset.theme;
  return isThemeId(currentTheme) ? currentTheme : DEFAULT_THEME;
};
