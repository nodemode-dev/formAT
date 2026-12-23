import type { ContentBlock, Message } from '../state/app-state';
import { el, q, setText } from './dom';
import { ThreeDots, type Figure } from './three-dots';
import { connectorParts, RESULT_TYPES, TOOL_TYPES } from './tool-cards';

const OVER = new Set(['done', 'error', 'denied']);
const CUT = new Set(['max_tokens', 'model_context_window_exceeded', 'refusal', 'stopped_by_person']);
const SEARCHES = new Set(['web_search', 'grep', 'glob', 'search_chats', 'project_search', 'cite_search']);
const READS = new Set(['read', 'web_fetch', 'skill']);
const STEPS = new Set<Figure>(['search', 'read', 'work', 'agents']);
const DWELL = 900, LULL = 260;

const file = (v: unknown): string => String(v ?? '').split(/[\\/]/).pop() ?? '';
const site = (v: unknown): string => { try { return new URL(String(v)).host; } catch { return ''; } };
const named = (verb: string, thing: string, plain: string): string => (thing ? `${verb} ${thing}` : plain);
const looks = (b: ContentBlock): boolean => b.name === 'memory' && (b.input?.command ?? 'view') === 'view';
const moving = (b: ContentBlock): Figure => (SEARCHES.has(b.name ?? '') ? 'search' : READS.has(b.name ?? '') || looks(b) ? 'read' : 'work');

function doing(b: ContentBlock): string {
  const i = b.input ?? {}, name = b.name ?? '';
  switch (name) {
    case 'bash': return 'Running a command';
    case 'write': return named('Writing', file(i.path), 'Writing a file');
    case 'edit': return named('Editing', file(i.path), 'Editing a file');
    case 'read': return named('Reading', file(i.path), 'Reading a file');
    case 'glob': return 'Listing files';
    case 'grep': return 'Searching files';
    case 'web_search': return 'Searching the web';
    case 'web_fetch': return named('Reading', site(i.url), 'Reading a page');
    case 'browser': return 'Using the browser';
    case 'search_chats': return 'Searching your chats';
    case 'project_search': return 'Searching the project';
    case 'cite_search': return 'Searching your library';
    case 'memory': return looks(b) ? 'Checking memory' : 'Updating memory';
    case 'skill': return named('Reading the skill', String(i.name ?? ''), 'Reading a skill');
    case 'spawn_agent': return 'Running a sub-agent';
    case 'task_list': return 'Updating the plan';
    case 'publish_artifact': return 'Building a page';
    case 'write_document': return 'Writing a document';
    case 'send_file': return named('Preparing', file(i.path), 'Preparing a file');
    default: return `Using ${(connectorParts(name)?.tool ?? name).replace(/_/g, ' ') || 'a tool'}`;
  }
}

export function endedWell(m: Message): boolean {
  return m.meta?.status === 'done' && !m.meta.error && !CUT.has(m.meta.stopReason ?? '');
}

export function activity(m: Message): { figure: Figure; label: string; crew?: string[] } {
  const states = m.meta?.tools ?? {}, results = new Set(m.content.filter((b) => RESULT_TYPES.has(b.type)).map((b) => b.tool_use_id));
  const open = m.content.filter((b) => TOOL_TYPES.has(b.type) && b.id && !results.has(b.id) && !OVER.has(states[b.id]?.status ?? ''));
  const now = Object.values(states).map((s) => s.status);
  if (now.includes('asking')) return { figure: 'wait', label: 'Waiting for your answer' };
  if (now.includes('waiting')) return { figure: 'wait', label: 'Waiting for your approval' };
  if (open.length) {
    const running = (b: ContentBlock): boolean => states[b.id ?? '']?.status === 'running', lead = open.find(running) ?? open[open.length - 1];
    if (lead.name !== 'spawn_agent') return { figure: moving(lead), label: open.length > 1 ? `${doing(lead)} and ${open.length - 1} more` : doing(lead) };
    const agents = open.filter((b) => b.name === 'spawn_agent'), known = agents.filter((b) => running(b) || !!m.meta.agents?.[b.id ?? '']);
    const crew = (known.length ? known : agents.slice(0, 1)).map((b) => b.id ?? ''), rest = open.length - crew.length;
    return { figure: 'agents', crew, label: `${crew.length > 1 ? `Running ${crew.length} sub-agents` : doing(lead)}${rest ? `, ${rest} more to come` : ''}` };
  }
  const last = m.content[m.content.length - 1];
  return last?.type === 'text' && last.text ? { figure: 'write', label: 'Writing' } : { figure: 'think', label: 'Thinking' };
}

