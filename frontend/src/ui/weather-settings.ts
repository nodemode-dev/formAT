import { FALLING, kindOf, levelFree, levelName, LEVELS, MODES, onSky, readChoice, readSky, sayChoice, setChoice, setLevel, type Choice, type Level } from '../weather/choice';
import { askAgain } from '../weather/keeper';
import { dropPlace, keepPlace, localNow, type Place } from '../weather/local';
import { el, esc, q, setText } from './dom';
import { PlaceField } from './place-field';

const link = (href: string, text: string): string => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;

export class WeatherSettings {
  readonly root: HTMLElement;
  private readonly what: HTMLSelectElement;
  private readonly much: HTMLSelectElement;
  private readonly say: HTMLElement;
  private readonly local: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly field: PlaceField;
  private readonly drop: HTMLButtonElement;
  private readonly msg: HTMLElement;

  constructor() {
    this.root = el(`<section class="ft-prefs-group ft-weather-set">
      <h3 class="ft-prefs-label">Weather in chats</h3>
      <div class="ft-prefs-cols">
        <label class="ft-field"><span>What falls</span><select class="ft-input ft-weather-pick"><option value="off">Off</option><optgroup label="Chosen for you">${MODES.filter((m) => m.id !== 'off').map((m) => `<option value="${m.id}">${esc(m.label)}</option>`).join('')}</optgroup><optgroup label="Always the same">${FALLING.map((w) => `<option value="${w.id}">${esc(w.label)}</option>`).join('')}</optgroup></select></label>
        <label class="ft-field"><span>How much</span><select class="ft-input ft-weather-level">${LEVELS.map((l) => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}</select></label>
      </div>
      <p class="ft-set-note ft-weather-say" aria-live="polite"></p>
      <div class="ft-weather-local" hidden>
        <div class="ft-weather-row"><input class="ft-input ft-weather-field" type="text" maxlength="80" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ft-place-list" aria-label="Town or city" placeholder="Type a town or city"><button type="button" class="ft-btn ft-weather-drop">Remove</button></div>
        <small class="ft-weather-msg" aria-live="polite"></small>
        <p class="ft-set-note">FormAT sends only the chosen place's coordinates, rounded to about 11 km, to MET Norway, about once an hour while Local is on and a window is open. Searching sends nothing: the list of towns is part of FormAT.</p>
        <small class="ft-weather-credit">Weather based on data from ${link('https://api.met.no/', 'MET Norway')}, ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. Town list made with ${link('https://www.naturalearthdata.com/', 'Natural Earth')}.</small>
      </div>
      <small class="ft-set-note">What falls follows the pointer, rests while the window is hidden, and stands still when your system asks for reduced motion. It never covers a conversation and never blocks a click. Auto goes by this computer's clock and time zone and sends nothing.</small>
    </section>`);
    this.what = q<HTMLSelectElement>(this.root, '.ft-weather-pick');
    this.much = q<HTMLSelectElement>(this.root, '.ft-weather-level');
    this.say = q(this.root, '.ft-weather-say');
    this.local = q(this.root, '.ft-weather-local');
    this.input = q<HTMLInputElement>(this.root, '.ft-weather-field');
    this.drop = q<HTMLButtonElement>(this.root, '.ft-weather-drop');
    this.msg = q(this.root, '.ft-weather-msg');
    this.field = new PlaceField(this.input, (text) => setText(this.msg, text), (place) => void this.settle(keepPlace(place)));
    this.what.addEventListener('change', () => setChoice(this.what.value as Choice));
    this.much.addEventListener('change', () => setLevel(this.much.value as Level));
    this.drop.addEventListener('click', () => { this.input.value = ''; this.input.focus(); void this.settle(dropPlace()); });
    onSky(() => this.paint());
    this.paint();
  }

  focusPlace(): void {
    if (this.local.hidden) return;
    this.local.scrollIntoView({ block: 'center' });
    this.input.focus({ preventScroll: true });
  }

  private paint(): void {
    const choice = readChoice(), { weather, level } = readSky(), free = levelFree(choice), place = localNow()?.place ?? null;
    if (this.what.value !== choice) this.what.value = choice;
    for (const o of Array.from(this.much.options)) setText(o, levelName(weather, o.value as Level));
    if (this.much.value !== level) this.much.value = level;
    if (this.much.disabled === free) this.much.disabled = !free;
    setText(this.say, `${kindOf(choice).short}: ${sayChoice(choice).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}.`);
    if (this.local.hidden !== (choice !== 'local')) this.local.hidden = choice !== 'local';
    if (this.drop.disabled !== !place) this.drop.disabled = !place;
    this.field.show(place);
  }

  private async settle(done: Promise<unknown>): Promise<void> {
    try {
      await done;
      await askAgain();
    } catch (e) {
      setText(this.msg, e instanceof Error ? e.message : String(e));
    }
  }
}
