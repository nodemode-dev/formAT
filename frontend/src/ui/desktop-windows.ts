type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function invoke(): Invoke | null {
  const internals = (window as unknown as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__;
  return typeof internals?.invoke === 'function' ? internals.invoke.bind(internals) : null;
}

export const inDesktop = (): boolean => invoke() !== null;

export function openChatWindow(id: string, title: string): void {
  const call = invoke();
  const web = () => { window.open(`${location.origin}/#open=${encodeURIComponent(id)}`, '_blank', 'noopener'); };
  if (!call) { web(); return; }
  void call('open_chat_window', { conversation: id, title: title || 'FormAT' }).catch(web);
}

export function openAppWindow(id: string, title: string): void {
  const call = invoke();
  const web = () => { window.open(`${location.origin}/api/artifacts/${encodeURIComponent(id)}/v/0?app=1`, '_blank', 'noopener'); };
  if (!call) { web(); return; }
  void call('open_app_window', { artifact: id, title: title || 'FormAT app' }).catch(web);
}
