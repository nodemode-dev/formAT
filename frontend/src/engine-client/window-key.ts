const HEADER = 'X-Format-Window-Key';
const STORE = 'format-window-key';
const CLAIM_STORE = 'format-window-claim';

let key = '';
let settle: () => void = () => undefined;
const settled = new Promise<void>((resolve) => { settle = resolve; });

function remembered(): string {
  try { return sessionStorage.getItem(STORE) ?? ''; } catch { return ''; }
}

function remember(value: string): void {
  try { sessionStorage.setItem(STORE, value); } catch { return; }
}

function claimCode(): string {
  const found = /(?:^#|&)claim=([0-9a-f]{16,128})(?:&|$)/.exec(location.hash);
  if (found) {
    history.replaceState(history.state, '', location.pathname + location.search);
    try { sessionStorage.setItem(CLAIM_STORE, found[1]); } catch { return found[1]; }
    return found[1];
  }
  try { return sessionStorage.getItem(CLAIM_STORE) ?? ''; } catch { return ''; }
}

export async function loadWindowKey(): Promise<void> {
  try { await claim(); } finally { settle(); }
}

async function claim(): Promise<void> {
  const holder = window as unknown as { __FORMAT_WINDOW_KEY?: unknown };
  const given = holder.__FORMAT_WINDOW_KEY;
  delete holder.__FORMAT_WINDOW_KEY;
  const code = claimCode();
  if (typeof given === 'string' && given) { key = given; return; }
  key = remembered();
  if (key && await ticket().catch(() => '')) return;
  key = '';
  if (!code) return;
  try {
    const res = await fetch('/api/window/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    const body = res.ok ? await res.json() as { key?: unknown } : {};
    if (typeof body.key === 'string' && body.key) { key = body.key; remember(key); return; }
  } catch { key = ''; }
  key = remembered();
}

export const keyHeaders = (): Record<string, string> => (key ? { [HEADER]: key } : {});

export async function windowHeaders(): Promise<Record<string, string>> {
  await settled;
  return keyHeaders();
}

export async function socketTicket(): Promise<string> {
  await settled;
  return ticket();
}

async function ticket(): Promise<string> {
  const res = await fetch('/api/window/ticket', { method: 'POST', headers: keyHeaders() });
  if (!res.ok) return '';
  const body = await res.json() as { ticket?: unknown };
  return typeof body.ticket === 'string' ? body.ticket : '';
}
