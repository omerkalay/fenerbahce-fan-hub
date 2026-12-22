import { createContext, useContext } from 'react';
import type { ThemeId } from '../theme/theme';

export interface ThemeContextType {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  /** Admin switch: while false the white kit is hidden from everyone. */
  whiteKitEnabled: boolean;
}

export const ThemeContext = createContext<ThemeContextType>({
  theme: 'classic',
  setTheme: () => undefined,
  whiteKitEnabled: false,
});

export const useTheme = () => useContext(ThemeContext);