function span(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds)), min = Math.floor(s / 60);
  if (s < 2) return '';
  return min < 1 ? `${s}s` : min < 60 ? `${min}m ${s % 60}s` : `${Math.floor(min / 60)}h ${min % 60}m`;
}

export class WorkingLine {
  readonly root = el('<div class="ft-working" aria-live="off" hidden><span class="ft-working-text"></span></div>');
  private readonly dots = new ThreeDots();
  private readonly text = q(this.root, '.ft-working-text');
  private label = '';
  private figure: Figure | null = null;
  private from = 0;
  private due = 0;
  private later = 0;
  private ending = false;
  private timer = 0;
  private since = 0;
  private y = -1;
  private readonly sizes = new ResizeObserver(() => this.place());

  constructor(private readonly above: HTMLElement) {
    this.root.prepend(this.dots.root);
    above.after(this.root);
  }

  show(m: Message): void {
    if (this.ending) this.hide();
    const now = activity(m), at = performance.now();
    window.clearTimeout(this.later);
    if (now.figure === 'think' && this.figure && STEPS.has(this.figure)) {
      this.due ||= Math.max(this.from + DWELL, at + LULL);
      if (at < this.due) { this.later = window.setTimeout(() => this.show(m), this.due - at); return; }
    }
    this.due = 0;
    if (now.figure !== this.figure) this.from = at;
    this.figure = now.figure;
    this.since = m.created;
    this.label = now.label;
    this.tick();
    if (this.root.hidden) this.root.hidden = false;
    this.dots.play(now.figure, now.crew);
    if (this.timer) return;
    this.sizes.observe(this.above);
    this.timer = window.setInterval(() => { if (this.root.isConnected) this.tick(); else this.hide(); }, 1000);
  }

  finish(well: boolean, beside: HTMLElement): void {
    const host = this.root.parentElement;
    if (this.root.hidden || this.ending || !host) return;
    this.quiet();
    this.ending = true;
    host.classList.add('is-settling');
    this.place();
    const x = beside.offsetLeft + beside.offsetWidth + 6 - this.root.offsetLeft, y = beside.offsetTop + beside.offsetHeight / 2 - this.root.offsetTop - this.y - this.root.offsetHeight / 2;
    this.dots.finish(well && x + this.dots.root.offsetWidth <= this.root.offsetWidth, [x, y], 0, () => this.hide());
  }

  hide(): void {
    this.quiet();
    this.ending = false;
    this.figure = null;
    this.due = 0;
    this.sizes.disconnect();
    this.dots.stop();
    if (!this.root.hidden) this.root.hidden = true;
    this.root.parentElement?.classList.remove('is-settling');
  }

  private quiet(): void {
    window.clearInterval(this.timer);
    window.clearTimeout(this.later);
    this.timer = 0;
  }

  private place(): void {
    const y = this.above.offsetTop + this.above.offsetHeight;
    if (y === this.y) return;
    this.y = y;
    this.root.style.transform = `translateY(${y}px)`;
  }

  private tick(): void { setText(this.text, [this.label, span(Date.now() / 1000 - this.since)].filter(Boolean).join(' · ')); }
}
