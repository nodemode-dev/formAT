import type { EngineEvent } from '../engine-client/events';
import type { AppState, ContentBlock, Message } from '../state/app-state';
import { RESULT_TYPES } from '../ui/tool-cards';
import { clamp, type Air } from './scene';

interface Job { live: Set<string>; held: number; waited: number }

const LONG = 60;
const RISE = 2;
const HOLD = 8;
const FALL = 5;
const OVER = new Set(['done', 'error', 'denied']);

export const air: Air = { wind: 0, clear: 0 };

let aim = 0;
let up = 0;
let left = 0;
let seen = false;

export function watch(on: boolean): void { seen = on; }

export function breathe(dt: number): void {
  air.wind += (aim - air.wind) * Math.min(1, dt * 0.6);
  if (Math.abs(aim - air.wind) < 0.002) air.wind = aim;
  left = Math.max(0, left - dt);
  up = clamp(up + (left > 0 ? dt / RISE : -dt / FALL), 0, 1);
  air.clear = up * up * (3 - 2 * up);
}

export function rest(): void { up = left = air.clear = air.wind = 0; }

function clearUp(): void {
  if (seen && !document.hidden) left = Math.max(left, HOLD + (1 - up) * RISE);
}

const now = (): number => Date.now() / 1000;

export class Mood {
  private readonly jobs = new Map<string, Job>();

  constructor(private readonly state: AppState) {
    state.on('running', () => this.count());
    state.on('conversations', () => this.count());
    state.on('active', () => this.read());
  }

  heard(e: EngineEvent): void {
    if (e.type === 'message.completed') { this.ended(e.message as Message); return; }
    const id = e.conversationId as string;
    if (e.type === 'message.block') {
      const b = e.block as ContentBlock;
      if (e.parent) this.job(id).live.add(e.parent as string);
      else if (b.name === 'spawn_agent' && b.id) this.job(id).live.add(b.id);
      else if (b.tool_use_id && RESULT_TYPES.has(b.type)) this.job(id).live.delete(b.tool_use_id);
      else return;
    } else if (e.type === 'message.tool' && OVER.has(e.status as string)) this.job(id).live.delete(e.toolUseId as string);
    else return;
    this.count();
  }

  private job(id: string): Job {
    let job = this.jobs.get(id);
    if (!job) this.jobs.set(id, job = { live: new Set(), held: 0, waited: 0 });
    return job;
  }

  private read(): void {
    const m = this.state.messages[this.state.messages.length - 1];
    if (m?.meta?.status !== 'streaming') return;
    const job = this.job(m.conversation_id), back = new Set(m.content.filter((b) => RESULT_TYPES.has(b.type)).map((b) => b.tool_use_id));
    const asked = m.content.flatMap((b) => (b.name === 'spawn_agent' && b.id ? [b.id] : []));
    for (const id of [...asked, ...Object.keys(m.meta.agents ?? {})]) if (!back.has(id) && !OVER.has(m.meta.tools?.[id]?.status ?? '')) job.live.add(id);
    this.count();
  }

  private count(): void {
    const { running, waiting } = this.state;
    let n = 0;
    for (const id of running) {
      const job = this.job(id), held = waiting.get(id)?.size ?? 0;
      if (held && !job.held) job.held = now();
      else if (!held && job.held) { job.waited += now() - job.held; job.held = 0; }
      n += Math.max(0, Math.max(1, job.live.size) - held);
    }
    for (const id of this.jobs.keys()) if (!running.has(id)) this.jobs.delete(id);
    aim = n ? clamp(0.06 + 0.235 * (n - 1), 0, 1) : 0;
  }

  private ended(m: Message): void {
    const job = this.jobs.get(m.conversation_id), waited = job ? job.waited + (job.held ? now() - job.held : 0) : 0;
    this.jobs.delete(m.conversation_id);
    if (m.role === 'assistant' && m.meta?.status === 'done' && !m.meta.error && now() - m.created - waited >= LONG) clearUp();
  }
}
