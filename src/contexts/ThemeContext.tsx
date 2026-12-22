import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import { ThemeContext } from './themeContextDef';
import {
  applyThemeToDocument,
  DEFAULT_THEME,
  isThemeId,
  loadTheme,
  loadWhiteKitEnabled,
  persistTheme,
  persistWhiteKitEnabled,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ThemeId,
} from '../theme/theme';

const getBrowserStorage = (): Storage | undefined => {
  if (typeof window === 'undefined') return undefined;

  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  /* What this device picked. It survives while the white kit is switched off,
     so those fans get it back if an admin turns the theme on again. */
  const [preference, setPreference] = useState<ThemeId>(() => loadTheme(getBrowserStorage()));
  /* Last known answer from the server, so the first paint matches it. */
  const [whiteKitEnabled, setWhiteKitEnabled] = useState(() => loadWhiteKitEnabled(getBrowserStorage()));
  const theme = resolveTheme(preference, whiteKitEnabled);

  const setTheme = useCallback((nextTheme: ThemeId) => {
    persistTheme(nextTheme, getBrowserStorage());
    setPreference(nextTheme);
  }, []);

  useEffect(() => {
    applyThemeToDocument(theme, document);
  }, [theme]);

  useEffect(() => onValue(
    ref(database, 'cache/appearance/whiteKitEnabled'),
    (snapshot) => {
      const enabled = snapshot.val() === true;
      persistWhiteKitEnabled(enabled, getBrowserStorage());
      setWhiteKitEnabled(enabled);
    },
    (error) => {
      console.warn('Theme availability could not be loaded; keeping the last known value:', error);
    },
  ), []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      setPreference(isThemeId(event.newValue) ? event.newValue : DEFAULT_THEME);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, whiteKitEnabled }}>
      {children}
    </ThemeContext.Provider>
  );
};
