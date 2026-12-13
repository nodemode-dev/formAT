import { run } from '../engine-client/api';
import { el, q, setText } from './dom';

interface CiteStatus { paired: boolean; scope: string | null; address: string; running: boolean; pending: boolean; version?: string; library?: string; items?: number; refused?: string }

export class FormCitePane {
  readonly root: HTMLElement;
  private line: HTMLElement;
  private msg: HTMLElement;
  private pairBtn: HTMLButtonElement;
  private forgetBtn: HTMLButtonElement;
  private timer = 0;

  constructor() {
    this.root = el(`<div class="ft-formcite">
      <p class="ft-set-note">FormCite is the Form family's research library. Paired, Claude can search your references, cite them in any style, add papers by DOI, arXiv id, ISBN or PubMed id, and gather them into a project's collection. FormCite asks you before it gives FormAT a key, and you can take it back in FormCite's Connections.</p>
      <section class="ft-prefs-group ft-key-row">
        <div class="ft-key-head"><h3 class="ft-prefs-label">FormCite</h3><span class="ft-key-status ft-fc-line">checking</span></div>
        <div class="ft-key-form"><button type="button" class="ft-btn ft-btn-primary ft-fc-pair">Pair</button><button type="button" class="ft-btn ft-fc-forget" hidden>Unpair</button></div>
        <small class="ft-key-msg ft-fc-msg" aria-live="polite"></small>
      </section>
    </div>`);
    this.line = q(this.root, '.ft-fc-line');
    this.msg = q(this.root, '.ft-fc-msg');
    this.pairBtn = q<HTMLButtonElement>(this.root, '.ft-fc-pair');
    this.forgetBtn = q<HTMLButtonElement>(this.root, '.ft-fc-forget');
    this.pairBtn.addEventListener('click', () => void this.pair());
    this.forgetBtn.addEventListener('click', () => void run('formcite.forget').then(() => this.refresh()));
    void this.refresh();
  }

  async refresh(): Promise<void> {
    const s = await run<CiteStatus>('formcite.status').catch(() => null);
    if (!s) return;
    const text = s.paired ? `paired (${s.scope}) · ${s.running ? `${s.library ?? 'library'}, ${s.items ?? 0} items` : 'FormCite is not running'}` : s.running ? 'not paired' : `not running at ${s.address}`;
    setText(this.line, text);
    if (this.forgetBtn.hidden === s.paired) this.forgetBtn.hidden = !s.paired;
    setText(this.pairBtn, s.paired ? 'Pair again' : 'Pair');
    if (s.refused) setText(this.msg, s.refused);
  }

  private async pair(): Promise<void> {
    try {
      const got = await run<{ say: string }>('formcite.pair', { scope: 'write' });
      setText(this.msg, got.say);
      window.clearInterval(this.timer);
      let tries = 0;
      this.timer = window.setInterval(() => {
        tries += 1;
        void run<{ status: string }>('formcite.poll').then((p) => {
          if (p.status === 'paired' || p.status === 'denied' || p.status === 'expired' || tries > 300) {
            window.clearInterval(this.timer);
            setText(this.msg, p.status === 'paired' ? 'Paired with FormCite.' : p.status === 'denied' ? 'FormCite said no.' : 'The request ran out; pair again.');
            void this.refresh();
          }
        }).catch(() => undefined);
      }, 3000);
    } catch (err) {
      setText(this.msg, err instanceof Error ? err.message : String(err));
    }
  }
}
