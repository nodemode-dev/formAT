const MENU_SHARE = 0.75;
export const MENU_PAD = 4;

export const menuCap = (top: number): number => Math.max(0, Math.min(Math.floor(window.innerHeight * MENU_SHARE), Math.floor(window.innerHeight - top - MENU_PAD)));

export const barFloor = (): number => { const r = document.querySelector('.ft-menubar')?.getBoundingClientRect(); return r && r.height > 0 ? r.bottom + MENU_PAD : MENU_PAD; };

export const MENU_BODY = '<div class="ft-menu-list" role="none"></div><div class="ft-menu-more" aria-hidden="true"><svg viewBox="0 0 12 8"><path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';

const setClass = (node: HTMLElement, name: string, on: boolean): void => { if (node.classList.contains(name) !== on) node.classList.toggle(name, on); };

export function showMore(card: HTMLElement, list: HTMLElement, instant = false): void {
  const more = !card.hidden && list.scrollHeight - list.clientHeight - list.scrollTop > 1;
  if (instant) setClass(card, 'no-fade', true);
  setClass(card, 'has-more', more);
  if (instant) { void getComputedStyle(card.lastElementChild ?? card).opacity; setClass(card, 'no-fade', false); }
}
