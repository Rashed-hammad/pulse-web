import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { ArrowUp, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PageHeader } from '../components/ui';
import { RichText } from '../components/RichText';

type Msg = { role: 'user' | 'pulse'; text: string; at: number; failed?: boolean };

const STORAGE_KEY = 'pulse-chat';
const KEEP = 60;
const SUGGESTIONS = ['How am I doing today?', 'Log 500 ml water', 'Had 3 eggs and toast for breakfast', 'How did I sleep this week?'];

function loadHistory(): Msg[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Msg[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(msgs: Msg[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(msgs.slice(-KEEP)));
  } catch {
    /* storage unavailable: history just won't persist */
  }
}

async function ask(message: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ reply: string }>('pulse-chat', { body: { message } });
  if (error) {
    // Surface the function's own { error } message when there is one.
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      if (body?.error) throw new Error(body.error);
    }
    throw error;
  }
  if (!data?.reply) throw new Error('Empty reply');
  return data.reply;
}

function time(at: number) {
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Beirut' });
}

export default function Chat() {
  const qc = useQueryClient();
  const [msgs, setMsgs] = useState<Msg[]>(loadHistory);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    saveHistory(msgs);
  }, [msgs]);

  const send = useMutation({
    mutationFn: ask,
    onSuccess: (reply) => {
      setMsgs((m) => [...m, { role: 'pulse', text: reply, at: Date.now() }]);
      // The agent may have logged water/meals/workouts/weight: refresh everything.
      qc.invalidateQueries();
    },
    onError: (e) => setMsgs((m) => [...m, { role: 'pulse', text: (e as Error).message || 'Something went wrong', at: Date.now(), failed: true }]),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, send.isPending]);

  function submit(text = draft) {
    const message = text.trim();
    if (!message || send.isPending) return;
    setMsgs((m) => [...m, { role: 'user', text: message, at: Date.now() }]);
    setDraft('');
    send.mutate(message);
    inputRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends on desktop; Shift+Enter (and the iPhone return key) add a new line.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <div className="flex h-[calc(100dvh-11.75rem)] flex-col md:h-[calc(100dvh-4rem)]">
      <PageHeader title="Chat" subtitle="Same Pulse as on Telegram">
        {msgs.length > 0 && (
          <button
            onClick={() => setMsgs([])}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-fg"
          >
            <Trash2 size={15} /> Clear
          </button>
        )}
      </PageHeader>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-line bg-surface p-4">
        {msgs.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <p className="text-muted">Ask anything or log something.</p>
            <div className="flex max-w-md flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => submit(s)} className="rounded-full border border-line px-3 py-1.5 text-sm text-muted hover:border-accent hover:text-fg">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {msgs.map((m, i) => (
              <li key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-2xl px-3.5 py-2 ${
                    m.role === 'user'
                      ? 'rounded-br-md bg-accent text-on-accent'
                      : m.failed
                        ? 'rounded-bl-md border border-bad/40 bg-bad/10 text-bad'
                        : 'rounded-bl-md bg-surface-2'
                  }`}
                >
                  {m.role === 'pulse' && !m.failed ? <RichText text={m.text} /> : m.text}
                </div>
                <span className="mt-0.5 px-1 text-[11px] text-faint">{time(m.at)}</span>
              </li>
            ))}
            {send.isPending && (
              <li className="flex">
                <div className="flex gap-1 rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3" aria-label="Pulse is typing">
                  {[0, 150, 300].map((d) => (
                    <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
                  ))}
                </div>
              </li>
            )}
          </ul>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e: FormEvent) => { e.preventDefault(); submit(); }}
        className="mt-3 flex items-end gap-2 rounded-2xl border border-line bg-surface p-2 focus-within:border-accent"
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          maxLength={2000}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Message Pulse…"
          className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-base outline-none field-sizing-content"
        />
        <button
          disabled={!draft.trim() || send.isPending}
          aria-label="Send"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent disabled:opacity-40"
        >
          <ArrowUp size={20} />
        </button>
      </form>
    </div>
  );
}
