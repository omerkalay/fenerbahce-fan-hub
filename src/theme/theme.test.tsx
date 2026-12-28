// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../contexts/ThemeContext';
import { useTheme } from '../contexts/themeContextDef';
import {
  applyBackdropToDocument,
  applyThemeToDocument,
  applyMatchSkinToDocument,
  DEFAULT_THEME,
  loadTheme,
  persistTheme,
  THEME_STORAGE_KEY,
  WHITE_KIT_ENABLED_STORAGE_KEY,
} from './theme';

const listeners = vi.hoisted(() => ({ emit: (_value: unknown) => {} }));

vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
  ref: vi.fn(),
  onValue: (_ref: unknown, onNext: (snapshot: { val: () => unknown }) => void) => {
    listeners.emit = (value) => onNext({ val: () => value });
    return () => undefined;
  },
}));

const ThemeHarness = () => {
  const { theme, setTheme } = useTheme();
  return (
    <button type="button" onClick={() => setTheme('white-kit')}>
      {theme}
    </button>
  );
};

describe('theme storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-match-skin');
    document.documentElement.removeAttribute('style');
    document.head.innerHTML = '<meta name="theme-color" content="#0f172a">';
  });

  it('falls back to classic for missing and invalid values', () => {
    expect(loadTheme(window.localStorage)).toBe(DEFAULT_THEME);

    window.localStorage.setItem(THEME_STORAGE_KEY, 'unknown-theme');
    expect(loadTheme(window.localStorage)).toBe(DEFAULT_THEME);
  });

  it('loads and persists a valid theme', () => {
    expect(persistTheme('white-kit', window.localStorage)).toBe(true);
    expect(loadTheme(window.localStorage)).toBe('white-kit');
  });

  it('survives storage access errors', () => {
    const throwingStorage = {
      getItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    };

    expect(loadTheme(throwingStorage)).toBe(DEFAULT_THEME);
    expect(persistTheme('white-kit', throwingStorage)).toBe(false);
  });

  it('applies the document theme and browser chrome color together', () => {
    applyThemeToDocument('white-kit', document);

    expect(document.documentElement.dataset.theme).toBe('white-kit');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#F5F0E1');
  });

  it('keeps the browser color aligned across match skin and theme transitions', () => {
    const color = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
    applyThemeToDocument('classic', document);
    expect(color()).toBe('#01051b');
    applyMatchSkinToDocument('ucl-night', document);
    expect(document.documentElement.dataset.matchSkin).toBe('ucl-night');
    expect(color()).toBe('#0d2280');
    applyMatchSkinToDocument('cup-europa', document);
    expect(color()).toBe('#070f33');
    applyMatchSkinToDocument('ucl-night', document);
    applyThemeToDocument('classic', document);
    expect(color()).toBe('#0d2280');
    applyThemeToDocument('white-kit', document);
    expect(color()).toBe('#F5F0E1');
    applyThemeToDocument('classic', document);
    applyMatchSkinToDocument('default', document);
    expect(document.documentElement.dataset.matchSkin).toBeUndefined();
    expect(color()).toBe('#01051b');
  });

  it('matches the browser color to the plain backdrop outside match skins', () => {
    const color = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
    applyThemeToDocument('classic', document);
    applyBackdropToDocument('plain', document);
    expect(color()).toBe('#040919');
    applyMatchSkinToDocument('ucl-night', document);
    expect(color()).toBe('#0d2280');
    applyThemeToDocument('white-kit', document);
    expect(color()).toBe('#F5F0E1');
    applyThemeToDocument('classic', document);
    applyMatchSkinToDocument('default', document);
    applyBackdropToDocument('motion', document);
    expect(color()).toBe('#01051b');
  });
});

describe('ThemeProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(WHITE_KIT_ENABLED_STORAGE_KEY, 'on');
    document.documentElement.dataset.theme = 'classic';
    document.head.innerHTML = '<meta name="theme-color" content="#0f172a">';
  });

  it('updates the UI, document, and local storage immediately', async () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'classic' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'white-kit' })).toBeDefined();
    });
    expect(document.documentElement.dataset.theme).toBe('white-kit');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('white-kit');
  });

  it('reacts to a theme change from another tab', async () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', {
        key: THEME_STORAGE_KEY,
        newValue: 'white-kit',
      }));
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'white-kit' })).toBeDefined();
    });
    expect(document.documentElement.dataset.theme).toBe('white-kit');
  });

  it('moves white kit fans to classic while it is off and restores their choice when it returns', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'white-kit');
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );
    expect(screen.getByRole('button', { name: 'white-kit' })).toBeDefined();

    act(() => listeners.emit(null));
    expect(screen.getByRole('button', { name: 'classic' })).toBeDefined();
    expect(document.documentElement.dataset.theme).toBe('classic');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('white-kit');
    expect(window.localStorage.getItem(WHITE_KIT_ENABLED_STORAGE_KEY)).toBe('off');

    act(() => listeners.emit(true));
    expect(screen.getByRole('button', { name: 'white-kit' })).toBeDefined();
  });
});
