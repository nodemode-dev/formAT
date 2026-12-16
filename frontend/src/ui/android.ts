import { onAndroid } from './platform';

interface Bridge {
  download(token: string, url: string): void;
  termuxState(): string;
  termuxAllow(token: string): void;
  termuxProbe(token: string): void;
  termuxRun(token: string, id: string): void;
}

export interface TermuxAgent { id: string; program: string; label: string }
export interface TermuxState { installed: boolean; permitted: boolean; answered?: boolean; agents?: TermuxAgent[]; steps: string[]; note?: string }

const waiting = new Map<string, (label: string) => void>();
let seq = 0;

function bridge(): Bridge | null {
  return onAndroid() ? (window as unknown as { FormatAndroid?: Bridge }).FormatAndroid ?? null : null;
}

(window as unknown as { __formatAndroidDone?: (token: string, label: string) => void }).__formatAndroidDone = (token, label) => {
  const done = waiting.get(token);
  waiting.delete(token);
  done?.(label);
};

function ask(call: (b: Bridge, token: string) => void): Promise<string> {
  const b = bridge();
  if (!b) return Promise.resolve('');
  const token = `t${++seq}`;
  return new Promise((resolve) => {
    waiting.set(token, resolve);
    call(b, token);
  });
}

export const hasAndroidBridge = (): boolean => bridge() !== null;

export function androidDownload(url: string): Promise<string> {
  return ask((b, t) => b.download(t, new URL(url, location.href).href));
}

export function termuxState(): TermuxState | null {
  const b = bridge();
  if (!b) return null;
  try { return JSON.parse(b.termuxState()) as TermuxState; } catch { return null; }
}

export const termuxAllow = (): Promise<boolean> => ask((b, t) => b.termuxAllow(t)).then((said) => said === 'yes');

export async function termuxProbe(): Promise<TermuxState | null> {
  const said = await ask((b, t) => b.termuxProbe(t));
  try { return said ? JSON.parse(said) as TermuxState : null; } catch { return null; }
}

export const termuxRun = (id: string): Promise<boolean> => ask((b, t) => b.termuxRun(t, id)).then((said) => said === 'ok');

export function takeSharedFiles(add: (files: File[]) => void): void {
  if (!onAndroid()) return;
  (window as unknown as { __formatOpenFiles?: (list: Array<{ name: string; mime: string; data: string }>) => void }).__formatOpenFiles = (list) => {
    const files = list.map((f) => {
      const raw = atob(f.data);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      return new File([bytes], f.name, { type: f.mime });
    });
    if (files.length) add(files);
  };
}
