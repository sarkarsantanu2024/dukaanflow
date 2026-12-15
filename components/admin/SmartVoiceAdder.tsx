'use client';

/**
 * The AI mic: say every item in one go, and a model fills in the form.
 *
 * The owner taps once, lists their items however they talk — Bengali, Hindi,
 * English, mixed, "চাল এক কেজি ষাট টাকা, ডাল আধা কেজি পঞ্চাশ" — and taps
 * again. The recording goes to the server, a model works out each item's
 * name (in all three languages), pack size and price, and they land in the
 * add form's rows to be checked and saved. Nothing is saved without Save.
 *
 * Two ways in, chosen by what the server has (`GET …/voice-items`):
 *   - audio: the recording itself, as 16 kHz mono WAV (the model hears it);
 *   - text: the phone's own speech-to-text, sent for the model to correct and
 *     read (when the server only has a model that does not take audio).
 * Neither: `fallback` — the older mic that works sentence by sentence on the
 * phone — is shown instead.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MicButton } from '@/components/voice/MicButton';
import { useVoice } from '@/components/voice/useVoice';
import { ownerDict } from '@/lib/owner-i18n';
import type { Locale } from '@/lib/i18n';
import type { VoiceLang } from '@/lib/speech';
import { splitSpokenItems, type KnownName, type SplitItem } from '@/lib/spoken-names';

export type SmartDraft = {
  name: string;
  nameBn: string;
  nameHi: string;
  unit: string;
  pricePaise: number | null;
};

type Mode = 'checking' | 'audio' | 'text' | 'none';
type Phase = 'idle' | 'recording' | 'working';

/** A recording is cut off here, so it always fits in one request. */
const MAX_SECONDS = 90;
const SAMPLE_RATE = 16_000;

const LANG_FOR_LOCALE: Record<Locale, VoiceLang> = { en: 'en-IN', bn: 'bn-IN', hi: 'hi-IN' };

