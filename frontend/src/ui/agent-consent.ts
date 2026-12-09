import { windowHeaders } from '../engine-client/window-key';
import { el, q, setText } from './dom';

export interface ConsentRequest {
  id: string;
  agent: string;
  channel: string;
  command: string;
  tool: string;
  args: string;
  offers: string[];
  expires: number;
}

const SETTLE_MS = 500;
const LABELS: Record<string, string> ={ deny: 'Deny', once: 'Allow once', always: 'Always allow this tool' };

export class AgentConsent {
  private queue: ConsentRequest[] = [];
  private sheet: HTMLElement | null = null;
  private shownAt = 0;

  async refresh(): Promise<void> {
    try {
      const res = await fetch('/api/agents/consent', { headers: await windowHeaders() });
      if (!res.ok) return;
      const body = await res.json() as { requests?: ConsentRequest[] };
      this.queue = (body.requests ?? []).filter((r) => r.expires > Date.now());
      this.show();
    } catch { return; }
  }

  asked(request: ConsentRequest): void {
    if (this.queue.some((r) => r.id === request.id)) return;
    this.queue = [...this.queue, request];
    this.show();
  }

  done(id: string): void {
    this.queue = this.queue.filter((r) => r.id !== id);
    this.show();
  }

  private build(): HTMLElement {
    const box = el(`<div class="ft-sheet-scrim" id="ft-consent" hidden><div class="ft-sheet ft-consent" role="alertdialog" aria-labelledby="ft-consent-h" aria-describedby="ft-consent-p">
      <h2 id="ft-consent-h">Allow this call from an outside agent?</h2>
      <p id="ft-consent-p" class="ft-set-note">An agent that calls itself <b class="ft-consent-who"></b> <span class="ft-consent-via"></span> wants to run <b class="ft-consent-tool"></b> in FormAT with:</p>
      <pre class="ft-consent-args"></pre>
      <div class="ft-set-actions ft-consent-actions"></div>
    </div></div>`);
    box.addEventListener('click', (ev) => {
      const v = (ev.target as HTMLElement).closest<HTMLElement>('[data-v]')?.dataset.v;
      const current = this.queue[0];
      if (v && current && performance.now() - this.shownAt >= SETTLE_MS) void this.answer(current.id, v);
    });
    document.addEventListener('keydown', (ev) => {
      const current = this.queue[0];
      if (ev.key === 'Escape' && !box.hidden && current) void this.answer(current.id, 'deny');
    });
    (document.getElementById('overlay-root') as HTMLElement).appendChild(box);
    return box;
  }

  private show(): void {
    this.queue = this.queue.filter((r) => r.expires > Date.now());
    const current = this.queue[0];
    if (!current) {
      if (this.sheet) this.sheet.hidden = true;
      return;
    }
    const sheet = this.sheet ?? (this.sheet = this.build());
    if (sheet.dataset.request !== current.id) {
      sheet.dataset.request = current.id;
      this.shownAt = performance.now();
    }
    setText(q(sheet, '.ft-consent-who'), current.agent);
    setText(q(sheet, '.ft-consent-via'), current.channel === 'http' ? '(through the MCP server)' : current.channel === 'stdio' ? '(through ./format mcp)' : '(from the command line)');
    setText(q(sheet, '.ft-consent-tool'), `${current.tool} (${current.command})`);
    setText(q(sheet, '.ft-consent-args'), current.args);
    const actions = q(sheet, '.ft-consent-actions');
    actions.replaceChildren(...current.offers.filter((o) => Object.hasOwn(LABELS, o)).map((o) => el(`<button type="button" class="ft-btn${o === 'once' ? ' ft-btn-primary' : ''}" data-v="${o}"></button>`)));
    actions.querySelectorAll<HTMLElement>('[data-v]').forEach((b) => setText(b, LABELS[b.dataset.v ?? ''] ?? b.dataset.v ?? ''));
    if (sheet.hidden) sheet.hidden = false;
    q<HTMLElement>(sheet, '[data-v="deny"]').focus();
  }

  private async answer(id: string, reply: string): Promise<void> {
    this.done(id);
    try {
      await fetch(`/api/agents/consent/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await windowHeaders()) },
        body: JSON.stringify({ answer: reply }),
      });
    } catch { return; }
  }
}
