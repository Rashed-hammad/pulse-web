import { useCallback, useEffect, useRef, useState } from 'react';

/** Downscale an image so its longest side is at most `max` px and re-encode as JPEG. */
export async function scaleImage(src: Blob, max: number, quality: number): Promise<Blob> {
  const url = URL.createObjectURL(src);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image'));
      el.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that image'))), 'image/jpeg', quality),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** File extension for an uploaded blob (Whisper looks at it). */
export function extFor(type: string) {
  if (type.includes('jpeg')) return 'jpg';
  if (type.includes('mp4') || type.includes('m4a') || type.includes('aac')) return 'm4a';
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('webm')) return 'webm';
  return type.split('/')[1]?.split(';')[0] || 'bin';
}

function pickAudioType() {
  if (typeof MediaRecorder === 'undefined') return '';
  // Chrome/Firefox → webm/opus, Safari/iPhone → mp4/aac.
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

export type Recording = { blob: Blob; seconds: number };

/** Tap-to-record voice notes. Calls onDone when stopped (manually or at maxSec); cancel() discards. */
export function useRecorder(onDone: (r: Recording) => void, maxSec = 60) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const cancelled = useRef(false);
  const startedAt = useRef(0);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const stop = useCallback(() => {
    if (recRef.current?.state === 'recording') recRef.current.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelled.current = true;
    stop();
  }, [stop]);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Voice recording needs HTTPS and a recent browser');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const type = pickAudioType();
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    cancelled.current = false;
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recRef.current = null;
      setRecording(false);
      if (cancelled.current || !chunks.length) return;
      const secs = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
      onDoneRef.current({ blob: new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' }), seconds: secs });
    };
    rec.start();
    recRef.current = rec;
    startedAt.current = Date.now();
    setSeconds(0);
    setRecording(true);
  }, []);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt.current) / 1000);
      setSeconds(s);
      if (s >= maxSec) stop();
    }, 250);
    return () => clearInterval(id);
  }, [recording, maxSec, stop]);

  // Release the mic if the page unmounts mid-recording.
  useEffect(() => cancel, [cancel]);

  return { recording, seconds, start, stop, cancel };
}

export function formatClock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
