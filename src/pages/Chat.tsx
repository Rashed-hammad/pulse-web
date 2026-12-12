import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { ArrowUp, ImagePlus, Mic, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PageHeader } from '../components/ui';
import { RichText } from '../components/RichText';
import { useToast } from '../components/Toast';
import { blobToDataUrl, extFor, formatClock, scaleImage, useRecorder, type Recording } from '../lib/media';

type Msg = {
  role: 'user' | 'pulse';
  text: string;
  at: number;
  failed?: boolean;
  image?: string; // small JPEG data URL (kept in history)
  voice?: number; // voice note length in seconds
  heard?: string; // transcript of the voice note, from n8n
};

type Attachment = { kind: 'photo' | 'voice'; blob: Blob };
type Outgoing = { at: number; text: string; file?: Attachment };
type Reply = { reply: string; heard?: string };

const STORAGE_KEY = 'pulse-chat';
const KEEP = 60;
const MAX_VOICE_SEC = 60;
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

async function ask({ text, file }: Outgoing): Promise<Reply> {
  let body: FormData | { message: string } = { message: text };
  if (file) {
    body = new FormData();
    body.append('message', text);
    body.append('type', file.kind);
    // Field name "data" = the binary property n8n's Telegram "Get File" also produces.
    body.append('data', file.blob, `${file.kind}.${extFor(file.blob.type)}`);
  }
  const { data, error } = await supabase.functions.invoke<Reply>('pulse-chat', { body });
  if (error) {
    // Surface the function's own { error } message when there is one.
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      if (body?.error) throw new Error(body.error);
    }
    throw error;
  }
  if (!data?.reply) throw new Error('Empty reply');
  return data;
}

function time(at: number) {
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Beirut' });
}

export default function Chat() {
  const qc = useQueryClient();
  const [msgs, setMsgs] = useState<Msg[]>(loadHistory);
  const [draft, setDraft] = useState('');
  const [photo, setPhoto] = useState<{ blob: Blob; thumb: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const recorder = useRecorder(sendVoice, MAX_VOICE_SEC);

  useEffect(() => {
    saveHistory(msgs);
  }, [msgs]);

  const send = useMutation({
    mutationFn: ask,
    onSuccess: ({ reply, heard }, sent) => {
      setMsgs((m) => [
        ...m.map((x) => (heard && x.at === sent.at ? { ...x, heard } : x)),
        { role: 'pulse', text: reply, at: Date.now() },
      ]);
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
    if ((!message && !photo) || send.isPending) return;
    const at = Date.now();
    setMsgs((m) => [...m, { role: 'user', text: message, at, image: photo?.thumb }]);
    send.mutate({ at, text: message, file: photo ? { kind: 'photo', blob: photo.blob } : undefined });
    setDraft('');
    setPhoto(null);
    inputRef.current?.focus();
  }

  function sendVoice({ blob, seconds }: Recording) {
    const at = Date.now();
    setMsgs((m) => [...m, { role: 'user', text: '', at, voice: seconds }]);
    send.mutate({ at, text: '', file: { kind: 'voice', blob } });
  }

  async function startRecording() {
    try {
      await recorder.start();
    } catch (e) {
      const denied = (e as Error).name === 'NotAllowedError';
      toast(denied ? 'Microphone access was denied' : (e as Error).message || 'Could not start recording');
    }
  }

  async function onPickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      // ~1600px for Pulse to read, a tiny thumbnail for the chat history.
      const [blob, thumb] = await Promise.all([scaleImage(file, 1600, 0.85), scaleImage(file, 320, 0.7).then(blobToDataUrl)]);
      setPhoto({ blob, thumb });
      inputRef.current?.focus();
    } catch (err) {
      toast((err as Error).message);
    }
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
                  {m.image && <img src={m.image} alt="" className={`-mx-1.5 max-h-60 rounded-xl object-cover ${m.text ? 'mt-0.5 mb-1.5' : 'my-0.5'}`} />}
                  {m.voice != null && (
                    <span className="flex items-center gap-1.5">
                      <Mic size={15} /> Voice note · {formatClock(m.voice)}
                    </span>
                  )}
                  {m.heard && <span className="mt-1 block text-sm italic opacity-80">🎙️ Heard: {m.heard}</span>}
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
        className="mt-3 rounded-2xl border border-line bg-surface p-2 focus-within:border-accent"
      >
        {photo && (
          <div className="relative mb-2 ml-1 inline-block">
            <img src={photo.thumb} alt="Attached photo" className="h-20 rounded-lg object-cover" />
            <button
              type="button"
              onClick={() => setPhoto(null)}
              aria-label="Remove photo"
              className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-fg"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {recorder.recording ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={recorder.cancel}
              aria-label="Cancel recording"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg"
            >
              <X size={20} />
            </button>
            <div className="flex flex-1 items-center gap-2 px-1">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-bad" />
              <span className="tabular-nums">{formatClock(recorder.seconds)}</span>
              <span className="text-sm text-faint">/ {formatClock(MAX_VOICE_SEC)}</span>
            </div>
            <button
              type="button"
              onClick={recorder.stop}
              aria-label="Send voice note"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent"
            >
              <ArrowUp size={20} />
            </button>
          </div>
        ) : (
          <div className="flex items-end gap-1">
            <input ref={fileRef} type="file" accept="image/*" onChange={onPickPhoto} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={send.isPending}
              aria-label="Attach photo"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-40"
            >
              <ImagePlus size={20} />
            </button>
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={2000}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={photo ? 'Add a caption…' : 'Message Pulse…'}
              className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-base outline-none field-sizing-content"
            />
            {draft.trim() || photo ? (
              <button
                disabled={send.isPending}
                aria-label="Send"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent disabled:opacity-40"
              >
                <ArrowUp size={20} />
              </button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                disabled={send.isPending}
                aria-label="Record voice note"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent disabled:opacity-40"
              >
                <Mic size={20} />
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
