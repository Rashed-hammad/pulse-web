import { createContext, useContext, useState, type ReactNode } from 'react';
import { applyTheme, initialTheme, palettes, type Palette, type ThemeName } from './palettes';

type Ctx = { theme: ThemeName; colors: Palette; setTheme: (t: ThemeName) => void; toggle: () => void };
const ThemeContext = createContext<Ctx | null>(null);

// Apply before the first render so there's no flash of the wrong theme.
const start = initialTheme();
applyTheme(start);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(start);
  const setTheme = (t: ThemeName) => { applyTheme(t); setThemeState(t); };
  return (
    <ThemeContext.Provider
      value={{ theme, colors: palettes[theme], setTheme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
