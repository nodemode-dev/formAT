import { notice } from './save';

export interface EntryStatus { outcome: string; appimage: boolean; enabled: boolean; path: string }

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function invoke(): Invoke | null {
  const internals = (window as unknown as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__;
  return typeof internals?.invoke === 'function' ? internals.invoke : null;
}

export async function entryStatus(): Promise<EntryStatus | null> {
  const call = invoke();
  if (!call) return null;
  return (await call('desktop_entry_status').catch(() => null)) as EntryStatus | null;
}

export async function setEntry(on: boolean): Promise<boolean> {
  const call = invoke();
  if (!call) return false;
  return call('desktop_entry_set', { on }).then(() => true, () => false);
}

export async function announceEntry(onChange: (on: boolean) => void): Promise<EntryStatus | null> {
  const found = await entryStatus();
  if (found?.outcome === 'added') {
    notice('FormAT was added to your applications menu. You can remove it now or turn this off at any time in Settings.', 'Remove', () => {
      void setEntry(false).then((done) => { if (done) onChange(false); });
    });
  }
  return found;
}
