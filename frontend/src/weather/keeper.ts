import { autoNow, onSky, readChoice, tellSky } from './choice';
import { askFresh, askLocal, forgetLocal, localDue, localNow } from './local';

const STEP = 20 * 60_000;

let timer = 0;
let told = '';

function check(): void {
  window.clearTimeout(timer);
  const choice = readChoice();
  if (document.hidden || (choice !== 'auto' && choice !== 'local')) return;
  if (choice === 'local') {
    if (Date.now() >= localDue()) { void askLocal().then(tellSky); return; }
    if (localDue() !== Infinity) timer = window.setTimeout(check, Math.min(STEP, localDue() - Date.now()));
    return;
  }
  const { weather, why, until } = autoNow(), pick = `${weather} ${why}`;
  timer = window.setTimeout(check, Math.min(STEP, until - Date.now() + 1000));
  if (told && told !== pick) { told = pick; tellSky(); return; }
  told = pick;
}

export function keepSky(): void {
  onSky(check);
  document.addEventListener('visibilitychange', check);
  check();
}

export async function askAgain(): Promise<void> {
  if (readChoice() !== 'local') { forgetLocal(); return; }
  await askFresh();
  tellSky();
}

export async function placeKnown(): Promise<boolean> {
  if (!localNow()) await askLocal();
  return !!localNow()?.place;
}
