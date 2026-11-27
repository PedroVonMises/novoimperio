import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'ni_theme_mode';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
}

/** Safe default so isolated unit renders work without a ThemeProvider. */
const DEFAULT_VALUE: ThemeContextValue = {
  theme: 'light',
  isDark: false,
  toggleTheme: () => {},
  setTheme: () => {},
};

export const ThemeContext = createContext<ThemeContextValue>(DEFAULT_VALUE);

function readSavedTheme(): ThemeMode | null {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : null;
  } catch {
    return null;
  }
}

function devicePrefersDark(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
  } catch {
    return false;
  }
}

function readInitialTheme(): ThemeMode {
  return readSavedTheme() ?? (devicePrefersDark() ? 'dark' : 'light');
}

/** Auto detection only paints the DOM; it never writes an implicit preference. */
function applyTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  root.dataset.theme = theme;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme === 'dark' ? '#121212' : '#FFFFFF';
  }
}

function persistTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / private-mode errors.
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);
  const hasManualOverride = useRef(readSavedTheme() !== null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    let media: MediaQueryList | null = null;
    try {
      media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
    } catch {
      media = null;
    }
    if (!media) return;

    const handleChange = (event: MediaQueryListEvent | MediaQueryList) => {
      if (hasManualOverride.current) return;
      setThemeState(event.matches ? 'dark' : 'light');
    };

    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleChange);
      return () => media?.removeEventListener?.('change', handleChange);
    }
    if (typeof media.addListener === 'function') {
      media.addListener(handleChange);
      return () => media?.removeListener?.(handleChange);
    }
    return undefined;
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    hasManualOverride.current = true;
    persistTheme(next);
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, isDark: theme === 'dark', toggleTheme, setTheme }),
    [theme, toggleTheme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export default useTheme;
