import { useEffect, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';

export const inputClass =
  'w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-base outline-none focus:border-accent';

/** Labelled input. text-base keeps iOS Safari from zooming on focus. */
export function Field({ label, hint, ...props }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <input className={inputClass} {...props} />
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/70 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:text-fg">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Sheet with a form: fields, error line, Save and (when editing) Delete. Undo comes from the caller's toast. */
export function FormSheet({
  title, onClose, onSubmit, saving, error, onDelete, deleting, children,
}: {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  saving: boolean;
  error: string | null;
  onDelete?: () => void;
  deleting?: boolean;
  children: ReactNode;
}) {
  const busy = saving || !!deleting;

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {children}
        {error && <p className="text-sm text-bad">{error}</p>}
        <div className="flex gap-2 pt-1">
          {onDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={onDelete}
              className="rounded-xl border border-bad/40 px-4 py-2.5 font-semibold text-bad hover:bg-bad/10 disabled:opacity-50"
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
          <button
            disabled={busy}
            className="flex-1 rounded-xl bg-accent py-2.5 font-semibold text-on-accent hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
