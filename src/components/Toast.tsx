import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type Action = { label: string; run: () => Promise<void> | void };
type ToastState = { id: number; message: string; action?: Action };
type Show = (message: string, action?: Action) => void;

const ToastContext = createContext<Show>(() => {});

/** One toast at a time, above the mobile bottom bar. Toasts with an action (Undo) stay 5 s, others 2.5 s. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback<Show>((message, action) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), message, action });
    timer.current = window.setTimeout(() => setToast(null), action ? 5000 : 2500);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function runAction(action: Action) {
    window.clearTimeout(timer.current);
    setToast(null);
    try {
      await action.run();
    } catch (e) {
      show(`Couldn't undo: ${(e as Error)?.message ?? e}`);
    }
  }

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 md:bottom-6"
      >
        {toast && (
          <div
            key={toast.id}
            className="pointer-events-auto flex max-w-sm items-center gap-4 rounded-xl border border-line bg-surface-2 py-2.5 pl-4 pr-2 text-sm shadow-lg"
          >
            <span>{toast.message}</span>
            {toast.action ? (
              <button onClick={() => runAction(toast.action!)} className="rounded-lg px-2.5 py-1 font-semibold text-accent hover:bg-accent/10">
                {toast.action.label}
              </button>
            ) : (
              <span className="w-1" />
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
