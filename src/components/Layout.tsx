import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { CalendarDays, Home, Dumbbell, UtensilsCrossed, Droplets, Moon, Scale, MessageCircle, Settings, LogOut, Sun, Ellipsis } from 'lucide-react';
import { Sheet } from './Sheet';
import { PageSkeleton } from './ui';
import { PullToRefresh } from './PullToRefresh';
import { supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeProvider';

const NAV = [
  { to: '/', label: 'Today', icon: Home },
  { to: '/week', label: 'Week', icon: CalendarDays },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell },
  { to: '/food', label: 'Food', icon: UtensilsCrossed },
  { to: '/water', label: 'Water', icon: Droplets },
  { to: '/sleep', label: 'Sleep', icon: Moon },
  { to: '/weight', label: 'Weight', icon: Scale },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/settings', label: 'Settings', icon: Settings },
];

// Mobile bottom bar: two tabs, raised Chat, one tab, More. The rest live in the More sheet.
const byPath = (...paths: string[]) => paths.map((p) => NAV.find((n) => n.to === p)!);
const MOBILE_LEFT = byPath('/', '/food');
const MOBILE_RIGHT = byPath('/workouts');
const MORE = byPath('/week', '/water', '/sleep', '/weight', '/settings');

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] ${isActive ? 'text-accent' : 'text-faint'}`;

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 transition ${
    isActive ? 'bg-accent/15 text-fg' : 'text-muted hover:text-fg hover:bg-surface-2'
  }`;

export default function Layout() {
  const { theme, toggle } = useTheme();
  const ThemeIcon = theme === 'dark' ? Sun : Moon;
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE.some((n) => pathname.startsWith(n.to));
  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar (desktop) */}
      <aside className="hidden md:flex md:w-60 flex-col gap-1 border-r border-line p-4 sticky top-0 h-screen">
        <div className="text-2xl font-bold px-3 py-4">
          Pulse<span className="text-accent">.</span>
        </div>
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={linkClass}>
            <Icon size={18} /> {label}
          </NavLink>
        ))}
        <button
          onClick={toggle}
          className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-faint hover:text-fg"
        >
          <ThemeIcon size={18} /> {theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
        <button
          onClick={() => supabase.auth.signOut()}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-faint hover:text-fg"
        >
          <LogOut size={18} /> Sign out
        </button>
      </aside>

      <PullToRefresh />

      {/* Top bar (mobile) */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <div className="flex h-14 items-center justify-between px-5">
          <NavLink to="/" className="text-xl font-bold">
            Pulse<span className="text-accent">.</span>
          </NavLink>
          <button onClick={toggle} aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'} className="rounded-lg p-2 text-faint hover:text-fg">
            <ThemeIcon size={18} />
          </button>
        </div>
      </header>

      {/* Page */}
      <main className="flex-1 p-5 md:p-8 pb-28 md:pb-8 max-w-5xl">
        <Suspense fallback={<PageSkeleton header />}>
          <Outlet />
        </Suspense>
      </main>

      {/* Bottom nav (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-end border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {MOBILE_LEFT.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={tabClass}>
            <Icon size={20} /> {label}
          </NavLink>
        ))}
        <NavLink to="/chat" aria-label="Chat" className="flex flex-1 justify-center">
          {({ isActive }) => (
            <span
              className={`-mt-5 mb-2 grid h-14 w-14 place-items-center rounded-full bg-accent text-on-accent shadow-lg ring-4 ring-bg transition ${
                isActive ? 'scale-105' : 'opacity-90'
              }`}
            >
              <MessageCircle size={24} />
            </span>
          )}
        </NavLink>
        {MOBILE_RIGHT.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={tabClass}>
            <Icon size={20} /> {label}
          </NavLink>
        ))}
        <button onClick={() => setMoreOpen(true)} className={tabClass({ isActive: moreActive })}>
          <Ellipsis size={20} /> More
        </button>
      </nav>

      {moreOpen && (
        <Sheet title="More" onClose={() => setMoreOpen(false)}>
          <div className="grid grid-cols-2 gap-2">
            {MORE.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl border px-4 py-3.5 font-medium ${
                    isActive ? 'border-accent bg-accent/10' : 'border-line bg-surface-2'
                  }`
                }
              >
                <Icon size={20} className="text-muted" /> {label}
              </NavLink>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
