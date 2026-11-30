import { EngineError, run } from '../engine-client/api';
import { el, q, setText } from './dom';

let sheet: HTMLElement | null = null;
let settle: ((ok: boolean) => void) | null = null;

function finish(ok: boolean): void {
  if (!sheet || sheet.hidden) return;
  sheet.hidden = true;
  const done = settle;
  settle = null;
  done?.(ok);
}

export function confirmSheet(title: string, note: string, action: string): Promise<boolean> {
  if (!sheet) {
    const box = el(`<div class="ft-sheet-scrim" id="ft-confirm" hidden><div class="ft-sheet ft-consent" role="alertdialog" aria-labelledby="ft-confirm-h" aria-describedby="ft-confirm-p">
      <h2 id="ft-confirm-h"></h2>
      <p id="ft-confirm-p" class="ft-set-note"></p>
      <div class="ft-set-actions"><button type="button" class="ft-btn ft-btn-primary" data-v="yes"></button><button type="button" class="ft-btn" data-v="no">Cancel</button></div>
    </div></div>`);
    box.addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest<HTMLElement>('[data-v]')?.dataset.v;
      if (v) finish(v === 'yes');
    });
    box.addEventListener('pointerdown', (e) => { if (e.target === box) finish(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); });
    (document.getElementById('overlay-root') as HTMLElement).appendChild(box);
    sheet = box;
  }
  finish(false);
  setText(q(sheet, 'h2'), title);
  setText(q(sheet, '.ft-set-note'), note);
  setText(q(sheet, '[data-v="yes"]'), action);
  sheet.hidden = false;
  q<HTMLElement>(sheet, '[data-v="no"]').focus();
  return new Promise((resolve) => { settle = resolve; });
}

export type ClashChoice = 'overwrite' | 'keep' | 'cancel';

let clashSheet: HTMLElement | null = null;
let clashSettle: ((v: ClashChoice) => void) | null = null;

function clashFinish(v: ClashChoice): void {
  if (!clashSheet || clashSheet.hidden) return;
  clashSheet.hidden = true;
  const done = clashSettle;
  clashSettle = null;
  done?.(v);
}

export function askSkillClash(name: string, suggested: string): Promise<ClashChoice> {
  if (!clashSheet) {
    const box = el(`<div class="ft-sheet-scrim" id="ft-skill-clash" hidden><div class="ft-sheet ft-consent" role="alertdialog" aria-labelledby="ft-skill-clash-h" aria-describedby="ft-skill-clash-p">
      <h2 id="ft-skill-clash-h">You already have a skill with this name</h2>
      <p id="ft-skill-clash-p" class="ft-set-note"></p>
      <div class="ft-set-actions"><button type="button" class="ft-btn ft-btn-primary" data-c="overwrite">Overwrite</button><button type="button" class="ft-btn" data-c="keep"></button><button type="button" class="ft-btn" data-c="cancel">Cancel</button></div>
    </div></div>`);
    box.addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest<HTMLElement>('[data-c]')?.dataset.c as ClashChoice | undefined;
      if (v) clashFinish(v);
    });
    box.addEventListener('pointerdown', (e) => { if (e.target === box) clashFinish('cancel'); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') clashFinish('cancel'); });
    (document.getElementById('overlay-root') as HTMLElement).appendChild(box);
    clashSheet = box;
  }
  clashFinish('cancel');
  setText(q(clashSheet, '.ft-set-note'), `A skill named "${name}" is already installed. Overwrite replaces it with this one and cannot be undone; Keep both adds this one as "${suggested}".`);
  setText(q(clashSheet, '[data-c="keep"]'), `Keep both as ${suggested}`);
  clashSheet.hidden = false;
  q<HTMLElement>(clashSheet, '[data-c="cancel"]').focus();
  return new Promise((resolve) => { clashSettle = resolve; });
}

export async function withSkillClash<T>(call: (extra: Record<string, unknown>) => Promise<T>): Promise<T | null> {
  try {
    return await call({});
  } catch (err) {
    const clash = err instanceof EngineError && err.status === 409 ? (err.data?.clash as { name?: string; suggested?: string } | undefined) : undefined;
    if (!clash?.name || !clash.suggested) throw err;
    const choice = await askSkillClash(clash.name, clash.suggested);
    if (choice === 'cancel') return null;
    return call(choice === 'overwrite' ? { overwrite: true } : { name: clash.suggested });
  }
}

export function askDeleteProject(name: string): Promise<boolean> {
  return confirmSheet('Delete this project?', `"${name}" is deleted with its instructions, its list of files and its memory. Its chats are kept and move out of the project. This cannot be undone.`, 'Delete');
}

export function askDeleteSchedule(name: string): Promise<boolean> {
  return confirmSheet('Delete this scheduled task?', `"${name}" stops running and is deleted with its run history. The chats its earlier runs made are kept. This cannot be undone.`, 'Delete');
}

export function askDeleteArtifact(title: string): Promise<boolean> {
  return confirmSheet('Delete this artifact?', `"${title}" is deleted with all of its versions. The chat that made it is kept. This cannot be undone.`, 'Delete');
}

export async function deleteChat(chat: { id: string; title: string; demo?: string | null }): Promise<void> {
  const note = `"${chat.title}" is deleted with its messages, artifacts and files. This cannot be undone.${chat.demo ? ' A demo can be brought back from Help, Demos.' : ''}`;
  if (await confirmSheet('Delete this chat?', note, 'Delete')) await run('conversation.delete', { id: chat.id }).catch(() => undefined);
}
