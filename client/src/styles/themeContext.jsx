/**
 * FILE: client/src/styles/themeContext.jsx
 * PURPOSE (plain English): Manages the active color theme (Light, Dark, or High Contrast) and optional larger-font accessibility mode, saving choices in browser storage.
 * TECHNICAL NOTES: Updates `data-theme` and `data-large-font` attributes on `document.documentElement` and listens for OS color-scheme preferences when no manual preference is saved.
 */

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const THEME_KEY = 'leadpulse_theme';
const FONT_KEY = 'leadpulse_large_font';
const THEME_OPTIONS = ['light', 'dark', 'high-contrast'];

const ThemeContext = createContext(null);

/**
 * Resolves the initial theme from localStorage or OS `prefers-color-scheme`.
 * What: Checks saved theme string and falls back to OS dark/light preference.
 * Why: Synchronizes initial React state with the inline `<head>` boot script without flicker.
 * Returns: `'light' | 'dark' | 'high-contrast'`.
 */
function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(THEME_KEY);
  if (THEME_OPTIONS.includes(saved)) return saved;
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

/**
 * Provides theme state, theme setter, cycle helper, and large-font toggle.
 * What: Syncs React state with `<html data-theme="..." data-large-font="...">` and localStorage.
 * Why: Allows TopBar and SettingsPage to switch themes cleanly across the entire app and Recharts.
 * Returns: ThemeContext.Provider JSX element.
 */
export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);
  const [largeFont, setLargeFontState] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(FONT_KEY) === 'true';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (largeFont) {
      document.documentElement.setAttribute('data-large-font', 'true');
    } else {
      document.documentElement.removeAttribute('data-large-font');
    }
    window.localStorage.setItem(FONT_KEY, String(largeFont));
  }, [largeFont]);

  const setTheme = useCallback((next) => {
    if (THEME_OPTIONS.includes(next)) {
      setThemeState(next);
    }
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = THEME_OPTIONS.indexOf(prev);
      return THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length];
    });
  }, []);

  const toggleLargeFont = useCallback(() => {
    setLargeFontState((prev) => !prev);
  }, []);

  return (
    <ThemeContext.Provider
      value={{ theme, setTheme, cycleTheme, largeFont, setLargeFont: setLargeFontState, toggleLargeFont }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

/**
 * Hook returning current theme state and controls (`{ theme, setTheme, cycleTheme, largeFont, toggleLargeFont }`).
 * What: Reads ThemeContext safely (with a light-mode fallback if rendered standalone in unit tests).
 * Why: Lets charts and UI controls adapt gracefully even when tested outside ThemeProvider.
 * Returns: Theme state object.
 */
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: 'light',
      setTheme: () => {},
      cycleTheme: () => {},
      largeFont: false,
      setLargeFont: () => {},
      toggleLargeFont: () => {},
    };
  }
  return ctx;
}
