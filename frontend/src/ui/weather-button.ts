import { CHOICES, onSky, readChoice, readSky, skyLabel, type Choice } from '../weather/choice';
import { setAttr } from './dom';
import { ui } from './icons-ft';
import type { WeatherPicker } from './weather-picker';

export function bindWeatherButton(btn: HTMLElement, picker: WeatherPicker): void {
  btn.innerHTML = CHOICES.filter((c) => c.id !== 'off').map((c) => `<span data-sky="${c.id}">${ui(c.icon)}</span>`).join('');
  const icons = Array.from(btn.children) as HTMLElement[];
  const show = (): void => {
    const choice = readChoice(), { weather } = readSky();
    const sky: Choice = weather !== 'off' ? weather : choice === 'off' ? 'snow' : choice;
    for (const icon of icons) setAttr(icon, 'data-on', icon.dataset.sky === sky ? '' : null);
    setAttr(btn, 'data-choice', choice);
    const label = `Weather in chats. ${skyLabel()}`;
    setAttr(btn, 'aria-label', label);
    setAttr(btn, 'title', label);
  };
  btn.addEventListener('click', () => picker.toggle(btn));
  onSky(show);
  show();
}
