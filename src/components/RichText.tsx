import type { ReactNode } from 'react';

// Minimal Markdown for chat replies: **bold** / *bold* (Telegram style), _italic_, `code`,
// "- " / "• " bullet lists, "1. " numbered lists, "# " headings, blank-line paragraphs.
// Builds React nodes (no HTML injection).

const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*|(?<![A-Za-z0-9])_[^_\n]+_(?![A-Za-z0-9])|`[^`\n]+`)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(INLINE)) {
    const t = m[0];
    if (m.index > last) out.push(text.slice(last, m.index));
    if (t.startsWith('**')) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('*')) out.push(<strong key={k++}>{t.slice(1, -1)}</strong>);
    else if (t.startsWith('_')) out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    else out.push(<code key={k++} className="rounded bg-bg/60 px-1 py-0.5 text-[0.9em]">{t.slice(1, -1)}</code>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[]; start: number }
  | { kind: 'h'; text: string };

const BULLET = /^\s*[-•*]\s+(.*)$/;
const NUMBER = /^\s*(\d+)[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const prev = blocks.at(-1);
    let m: RegExpMatchArray | null;
    if (!line.trim()) {
      blocks.push({ kind: 'p', lines: [] }); // paragraph break; empty ones are dropped below
    } else if ((m = line.match(HEADING))) {
      blocks.push({ kind: 'h', text: m[1] });
    } else if ((m = line.match(BULLET))) {
      if (prev?.kind === 'ul') prev.items.push(m[1]);
      else blocks.push({ kind: 'ul', items: [m[1]] });
    } else if ((m = line.match(NUMBER))) {
      if (prev?.kind === 'ol') prev.items.push(m[2]);
      else blocks.push({ kind: 'ol', items: [m[2]], start: Number(m[1]) });
    } else if (prev?.kind === 'p') {
      prev.lines.push(line);
    } else {
      blocks.push({ kind: 'p', lines: [line] });
    }
  }
  return blocks.filter((b) => b.kind !== 'p' || b.lines.length > 0);
}

export function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {parse(text).map((b, i) => {
        switch (b.kind) {
          case 'h':
            return <p key={i} className="font-semibold">{inline(b.text)}</p>;
          case 'ul':
            return (
              <ul key={i} className="list-disc space-y-0.5 pl-5">
                {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
              </ul>
            );
          case 'ol':
            return (
              <ol key={i} start={b.start} className="list-decimal space-y-0.5 pl-5">
                {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
              </ol>
            );
          default:
            return (
              <p key={i}>
                {b.lines.map((l, j) => (
                  <span key={j}>
                    {j > 0 && <br />}
                    {inline(l)}
                  </span>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