export function SmartVoiceAdder({
  slug,
  locale,
  known,
  onItems,
  fallback,
}: {
  slug: string;
  locale: Locale;
  /** The shop's own items, then its kind of shop's list: matched on the phone, free. */
  known: KnownName[];
  onItems: (items: SmartDraft[]) => void;
  fallback: React.ReactNode;
}) {
  const t = ownerDict(locale);
  const [mode, setMode] = useState<Mode>('checking');
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'bad' } | null>(null);
  const [heard, setHeard] = useState('');
  const [seconds, setSeconds] = useState(0);

  /** Whether the server has an AI to check names that are on no list. */
  const [aiText, setAiText] = useState(false);
  const knownRef = useRef(known);
  knownRef.current = known;

  /**
   * CHEAPEST FIRST. The phone's own speech-to-text costs nothing, so it is the
   * mic wherever the phone has one (every Android Chrome does). Sending the
   * recording itself to the AI costs money on every tap, so that is only for
   * a phone with no speech-to-text.
   */
  useEffect(() => {
    let alive = true;
    const speechOk =
      typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
    fetch(`/api/admin/shop/${slug}/voice-items`)
      .then((response) => (response.ok ? response.json() : { audio: false, text: false }))
      .catch(() => ({ audio: false, text: false }))
      .then((can: { audio: boolean; text: boolean }) => {
        if (!alive) return;
        setAiText(can.text);
        const recorderOk = 'MediaRecorder' in window && !!navigator.mediaDevices;
        setMode(speechOk ? 'text' : can.audio && recorderOk ? 'audio' : 'none');
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  /* ---------------- sending ---------------- */

  const deliver = useCallback(
    (items: SmartDraft[]) => {
      if (items.length === 0) {
        setMessage({ text: t.smartVoiceNone, tone: 'bad' });
        return;
      }
      onItems(items);
      setMessage({ text: t.smartVoiceAdded.replace('{n}', String(items.length)), tone: 'ok' });
    },
    [onItems, t],
  );

  /**
   * Asks the AI. `local` is what the phone already worked out: used instead
   * when the AI is busy, out of free requests, or not there at all — the owner
   * still gets the names they said, never an error and empty rows.
   */
  const send = useCallback(
    async (body: { audio?: { data: string; mime: string }; transcript?: string }, local?: SmartDraft[]) => {
      setPhase('working');
      setMessage(null);
      try {
        const response = await fetch(`/api/admin/shop/${slug}/voice-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = (await response.json().catch(() => ({}))) as {
          heard?: string;
          items?: SmartDraft[];
          error?: string;
        };
        if (!response.ok || !(result.items ?? []).length) {
          if (local?.length) deliver(local);
          else setMessage({ text: response.ok ? t.smartVoiceNone : (result.error ?? t.smartVoiceFailed), tone: 'bad' });
          return;
        }
        setHeard(result.heard ?? '');
        deliver(result.items ?? []);
      } catch {
        if (local?.length) deliver(local);
        else setMessage({ text: t.smartVoiceFailed, tone: 'bad' });
      } finally {
        setPhase('idle');
      }
    },
    [slug, deliver, t],
  );

  /* ---------------- audio mode ---------------- */

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopAudio = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }, []);

  async function startAudio() {
    setMessage(null);
    setHeard('');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch {
      setMessage({ text: t.smartVoiceNoMic, tone: 'bad' });
      return;
    }
    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
      if (blob.size < 1000) {
        setPhase('idle');
        setMessage({ text: t.smartVoiceNone, tone: 'bad' });
        return;
      }
      setPhase('working');
      try {
        // WAV, because every model reads it; a phone records webm or mp4.
        const data = await toWavBase64(blob);
        await send({ audio: { data, mime: 'audio/wav' } });
      } catch {
        setPhase('idle');
        setMessage({ text: t.smartVoiceFailed, tone: 'bad' });
      }
    };
    recorderRef.current = recorder;
    recorder.start();
    setPhase('recording');
    setSeconds(0);
    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS) stopAudio();
    }, 500);
  }

  useEffect(() => () => stopAudio(), [stopAudio]);

  /* ---------------- text mode ---------------- */

  const phrasesRef = useRef<string[]>([]);
  const voice = useVoice({
    lang: LANG_FOR_LOCALE[locale],
    idleStopMs: 0,
    onPhrase: (alternatives) => {
      if (alternatives[0]) phrasesRef.current.push(alternatives[0]);
    },
  });

  function startText() {
    setMessage(null);
    setHeard('');
    phrasesRef.current = [];
    voice.start();
    setPhase('recording');
  }

  function stopText() {
    voice.stop();
    // The last sentence arrives a moment after stop; wait for it.
    window.setTimeout(() => {
      const phrases = phrasesRef.current.filter((phrase) => phrase.trim());
      const transcript = phrases.join('। ');
      setHeard(transcript);
      if (!transcript.trim()) {
        setPhase('idle');
        setMessage({ text: t.smartVoiceNone, tone: 'bad' });
        return;
      }
      // Free: matched on the phone against the shop's lists.
      const local = splitSpokenItems(phrases, knownRef.current).map(toDraft);
      const allKnown = local.length > 0 && local.every((item) => item.known);
      // The AI only when something said is on no list, and there is one.
      if (allKnown || !aiText) {
        setPhase('idle');
        deliver(local);
        return;
      }
      void send({ transcript }, local);
    }, 900);
  }

  /* ---------------- render ---------------- */

  if (mode === 'none') return <>{fallback}</>;

  const recording = phase === 'recording';
  const working = phase === 'working';

  function toggle() {
    if (working || mode === 'checking') return;
    if (mode === 'audio') {
      if (recording) stopAudio();
      else void startAudio();
    } else if (recording) stopText();
    else startText();
  }

  return (
    <div className="rounded-2xl border border-glass-edge bg-glass p-4 shadow-raised">
      <div className="flex items-start gap-3">
        <MicButton listening={recording} onClick={toggle} label={t.voiceTitle} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-slate-900">{t.voiceTitle}</h2>
          <p className="mt-1 text-sm text-slate-600" aria-live="polite">
            {working
              ? t.smartVoiceWorking
              : recording
                ? `${t.smartVoiceRecording}${mode === 'audio' ? ` ${seconds}s` : ''}`
                : t.smartVoiceIdle}
          </p>
          {recording && mode === 'text' && voice.interim && (
            <p className="mt-1 text-sm text-slate-400">{voice.interim}</p>
          )}
          <p className="mt-1 text-xs text-slate-400">{t.smartVoiceExample}</p>
          {message && (
            <p
              className={
                'mt-2 rounded-lg px-3 py-2 text-sm ' +
                (message.tone === 'ok' ? 'bg-brand-50 text-brand-800' : 'bg-amber-50 text-amber-900')
              }
            >
              {message.text}
            </p>
          )}
          {heard && <p className="mt-1 text-xs text-slate-400">“{heard}”</p>}
        </div>
      </div>
    </div>
  );
}

function toDraft(item: SplitItem): SmartDraft & { known: boolean } {
  return {
    name: item.name,
    nameBn: item.nameBn,
    nameHi: item.nameHi,
    unit: item.unit,
    pricePaise: item.pricePaise,
    known: item.known,
  };
}

/** A recording, as 16 kHz mono 16-bit WAV in base64. */
async function toWavBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const AudioCtx: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const context = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(buffer);
  } finally {
    void context.close();
  }

  const length = Math.ceil(decoded.duration * SAMPLE_RATE);
  const offline = new OfflineAudioContext(1, Math.max(1, length), SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);

  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  let binary = '';
  const array = new Uint8Array(bytes);
  for (let i = 0; i < array.length; i += 0x8000) {
    binary += String.fromCharCode(...array.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
