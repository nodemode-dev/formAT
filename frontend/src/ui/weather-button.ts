import { LEVELS, onSky, readSky, setLevel, setWeather, skyLabel, WEATHERS, type Sky } from '../weather/choice';
import { setAttr } from './dom';
import { openMenu } from './menu';

export function bindWeatherButton(btn: HTMLElement): void {
  const show = (sky: Sky): void => {
    if (btn.dataset.weather !== sky.weather) btn.dataset.weather = sky.weather;
    setAttr(btn, 'aria-label', `Weather in chats: ${skyLabel(sky)}`);
    setAttr(btn, 'title', `Weather in chats: ${skyLabel(sky)}`);
  };
  btn.addEventListener('click', () => {
    const { weather, level } = readSky();
    openMenu(btn, [
      ...WEATHERS.map((w) => ({ label: w.label, desc: w.desc, icon: w.icon, checked: w.id === weather, action: () => setWeather(w.id) })),
      { divider: true },
      ...LEVELS.map((l) => ({ label: weather === 'off' ? l.label : l[weather], checked: l.id === level, disabled: weather === 'off', action: () => setLevel(l.id) })),
    ], 'down', 0, 'Weather in chats');
  });
  onSky(show);
  show(readSky());
}
