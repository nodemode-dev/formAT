import { keyHeaders } from '../engine-client/window-key';

interface DictationHooks {
  state(on: boolean, label: string): void;
  text(t: string): void;
  error(msg: string): void;
}

interface SpeechResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<SpeechResultLike> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => SpeechRecognitionLike;

function nativeRecognition(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export class Dictation {
  private live = false;
  private rec: SpeechRecognitionLike | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;

  private known: { at: number; order: string[] } | null = null;

  constructor(private language: () => string, private hooks: DictationHooks, private engine: () => string = () => 'auto') {}

  private async engines(): Promise<string[]> {
    if (this.known && performance.now() - this.known.at < 15_000) return this.known.order;
    try {
      const body = await (await fetch('/api/voice')).json();
      this.known = { at: performance.now(), order: (body.engines?.order as string[] | undefined) ?? [] };
    } catch {
      this.known = { at: performance.now(), order: [] };
    }
    return this.known.order;
  }

  toggle(): void {
    if (this.live) this.stop();
    else void this.start();
  }

  private set(on: boolean, label: string): void {
    this.live = on;
    this.hooks.state(on, label);
  }

  async start(): Promise<void> {
    if (this.live) return;
    const Native = nativeRecognition();
    const pref = this.engine() || 'auto';
    const browser = pref === 'browser' || (pref === 'auto' && (await this.engines()).length === 0);
    if (Native && browser) {
      const rec = new Native();
      rec.lang = this.language() || 'en-US';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) this.hooks.text(r[0].transcript.trim());
        }
      };
      rec.onerror = (e) => {
        if (e.error !== 'no-speech' && e.error !== 'aborted') this.hooks.error(`Dictation stopped: ${e.error}`);
      };
      rec.onend = () => this.set(false, 'Dictation');
      this.rec = rec;
      rec.start();
      this.set(true, 'Listening (browser speech recognition); click to stop');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.hooks.error('This browser cannot record audio');
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.hooks.error('Microphone permission was refused');
      return;
    }
    this.chunks = [];
    const recorder = new MediaRecorder(this.stream);
    recorder.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    recorder.onstop = () => void this.transcribe(recorder.mimeType || 'audio/webm');
    this.recorder = recorder;
    recorder.start();
    const order = this.known?.order ?? [];
    const first = pref !== 'auto' && pref !== 'browser' ? pref : order[0];
    this.set(true, `Recording; click to stop and transcribe${first ? ` with ${first === 'scribe' ? 'Scribe v2' : first === 'local' ? 'local Whisper' : 'OpenAI'}` : ''}`);
  }

  private stop(): void {
    if (this.rec) {
      this.rec.stop();
      this.rec = null;
      return;
    }
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.set(false, 'Transcribing');
  }

  private async transcribe(mime: string): Promise<void> {
    const blob = new Blob(this.chunks, { type: mime });
    this.chunks = [];
    this.recorder = null;
    if (!blob.size) {
      this.set(false, 'Dictation');
      return;
    }
    const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
    const form = new FormData();
    form.append('audio', blob, `speech.${ext}`);
    form.append('language', this.language() || 'en-US');
    const pref = this.engine();
    if (pref === 'scribe' || pref === 'local' || pref === 'openai') form.append('engine', pref);
    try {
      const res = await fetch('/api/voice/transcribe', { method: 'POST', body: form, headers: keyHeaders() });
      const body = await res.json();
      if (!res.ok || !body.ok) throw new Error(body.error || `transcription failed (${res.status})`);
      if (body.text) this.hooks.text(String(body.text));
    } catch (e) {
      this.hooks.error(e instanceof Error ? e.message : String(e));
    } finally {
      this.set(false, 'Dictation');
    }
  }
}
