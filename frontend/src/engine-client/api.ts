import { windowHeaders } from './window-key';

export interface CommandReply<T> {
  ok: boolean;
  command: string;
  result?: T;
  error?: string;
  data?: Record<string, unknown>;
}

export const NOT_ANSWERING = "FormAT's engine is not answering. Try again in a moment.";

export class EngineError extends Error {
  constructor(message: string, readonly command: string, readonly status: number, readonly data?: Record<string, unknown>) {
    super(message);
  }
}

export async function health(): Promise<{ ok: boolean; name: string; version: string }> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new EngineError(`engine answered ${res.status}`, 'health', res.status);
  return res.json();
}

export async function notices(): Promise<string> {
  const res = await fetch('/api/notices');
  if (!res.ok) throw new EngineError(`engine answered ${res.status}`, 'notices', res.status);
  return res.text();
}

export async function run<T>(id: string, params: Record<string, unknown> = {}): Promise<T> {
  const own = await windowHeaders();
  const res = await fetch(`/api/commands/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...own },
    body: JSON.stringify(params),
  }).catch(() => {
    throw new EngineError(NOT_ANSWERING, id, 0);
  });
  let body: CommandReply<T>;
  try {
    body = await res.json();
  } catch {
    throw new EngineError(`engine answered ${res.status} without JSON`, id, res.status);
  }
  if (!res.ok || !body.ok) throw new EngineError(body.error || `engine answered ${res.status}`, id, res.status, body.data);
  return body.result as T;
}
