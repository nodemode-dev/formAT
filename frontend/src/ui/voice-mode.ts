import type { Message } from '../state/app-state';
import { readPref, writePref } from './dom';

const PREF = 'format-voice-mode';

function spoken(m: Message): string {
  const text = (m.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n');
  return text
    .replace(/```[\s\S]*?```/g, ' (code is in the chat) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_>|]/g, '')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, 6000);
}

export class VoiceMode {
  on = readPref(PREF, '0') === '1';

  constructor(private listen: () => void) {}

  available(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  toggle(): boolean {
    this.on = !this.on;
    writePref(PREF, this.on ? '1' : '0');
    if (!this.on) window.speechSynthesis?.cancel();
    return this.on;
  }

  replied(m: Message): void {
    if (!this.on || !this.available() || m.role !== 'assistant' || m.meta?.status !== 'done') return;
    const text = spoken(m);
    if (!text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.onend = () => { if (this.on) this.listen(); };
    window.speechSynthesis.speak(u);
  }

  hush(): void {
    window.speechSynthesis?.cancel();
  }
}
