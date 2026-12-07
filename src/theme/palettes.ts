export type ThemeName = 'dark' | 'light';

/** All app colors live here. Components use them through Tailwind classes (bg-surface, text-muted…). */
export const palettes = {
  // Midnight lime
  dark: {
    bg: '#0a0a0a',
    surface: '#161616',
    surface2: '#202020',
    line: '#262626',
    fg: '#f5f5f5',
    muted: '#a3a3a3',
    faint: '#737373',
    accent: '#c6f432',
    onAccent: '#0a0a0a',
    water: '#38bdf8',
    food: '#fb923c',
    protein: '#34d399',
    sleep: '#a78bfa',
    weight: '#2dd4bf',
    good: '#4ade80',
    warn: '#fbbf24',
    bad: '#f87171',
  },
  // Arctic light
  light: {
    bg: '#f4f6fb',
    surface: '#ffffff',
    surface2: '#eef2f7',
    line: '#e2e8f0',
    fg: '#0f172a',
    muted: '#64748b',
    faint: '#94a3b8',
    accent: '#2563eb',
    onAccent: '#ffffff',
    water: '#0ea5e9',
    food: '#f97316',
    protein: '#10b981',
    sleep: '#7c3aed',
    weight: '#0d9488',
    good: '#16a34a',
    warn: '#d97706',
    bad: '#dc2626',
  },
} satisfies Record<ThemeName, Record<string, string>>;

export type Palette = (typeof palettes)['dark'];

const KEY = 'pulse-theme';

export function initialTheme(): ThemeName {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* storage unavailable */ }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** Writes the palette as CSS variables (--bg, --surface…) on <html>. */
export function applyTheme(name: ThemeName) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(palettes[name])) {
    root.style.setProperty(`--${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`, v);
  }
  root.style.colorScheme = name;
  root.dataset.theme = name;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palettes[name].bg);
  try { localStorage.setItem(KEY, name); } catch { /* ignore */ }
}
