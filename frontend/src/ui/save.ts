import { run } from '../engine-client/api';
import { androidDownload, hasAndroidBridge } from './android';
import { el, q, setText } from './dom';
import { ui } from './icons-ft';

let desktop = false;
let toastTimer = 0;
let toast: HTMLElement | null = null;

export function setDesktop(on: boolean): void {
  if (desktop === on) return;
  desktop = on;
  if (on) document.documentElement.dataset.ftDesktop = '1';
  else delete document.documentElement.dataset.ftDesktop;
}

export function notify(text: string): void {
  const host = document.getElementById('toast-root');
  if (!host) return;
  if (!toast) {
    toast = el('<div class="ft-toast" role="status" aria-live="polite"></div>');
    host.appendChild(toast);
  }
  setText(toast, text);
  toast.classList.add('is-on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast?.classList.remove('is-on'), 4000);
}

export function notice(text: string, label: string, act: () => void): void {
  const host = document.getElementById('toast-root');
  if (!host) return;
  const box = el(`<div class="ft-toast ft-toast-act" role="status" aria-live="polite"><span class="ft-toast-text"></span><button type="button" class="ft-btn ft-toast-btn"></button><button type="button" class="ft-icon-btn ft-toast-x" aria-label="Dismiss">${ui('close', 12)}</button></div>`);
  setText(q(box, '.ft-toast-text'), text);
  setText(q(box, '.ft-toast-btn'), label);
  const hide = (): void => {
    box.classList.remove('is-on');
    window.setTimeout(() => box.remove(), 200);
  };
  q(box, '.ft-toast-btn').addEventListener('click', () => { act(); hide(); });
  q(box, '.ft-toast-x').addEventListener('click', hide);
  host.appendChild(box);
  requestAnimationFrame(() => box.classList.add('is-on'));
}

function isDownload(a: HTMLAnchorElement): boolean {
  if (!a.href) return false;
  let url: URL;
  try { url = new URL(a.href, location.href); } catch { return false; }
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return false;
  return a.hasAttribute('download') || url.searchParams.get('download') === '1' || /\/export\/[^/]+$/.test(url.pathname);
}

export function save(href: string): void {
  if (hasAndroidBridge()) {
    void androidDownload(href).then((name) => { if (name) notify(`Saved ${name}`); });
    return;
  }
  if (!desktop) {
    const link = document.createElement('a');
    link.href = href;
    link.download = '';
    link.click();
    return;
  }
  const url = new URL(href, location.href);
  notify('Saving to Downloads');
  void run<{ name: string; folder: string }>('files.save_download', { url: url.pathname + url.search })
    .then((r) => notify(`Saved ${r.name} to Downloads`))
    .catch((err) => notify(err instanceof Error ? err.message : String(err)));
}

export function interceptDownloads(): void {
  document.addEventListener('click', (e) => {
    if ((!desktop && !hasAndroidBridge()) || e.defaultPrevented || e.button !== 0) return;
    const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.getAttribute('aria-disabled') === 'true' || a.hasAttribute('data-own-click') || !isDownload(a)) return;
    e.preventDefault();
    save(a.href);
  }, true);
}
