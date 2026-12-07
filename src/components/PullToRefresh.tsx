import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';

const THRESHOLD = 70; // px of (damped) pull needed to refresh
const MAX = 110;

/**
 * Touch pull-to-refresh for the installed app (no browser reload button there).
 * Refetches the active queries instead of reloading the page.
 * Starts only when the page is scrolled to the top, no sheet is open (body overflow hidden),
 * the touch isn't in a form field, and no scrollable parent is scrolled down.
 */
export function PullToRefresh() {
  const qc = useQueryClient();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let startX = 0;
    let startY: number | null = null;
    let dist = 0;
    let decided = false; // first move decides vertical pull vs horizontal swipe

    const canStart = (target: EventTarget | null) => {
      if (busy.current || window.scrollY > 0 || document.body.style.overflow === 'hidden') return false;
      for (let el = target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
        if (el.matches('input, textarea, select, [contenteditable="true"]')) return false;
        if (el.scrollTop > 0) return false;
      }
      return true;
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !canStart(e.target)) {
        startY = null;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dist = 0;
      decided = false;
    };

    const onMove = (e: TouchEvent) => {
      if (startY == null) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (!decided) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        decided = true;
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
          startY = null; // scrolling up or swiping sideways: not a pull
          return;
        }
      }
      dist = Math.max(0, Math.min(dy * 0.5, MAX));
      if (dist > 0 && e.cancelable) e.preventDefault(); // stop the page bounce while pulling
      setPull(dist);
    };

    const onEnd = async () => {
      if (startY == null) return;
      startY = null;
      if (dist < THRESHOLD) {
        setPull(0);
        return;
      }
      busy.current = true;
      setRefreshing(true);
      setPull(THRESHOLD * 0.8);
      const minSpin = new Promise((r) => setTimeout(r, 600));
      try {
        await Promise.all([qc.refetchQueries({ type: 'active' }), minSpin]);
      } finally {
        busy.current = false;
        setRefreshing(false);
        setPull(0);
      }
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [qc]);

  if (pull === 0 && !refreshing) return null;
  const progress = Math.min(1, pull / THRESHOLD);
  return (
    <div
      aria-live="polite"
      aria-label={refreshing ? 'Refreshing' : undefined}
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+3.5rem)] z-40 flex justify-center md:top-4"
      style={{ transform: `translateY(${pull - 36}px)`, transition: settleTransition(pull, refreshing) }}
    >
      <div
        className={`grid h-9 w-9 place-items-center rounded-full border border-line bg-surface shadow-md ${progress >= 1 || refreshing ? 'text-accent' : 'text-muted'}`}
        style={{ opacity: Math.max(progress, refreshing ? 1 : 0) }}
      >
        <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)` }} />
      </div>
    </div>
  );
}

// Follow the finger exactly while pulling; animate only when settling or springing back.
function settleTransition(pull: number, refreshing: boolean) {
  return refreshing || pull === 0 ? 'transform 0.2s ease-out' : 'none';
}
